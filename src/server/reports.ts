import type { DatabaseSync } from "node:sqlite";
import type { ChannelType, ReportSummary } from "../shared/types.js";
import { neutralizeCsvCell } from "./security.js";

function diffMinutes(startIso: string, endIso: string): number {
  const ms = Date.parse(endIso) - Date.parse(startIso);
  return Math.max(0, ms / 60_000);
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

export function buildReportSummary(
  db: DatabaseSync,
  companyId: string,
  fromIso: string,
  toIso: string,
): ReportSummary {
  const deals = db
    .prepare(
      `SELECT status, value_cents FROM deals
       WHERE company_id = ? AND created_at >= ? AND created_at <= ?`,
    )
    .all(companyId, fromIso, toIso) as Array<{ status: string; value_cents: number }>;

  let openCount = 0;
  let wonCount = 0;
  let lostCount = 0;
  let wonValueCents = 0;
  let openValueCents = 0;
  for (const d of deals) {
    if (d.status === "won") {
      wonCount += 1;
      wonValueCents += d.value_cents;
    } else if (d.status === "lost") {
      lostCount += 1;
    } else {
      openCount += 1;
      openValueCents += d.value_cents;
    }
  }
  const closedTotal = wonCount + lostCount;
  const conversionRate = closedTotal > 0 ? round1((wonCount / closedTotal) * 100) : 0;

  const convs = db
    .prepare(
      `SELECT c.id, c.channel_type, c.department_id, d.name AS department_name,
              c.assigned_user_id, u.name AS assigned_user_name,
              c.status, c.created_at, c.first_response_at, c.resolved_at, c.sla_due_at
       FROM conversations c
       LEFT JOIN departments d ON d.id = c.department_id
       LEFT JOIN users u ON u.id = c.assigned_user_id
       WHERE c.company_id = ? AND c.created_at >= ? AND c.created_at <= ?`,
    )
    .all(companyId, fromIso, toIso) as Array<{
    id: string;
    channel_type: ChannelType;
    department_id: string | null;
    department_name: string | null;
    assigned_user_id: string | null;
    assigned_user_name: string | null;
    status: string;
    created_at: string;
    first_response_at: string | null;
    resolved_at: string | null;
    sla_due_at: string | null;
  }>;

  const nowIso = new Date().toISOString();
  let resolvedCount = 0;
  let firstRespSum = 0;
  let firstRespCount = 0;
  let resSum = 0;
  let resCount = 0;
  let slaMetCount = 0;
  let slaBreachedCount = 0;

  const byChannelMap = new Map<
    ChannelType,
    { conversations: number; slaMet: number; slaBreached: number; frSum: number; frCnt: number }
  >();
  const byDeptMap = new Map<
    string,
    {
      departmentName: string;
      conversations: number;
      slaMet: number;
      slaBreached: number;
      frSum: number;
      frCnt: number;
    }
  >();
  const byAgentMap = new Map<
    string,
    { userName: string; conversations: number; resolved: number; frSum: number; frCnt: number }
  >();

  for (const c of convs) {
    if (c.status === "resolved") resolvedCount += 1;

    let frMinutes: number | null = null;
    if (c.first_response_at) {
      frMinutes = diffMinutes(c.created_at, c.first_response_at);
      firstRespSum += frMinutes;
      firstRespCount += 1;
    }
    if (c.resolved_at) {
      resSum += diffMinutes(c.created_at, c.resolved_at);
      resCount += 1;
    }

    let isSlaMet = false;
    let isSlaBreached = false;
    if (c.sla_due_at) {
      if (c.first_response_at) {
        if (Date.parse(c.first_response_at) <= Date.parse(c.sla_due_at)) {
          isSlaMet = true;
          slaMetCount += 1;
        } else {
          isSlaBreached = true;
          slaBreachedCount += 1;
        }
      } else if (Date.parse(nowIso) > Date.parse(c.sla_due_at)) {
        isSlaBreached = true;
        slaBreachedCount += 1;
      }
    }

    const ch = byChannelMap.get(c.channel_type) || {
      conversations: 0,
      slaMet: 0,
      slaBreached: 0,
      frSum: 0,
      frCnt: 0,
    };
    ch.conversations += 1;
    if (isSlaMet) ch.slaMet += 1;
    if (isSlaBreached) ch.slaBreached += 1;
    if (frMinutes !== null) {
      ch.frSum += frMinutes;
      ch.frCnt += 1;
    }
    byChannelMap.set(c.channel_type, ch);

    if (c.department_id) {
      const dep = byDeptMap.get(c.department_id) || {
        departmentName: c.department_name || c.department_id,
        conversations: 0,
        slaMet: 0,
        slaBreached: 0,
        frSum: 0,
        frCnt: 0,
      };
      dep.conversations += 1;
      if (isSlaMet) dep.slaMet += 1;
      if (isSlaBreached) dep.slaBreached += 1;
      if (frMinutes !== null) {
        dep.frSum += frMinutes;
        dep.frCnt += 1;
      }
      byDeptMap.set(c.department_id, dep);
    }

    if (c.assigned_user_id) {
      const ag = byAgentMap.get(c.assigned_user_id) || {
        userName: c.assigned_user_name || c.assigned_user_id,
        conversations: 0,
        resolved: 0,
        frSum: 0,
        frCnt: 0,
      };
      ag.conversations += 1;
      if (c.status === "resolved") ag.resolved += 1;
      if (frMinutes !== null) {
        ag.frSum += frMinutes;
        ag.frCnt += 1;
      }
      byAgentMap.set(c.assigned_user_id, ag);
    }
  }

  const slaEvaluated = slaMetCount + slaBreachedCount;
  return {
    period: { from: fromIso, to: toIso },
    pipeline: {
      openCount,
      wonCount,
      lostCount,
      wonValueCents,
      openValueCents,
      conversionRate,
    },
    service: {
      totalConversations: convs.length,
      resolvedCount,
      avgFirstResponseMinutes: firstRespCount > 0 ? round1(firstRespSum / firstRespCount) : 0,
      avgResolutionMinutes: resCount > 0 ? round1(resSum / resCount) : 0,
      slaMetCount,
      slaBreachedCount,
      slaRate: slaEvaluated > 0 ? round1((slaMetCount / slaEvaluated) * 100) : 100,
    },
    byChannel: Array.from(byChannelMap.entries()).map(([channelType, v]) => ({
      channelType,
      conversations: v.conversations,
      slaMet: v.slaMet,
      slaBreached: v.slaBreached,
      avgFirstResponseMinutes: v.frCnt > 0 ? round1(v.frSum / v.frCnt) : 0,
    })),
    byDepartment: Array.from(byDeptMap.entries()).map(([departmentId, v]) => ({
      departmentId,
      departmentName: v.departmentName,
      conversations: v.conversations,
      slaMet: v.slaMet,
      slaBreached: v.slaBreached,
      avgFirstResponseMinutes: v.frCnt > 0 ? round1(v.frSum / v.frCnt) : 0,
    })),
    byAgent: Array.from(byAgentMap.entries()).map(([userId, v]) => ({
      userId,
      userName: v.userName,
      conversations: v.conversations,
      resolved: v.resolved,
      avgFirstResponseMinutes: v.frCnt > 0 ? round1(v.frSum / v.frCnt) : 0,
    })),
  };
}

export function buildReportCsv(
  db: DatabaseSync,
  companyId: string,
  fromIso: string,
  toIso: string,
): string {
  const header = [
    "conversation_id",
    "contact_name",
    "channel_type",
    "department",
    "agent",
    "status",
    "created_at",
    "first_response_at",
    "resolved_at",
    "deal_title",
    "deal_status",
    "deal_value_cents",
  ];

  const rows = db
    .prepare(
      `SELECT c.id, ct.name AS contact_name, c.channel_type, d.name AS department_name,
              u.name AS agent_name, c.status, c.created_at, c.first_response_at, c.resolved_at,
              dl.title AS deal_title, dl.status AS deal_status, dl.value_cents AS deal_value_cents
       FROM conversations c
       JOIN contacts ct ON ct.id = c.contact_id
       LEFT JOIN departments d ON d.id = c.department_id
       LEFT JOIN users u ON u.id = c.assigned_user_id
       LEFT JOIN deals dl ON dl.conversation_id = c.id
       WHERE c.company_id = ? AND c.created_at >= ? AND c.created_at <= ?
       ORDER BY c.created_at DESC`,
    )
    .all(companyId, fromIso, toIso) as Array<Record<string, unknown>>;

  const lines = [header.join(",")];
  for (const r of rows) {
    lines.push(
      [
        r.id,
        r.contact_name,
        r.channel_type,
        r.department_name,
        r.agent_name,
        r.status,
        r.created_at,
        r.first_response_at,
        r.resolved_at,
        r.deal_title,
        r.deal_status,
        r.deal_value_cents,
      ]
        .map(neutralizeCsvCell)
        .join(","),
    );
  }
  return lines.join("\n") + "\n";
}

export function buildCompanyBackup(db: DatabaseSync, companyId: string): Record<string, unknown> {
  const company = db
    .prepare(
      `SELECT id, name, slug, avatar_url, plan_name, max_users, max_channels,
              max_conversations_month, ai_enabled, ai_handoff_keywords, created_at
       FROM companies WHERE id = ?`,
    )
    .get(companyId);

  const users = db
    .prepare(
      `SELECT id, name, email, role, active, avatar_url, created_at
       FROM users WHERE company_id = ? ORDER BY created_at ASC`,
    )
    .all(companyId);

  const departments = db
    .prepare(
      `SELECT id, name, routing_strategy, max_capacity_per_agent, sla_first_response_minutes,
              business_hours, archived, created_at
       FROM departments WHERE company_id = ? ORDER BY created_at ASC`,
    )
    .all(companyId);

  const departmentMembers = db
    .prepare(
      `SELECT dm.department_id, dm.user_id, dm.created_at
       FROM department_members dm
       JOIN departments d ON d.id = dm.department_id
       WHERE d.company_id = ?`,
    )
    .all(companyId);

  const channels = db
    .prepare(
      `SELECT id, type, name, external_id, default_department_id, active, created_at
       FROM channels WHERE company_id = ? ORDER BY created_at ASC`,
    )
    .all(companyId);

  const contacts = db
    .prepare(`SELECT * FROM contacts WHERE company_id = ? ORDER BY created_at ASC`)
    .all(companyId);
  const contactIdentities = db
    .prepare(`SELECT * FROM contact_identities WHERE company_id = ? ORDER BY created_at ASC`)
    .all(companyId);
  const conversations = db
    .prepare(`SELECT * FROM conversations WHERE company_id = ? ORDER BY created_at ASC`)
    .all(companyId);
  const messages = db
    .prepare(`SELECT * FROM messages WHERE company_id = ? ORDER BY created_at ASC`)
    .all(companyId);
  const cannedResponses = db
    .prepare(`SELECT * FROM canned_responses WHERE company_id = ? ORDER BY created_at ASC`)
    .all(companyId);
  const pipelineStages = db
    .prepare(`SELECT * FROM pipeline_stages WHERE company_id = ? ORDER BY position ASC`)
    .all(companyId);
  const deals = db
    .prepare(`SELECT * FROM deals WHERE company_id = ? ORDER BY created_at ASC`)
    .all(companyId);
  const tasks = db
    .prepare(`SELECT * FROM tasks WHERE company_id = ? ORDER BY created_at ASC`)
    .all(companyId);

  return {
    exportedAt: new Date().toISOString(),
    schemaVersion: 1,
    company,
    users,
    departments,
    departmentMembers,
    channels,
    contacts,
    contactIdentities,
    conversations,
    messages,
    cannedResponses,
    pipelineStages,
    deals,
    tasks,
  };
}
