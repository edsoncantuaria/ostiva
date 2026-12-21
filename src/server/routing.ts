import type { DatabaseSync } from "node:sqlite";
import type { ChannelType } from "../shared/types.js";
import { newId } from "./security.js";

export interface NormalizedInboundEvent {
  channelType: ChannelType;
  channelExternalId: string;
  senderExternalId: string;
  senderName: string;
  senderPhone?: string | null;
  senderEmail?: string | null;
  senderHandle?: string | null;
  messageExternalId: string | null;
  body: string;
}

export function normalizePhone(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D+/g, "");
  return digits.length >= 8 ? digits : null;
}

export function normalizeEmail(email: string | null | undefined): string | null {
  if (!email) return null;
  const trimmed = email.trim().toLowerCase();
  return trimmed.includes("@") ? trimmed : null;
}

export function normalizeMetaWebhookPayload(payload: unknown): NormalizedInboundEvent[] {
  if (!payload || typeof payload !== "object") return [];
  const root = payload as Record<string, unknown>;
  const objectType = root.object;
  const entries = Array.isArray(root.entry) ? root.entry : [];
  const events: NormalizedInboundEvent[] = [];

  if (objectType === "whatsapp_business_account") {
    for (const entry of entries) {
      const changes = Array.isArray((entry as Record<string, unknown>).changes)
        ? ((entry as Record<string, unknown>).changes as Array<Record<string, unknown>>)
        : [];
      for (const change of changes) {
        const value = (change.value || {}) as Record<string, unknown>;
        const metadata = (value.metadata || {}) as Record<string, unknown>;
        const phoneNumberId = String(metadata.phone_number_id || "");
        const contacts = Array.isArray(value.contacts)
          ? (value.contacts as Array<Record<string, unknown>>)
          : [];
        const contactNameByWaId = new Map<string, string>();
        for (const c of contacts) {
          const waId = String(c.wa_id || "");
          const profile = (c.profile || {}) as Record<string, unknown>;
          if (waId && profile.name) {
            contactNameByWaId.set(waId, String(profile.name));
          }
        }
        const messages = Array.isArray(value.messages)
          ? (value.messages as Array<Record<string, unknown>>)
          : [];
        for (const msg of messages) {
          const from = String(msg.from || "");
          const mid = msg.id ? String(msg.id) : null;
          const textObj = (msg.text || {}) as Record<string, unknown>;
          const body =
            typeof textObj.body === "string"
              ? textObj.body
              : typeof msg.body === "string"
                ? msg.body
                : "[midia]";
          if (!phoneNumberId || !from) continue;
          events.push({
            channelType: "whatsapp",
            channelExternalId: phoneNumberId,
            senderExternalId: from,
            senderName: contactNameByWaId.get(from) || `WhatsApp ${from}`,
            senderPhone: normalizePhone(from),
            senderHandle: from,
            messageExternalId: mid,
            body,
          });
        }
      }
    }
    return events;
  }

  if (objectType === "instagram" || objectType === "page") {
    const channelType: ChannelType = objectType === "instagram" ? "instagram" : "messenger";
    for (const entry of entries) {
      const entryObj = entry as Record<string, unknown>;
      const pageId = String(entryObj.id || "");
      const messagingList = Array.isArray(entryObj.messaging)
        ? (entryObj.messaging as Array<Record<string, unknown>>)
        : [];
      for (const item of messagingList) {
        const sender = (item.sender || {}) as Record<string, unknown>;
        const message = (item.message || {}) as Record<string, unknown>;
        const senderId = String(sender.id || "");
        if (!pageId || !senderId || !message.text) continue;
        const senderProfile = (item.sender_profile || {}) as Record<string, unknown>;
        const senderName =
          typeof senderProfile.name === "string" && senderProfile.name.trim()
            ? senderProfile.name.trim()
            : `${channelType === "instagram" ? "Instagram" : "Messenger"} ${senderId.slice(-6)}`;
        events.push({
          channelType,
          channelExternalId: pageId,
          senderExternalId: senderId,
          senderName,
          senderPhone: normalizePhone(
            typeof senderProfile.phone === "string" ? senderProfile.phone : null,
          ),
          senderEmail: normalizeEmail(
            typeof senderProfile.email === "string" ? senderProfile.email : null,
          ),
          senderHandle:
            typeof senderProfile.username === "string" ? `@${senderProfile.username}` : senderId,
          messageExternalId: message.mid ? String(message.mid) : null,
          body: String(message.text),
        });
      }
    }
  }

  return events;
}

export function assignAgentForDepartment(
  db: DatabaseSync,
  companyId: string,
  departmentId: string | null,
): string | null {
  if (!departmentId) return null;
  const dept = db
    .prepare(
      `SELECT id, routing_strategy, max_capacity_per_agent, last_assigned_user_id
       FROM departments
       WHERE id = ? AND company_id = ? AND archived = 0`,
    )
    .get(departmentId, companyId) as
    | {
        id: string;
        routing_strategy: string;
        max_capacity_per_agent: number;
        last_assigned_user_id: string | null;
      }
    | undefined;
  if (!dept) return null;

  const members = db
    .prepare(
      `SELECT u.id,
              (SELECT COUNT(*) FROM conversations c
               WHERE c.company_id = u.company_id
                 AND c.assigned_user_id = u.id
                 AND c.status IN ('open','pending')) AS open_load
       FROM department_members dm
       JOIN users u ON u.id = dm.user_id
       WHERE dm.department_id = ? AND u.company_id = ? AND u.active = 1
       ORDER BY u.created_at ASC, u.id ASC`,
    )
    .all(departmentId, companyId) as Array<{ id: string; open_load: number }>;

  const eligible = members.filter((m) => m.open_load < dept.max_capacity_per_agent);
  if (eligible.length === 0) return null;

  let chosen: { id: string; open_load: number };
  if (dept.routing_strategy === "least_load") {
    chosen = [...eligible].sort((a, b) => a.open_load - b.open_load || a.id.localeCompare(b.id))[0];
  } else {
    const lastIdx = dept.last_assigned_user_id
      ? eligible.findIndex((m) => m.id === dept.last_assigned_user_id)
      : -1;
    chosen = eligible[(lastIdx + 1) % eligible.length];
  }

  db.prepare(`UPDATE departments SET last_assigned_user_id = ? WHERE id = ?`).run(
    chosen.id,
    departmentId,
  );
  return chosen.id;
}

export interface IngestResult {
  ok: boolean;
  duplicate?: boolean;
  errorCode?: "PLAN_LIMIT_CONVERSATIONS";
  contactId?: string;
  conversationId?: string;
  messageId?: string;
  assignedUserId?: string | null;
  departmentId?: string | null;
}

export function ingestInboundEvent(
  db: DatabaseSync,
  companyId: string,
  channel: {
    id: string;
    type: ChannelType;
    default_department_id: string | null;
  },
  event: NormalizedInboundEvent,
): IngestResult {
  const now = new Date().toISOString();

  if (event.messageExternalId) {
    const existingMsg = db
      .prepare(`SELECT id, conversation_id FROM messages WHERE company_id = ? AND external_id = ?`)
      .get(companyId, event.messageExternalId) as
      | { id: string; conversation_id: string }
      | undefined;
    if (existingMsg) {
      return {
        ok: true,
        duplicate: true,
        conversationId: existingMsg.conversation_id,
        messageId: existingMsg.id,
      };
    }
  }

  const normalizedPhone = normalizePhone(event.senderPhone);
  const normalizedEmail = normalizeEmail(event.senderEmail);

  // 1. Find or unify contact
  let contactId: string | null = null;
  const existingIdentity = db
    .prepare(
      `SELECT contact_id FROM contact_identities
       WHERE company_id = ? AND channel_type = ? AND external_id = ?`,
    )
    .get(companyId, channel.type, event.senderExternalId) as { contact_id: string } | undefined;

  if (existingIdentity) {
    contactId = existingIdentity.contact_id;
  } else {
    if (normalizedPhone) {
      const byPhone = db
        .prepare(`SELECT id FROM contacts WHERE company_id = ? AND phone = ? LIMIT 1`)
        .get(companyId, normalizedPhone) as { id: string } | undefined;
      if (byPhone) contactId = byPhone.id;
    }
    if (!contactId && normalizedEmail) {
      const byEmail = db
        .prepare(`SELECT id FROM contacts WHERE company_id = ? AND lower(email) = ? LIMIT 1`)
        .get(companyId, normalizedEmail) as { id: string } | undefined;
      if (byEmail) contactId = byEmail.id;
    }

    if (!contactId) {
      contactId = newId("cnt");
      db.prepare(
        `INSERT INTO contacts (id, company_id, name, phone, email, tags_json, notes, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, '[]', '', ?, ?)`,
      ).run(contactId, companyId, event.senderName, normalizedPhone, normalizedEmail, now, now);
    } else {
      // Enrich missing phone/email on unified contact
      db.prepare(
        `UPDATE contacts
         SET phone = COALESCE(phone, ?),
             email = COALESCE(email, ?),
             updated_at = ?
         WHERE id = ? AND company_id = ?`,
      ).run(normalizedPhone, normalizedEmail, now, contactId, companyId);
    }

    db.prepare(
      `INSERT OR IGNORE INTO contact_identities
         (id, company_id, contact_id, channel_type, external_id, handle, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      newId("cid"),
      companyId,
      contactId,
      channel.type,
      event.senderExternalId,
      event.senderHandle || event.senderExternalId,
      now,
    );
  }

  // 2. Find active conversation for contact+channel or create new
  const existingConv = db
    .prepare(
      `SELECT id, department_id, assigned_user_id FROM conversations
       WHERE company_id = ? AND contact_id = ? AND channel_id = ? AND status IN ('open','pending')
       ORDER BY last_message_at DESC LIMIT 1`,
    )
    .get(companyId, contactId, channel.id) as
    | { id: string; department_id: string | null; assigned_user_id: string | null }
    | undefined;

  let conversationId: string;
  let departmentId: string | null;
  let assignedUserId: string | null;

  if (existingConv) {
    conversationId = existingConv.id;
    departmentId = existingConv.department_id;
    assignedUserId = existingConv.assigned_user_id;
  } else {
    // Check monthly conversation plan limit
    const company = db
      .prepare(`SELECT max_conversations_month FROM companies WHERE id = ?`)
      .get(companyId) as { max_conversations_month: number };
    const monthPrefix = now.slice(0, 7); // YYYY-MM
    const countRow = db
      .prepare(
        `SELECT COUNT(*) AS cnt FROM conversations
         WHERE company_id = ? AND substr(created_at, 1, 7) = ?`,
      )
      .get(companyId, monthPrefix) as { cnt: number };
    if (countRow.cnt >= company.max_conversations_month) {
      return { ok: false, errorCode: "PLAN_LIMIT_CONVERSATIONS" };
    }

    departmentId = channel.default_department_id;
    assignedUserId = assignAgentForDepartment(db, companyId, departmentId);

    let slaMinutes = 15;
    if (departmentId) {
      const deptSla = db
        .prepare(`SELECT sla_first_response_minutes FROM departments WHERE id = ?`)
        .get(departmentId) as { sla_first_response_minutes: number } | undefined;
      if (deptSla) slaMinutes = deptSla.sla_first_response_minutes;
    }
    const slaDueAt = new Date(Date.now() + slaMinutes * 60_000).toISOString();

    conversationId = newId("cnv");
    db.prepare(
      `INSERT INTO conversations (
         id, company_id, contact_id, channel_id, channel_type,
         department_id, assigned_user_id, status, priority, tags_json,
         ai_paused, sla_due_at, last_message_at, last_message_preview, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, 'open', 'normal', '[]', 0, ?, ?, ?, ?)`,
    ).run(
      conversationId,
      companyId,
      contactId,
      channel.id,
      channel.type,
      departmentId,
      assignedUserId,
      slaDueAt,
      now,
      event.body.slice(0, 140),
      now,
    );

    if (assignedUserId) {
      db.prepare(
        `INSERT INTO notifications (id, company_id, user_id, type, conversation_id, message, created_at)
         VALUES (?, ?, ?, 'assignment', ?, ?, ?)`,
      ).run(
        newId("ntf"),
        companyId,
        assignedUserId,
        conversationId,
        `Nova conversa atribuída de ${event.senderName}`,
        now,
      );
    }
  }

  // 3. Insert inbound message
  const messageId = newId("msg");
  db.prepare(
    `INSERT INTO messages (
       id, company_id, conversation_id, direction, sender_type,
       body, external_id, delivery_status, created_at
     ) VALUES (?, ?, ?, 'inbound', 'contact', ?, ?, 'received', ?)`,
  ).run(messageId, companyId, conversationId, event.body, event.messageExternalId, now);

  db.prepare(
    `UPDATE conversations
     SET last_message_at = ?, last_message_preview = ?
     WHERE id = ?`,
  ).run(now, event.body.slice(0, 140), conversationId);

  return {
    ok: true,
    duplicate: false,
    contactId,
    conversationId,
    messageId,
    assignedUserId,
    departmentId,
  };
}
