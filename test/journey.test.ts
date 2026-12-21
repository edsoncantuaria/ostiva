import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { createApp } from "../src/server/app.js";
import type { OutboundProvider } from "../src/server/providers.js";

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ostiva-journey-"));
const dbPath = path.join(tmpDir, "journey.db");
const uploadsDir = path.join(tmpDir, "uploads");
const META_SECRET = "test-meta-app-secret-2026";
const META_VERIFY = "test-meta-verify-token";

const sentOutbound: Array<{ channelType: string; to: string; body: string }> = [];
const stubOutboundProvider: OutboundProvider = {
  async send(input) {
    sentOutbound.push({
      channelType: input.channelType,
      to: input.recipientExternalId,
      body: input.body,
    });
    return {
      ok: true,
      status: "sent",
      externalId: `stub_out_${sentOutbound.length}`,
    };
  },
};

const { app, db } = createApp({
  dbPath,
  uploadsDir,
  outboundProvider: stubOutboundProvider,
  env: {
    NODE_ENV: "test",
    META_APP_SECRET: META_SECRET,
    META_VERIFY_TOKEN: META_VERIFY,
  },
});

afterAll(() => {
  db.close();
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

function signMeta(raw: string): string {
  return "sha256=" + crypto.createHmac("sha256", META_SECRET).update(raw, "utf8").digest("hex");
}

function extractCookie(res: Response): string {
  const raw = res.headers.get("set-cookie") || "";
  return raw.split(";")[0];
}

async function apiJson(
  reqPath: string,
  opts: { method?: string; cookie?: string; body?: unknown; headers?: Record<string, string> } = {},
) {
  const headers: Record<string, string> = { ...(opts.headers || {}) };
  if (opts.cookie) headers.Cookie = opts.cookie;
  let bodyStr: string | undefined;
  if (opts.body !== undefined) {
    headers["Content-Type"] = "application/json";
    bodyStr = JSON.stringify(opts.body);
  }
  const res = await app.request(reqPath, {
    method: opts.method || "GET",
    headers,
    body: bodyStr,
  });
  const text = await res.text();
  let json: Record<string, unknown> | null = null;
  try {
    json = JSON.parse(text) as Record<string, unknown>;
  } catch {
    json = null;
  }
  return { res, status: res.status, text, json };
}

describe("Ostiva full API journey (fresh tenant, real persistence)", () => {
  it("runs complete omnichannel CRM journey with isolation and plan enforcement", async () => {
    // 0. Unauthenticated request blocked with 401
    const unauth = await apiJson("/api/conversations");
    expect(unauth.status).toBe(401);

    // 1. Register new company A
    const regA = await apiJson("/api/auth/register", {
      method: "POST",
      body: {
        companyName: "Norte Logistica",
        name: "Ana Admin",
        email: "ana@norte.example",
        password: "Password123!",
      },
    });
    expect(regA.status).toBe(201);
    let cookieA = extractCookie(regA.res);
    expect(cookieA).toContain("ostiva_session=");
    const companyASlug = (regA.json!.company as { slug: string }).slug;

    // Create team members (supervisor + 2 agents)
    const uSup = await apiJson("/api/users", {
      method: "POST",
      cookie: cookieA,
      body: {
        name: "Carlos Supervisor",
        email: "carlos@norte.example",
        password: "Password123!",
        role: "supervisor",
      },
    });
    expect(uSup.status).toBe(201);
    const supId = (uSup.json!.user as { id: string }).id;

    const uAg1 = await apiJson("/api/users", {
      method: "POST",
      cookie: cookieA,
      body: {
        name: "Beatriz Comercial",
        email: "beatriz@norte.example",
        password: "Password123!",
        role: "agent",
      },
    });
    expect(uAg1.status).toBe(201);
    const ag1Id = (uAg1.json!.user as { id: string }).id;

    const uAg2 = await apiJson("/api/users", {
      method: "POST",
      cookie: cookieA,
      body: {
        name: "Diego Venda",
        email: "diego@norte.example",
        password: "Password123!",
        role: "agent",
      },
    });
    expect(uAg2.status).toBe(201);
    const ag2Id = (uAg2.json!.user as { id: string }).id;

    // RBAC check: agent cannot create users or access reports
    const agentLogin = await apiJson("/api/auth/login", {
      method: "POST",
      body: { email: "beatriz@norte.example", password: "Password123!" },
    });
    const cookieAgent = extractCookie(agentLogin.res);
    expect(
      (
        await apiJson("/api/users", {
          method: "POST",
          cookie: cookieAgent,
          body: { name: "X", email: "x@norte.example", password: "Password123!", role: "agent" },
        })
      ).status,
    ).toBe(403);
    expect((await apiJson("/api/reports/summary", { cookie: cookieAgent })).status).toBe(403);

    // 2. Create departments Comercial and Venda with members
    const depCom = await apiJson("/api/departments", {
      method: "POST",
      cookie: cookieA,
      body: {
        name: "Comercial",
        routingStrategy: "round_robin",
        maxCapacityPerAgent: 5,
        slaFirstResponseMinutes: 15,
        memberIds: [ag1Id, supId],
      },
    });
    expect(depCom.status).toBe(201);
    const depComId = (depCom.json!.department as { id: string }).id;

    const depVen = await apiJson("/api/departments", {
      method: "POST",
      cookie: cookieA,
      body: {
        name: "Venda",
        routingStrategy: "least_load",
        maxCapacityPerAgent: 5,
        slaFirstResponseMinutes: 10,
        memberIds: [ag2Id],
      },
    });
    expect(depVen.status).toBe(201);
    const depVenId = (depVen.json!.department as { id: string }).id;

    // 3. Create 4 channel types
    const chWa = await apiJson("/api/channels", {
      method: "POST",
      cookie: cookieA,
      body: {
        type: "whatsapp",
        name: "WhatsApp Comercial",
        externalId: "wa-phone-001",
        defaultDepartmentId: depComId,
      },
    });
    expect(chWa.status).toBe(201);

    const chIg = await apiJson("/api/channels", {
      method: "POST",
      cookie: cookieA,
      body: {
        type: "instagram",
        name: "Instagram Venda",
        externalId: "ig-page-002",
        defaultDepartmentId: depVenId,
      },
    });
    expect(chIg.status).toBe(201);

    const chMs = await apiJson("/api/channels", {
      method: "POST",
      cookie: cookieA,
      body: {
        type: "messenger",
        name: "Messenger Comercial",
        externalId: "ms-page-003",
        defaultDepartmentId: depComId,
      },
    });
    expect(chMs.status).toBe(201);

    const chWeb = await apiJson("/api/channels", {
      method: "POST",
      cookie: cookieA,
      body: {
        type: "webchat",
        name: "Chat Site Venda",
        externalId: companyASlug,
        defaultDepartmentId: depVenId,
      },
    });
    expect(chWeb.status).toBe(201);

    // 4. Meta webhook GET verification
    const verifyOk = await app.request(
      `/webhooks/meta?hub.mode=subscribe&hub.verify_token=${META_VERIFY}&hub.challenge=chal_9988`,
    );
    expect(verifyOk.status).toBe(200);
    expect(await verifyOk.text()).toBe("chal_9988");

    const verifyBad = await app.request(
      `/webhooks/meta?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=chal_9988`,
    );
    expect(verifyBad.status).toBe(403);

    // 5. Invalid signature rejected with 401
    const waPayload = JSON.stringify({
      object: "whatsapp_business_account",
      entry: [
        {
          changes: [
            {
              value: {
                metadata: { phone_number_id: "wa-phone-001" },
                contacts: [{ wa_id: "5511988887777", profile: { name: "Lucas Prado" } }],
                messages: [
                  {
                    id: "wamid.unique.001",
                    from: "5511988887777",
                    text: { body: "Quero cotacao para 12 atendentes" },
                  },
                ],
              },
            },
          ],
        },
      ],
    });
    const badSigRes = await app.request("/webhooks/meta", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Hub-Signature-256": "sha256=0000",
      },
      body: waPayload,
    });
    expect(badSigRes.status).toBe(401);

    // Valid signed WhatsApp webhook -> routes to Comercial
    const waRes = await app.request("/webhooks/meta", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Hub-Signature-256": signMeta(waPayload),
      },
      body: waPayload,
    });
    expect(waRes.status).toBe(200);
    const waJson = (await waRes.json()) as {
      results: Array<{
        ok: boolean;
        duplicate: boolean;
        conversationId: string;
        contactId: string;
        departmentId: string;
        assignedUserId: string;
      }>;
    };
    expect(waJson.results[0].ok).toBe(true);
    expect(waJson.results[0].duplicate).toBe(false);
    expect(waJson.results[0].departmentId).toBe(depComId);
    expect([ag1Id, supId]).toContain(waJson.results[0].assignedUserId);
    const firstComercialAssignee = waJson.results[0].assignedUserId;
    const waConvId = waJson.results[0].conversationId;
    const unifiedContactId = waJson.results[0].contactId;

    // 6. Replay same WhatsApp webhook does not duplicate
    const waReplay = await app.request("/webhooks/meta", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Hub-Signature-256": signMeta(waPayload),
      },
      body: waPayload,
    });
    const waReplayJson = (await waReplay.json()) as { results: Array<{ duplicate: boolean }> };
    expect(waReplayJson.results[0].duplicate).toBe(true);

    // 7. Signed Instagram webhook with SAME phone -> routes to Venda AND unifies contact!
    const igPayload = JSON.stringify({
      object: "instagram",
      entry: [
        {
          id: "ig-page-002",
          messaging: [
            {
              sender: { id: "ig_user_555" },
              sender_profile: {
                name: "Lucas Prado IG",
                username: "lucas.prado",
                phone: "+55 (11) 98888-7777",
              },
              message: { mid: "igmid.001", text: "Tambem chamei pelo Instagram" },
            },
          ],
        },
      ],
    });
    const igRes = await app.request("/webhooks/meta", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Hub-Signature-256": signMeta(igPayload),
      },
      body: igPayload,
    });
    const igJson = (await igRes.json()) as {
      results: Array<{ contactId: string; departmentId: string; assignedUserId: string }>;
    };
    expect(igJson.results[0].departmentId).toBe(depVenId);
    expect(igJson.results[0].assignedUserId).toBe(ag2Id);
    expect(igJson.results[0].contactId).toBe(unifiedContactId);

    // 8. Signed Messenger webhook -> routes to Comercial
    const msPayload = JSON.stringify({
      object: "page",
      entry: [
        {
          id: "ms-page-003",
          messaging: [
            {
              sender: { id: "ms_user_333" },
              sender_profile: { name: "=Formula Cliente" },
              message: { mid: "msmid.001", text: "Duvida via Messenger" },
            },
          ],
        },
      ],
    });
    const msRes = await app.request("/webhooks/meta", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Hub-Signature-256": signMeta(msPayload),
      },
      body: msPayload,
    });
    expect(msRes.status).toBe(200);
    const msJson = (await msRes.json()) as { results: Array<{ assignedUserId: string }> };
    // Round-robin assigns the other Comercial member
    expect(msJson.results[0].assignedUserId).not.toBe(firstComercialAssignee);

    // 9. Public Webchat message -> routes to Venda
    const webRes = await apiJson(`/api/public/webchat/${companyASlug}/messages`, {
      method: "POST",
      body: {
        visitorId: "vis_test_1",
        name: "Visitante Web",
        email: "visitante@web.example",
        body: "Ola pelo chat web",
      },
    });
    expect(webRes.status).toBe(201);
    const webConvId = String(webRes.json!.conversationId);

    // Verify contact has 2 unified identities (WhatsApp + Instagram)
    const contactDetail = await apiJson(`/api/contacts/${unifiedContactId}`, { cookie: cookieA });
    expect(contactDetail.status).toBe(200);
    const identities = (
      contactDetail.json!.contact as { identities: Array<{ channelType: string }> }
    ).identities;
    expect(identities.map((i) => i.channelType).sort()).toEqual(["instagram", "whatsapp"]);

    // 10. Agent replies via outbound provider (stubbed in test)
    const replyRes = await apiJson(`/api/conversations/${waConvId}/messages`, {
      method: "POST",
      cookie: cookieAgent,
      body: { body: "Ola Lucas, recebemos seu pedido e ja estamos preparando a proposta." },
    });
    expect(replyRes.status).toBe(201);
    expect(sentOutbound.length).toBe(1);
    expect(sentOutbound[0].channelType).toBe("whatsapp");

    // Reply on webchat appears in public visitor polling
    await apiJson(`/api/conversations/${webConvId}/messages`, {
      method: "POST",
      cookie: cookieA,
      body: { body: "Oi Visitante, como posso ajudar?" },
    });
    const webPoll = await apiJson(
      `/api/public/webchat/${companyASlug}/messages?visitorId=vis_test_1`,
    );
    expect((webPoll.json!.messages as unknown[]).length).toBe(2);

    // 11. Internal note with @mention notifies Carlos
    const noteRes = await apiJson(`/api/conversations/${waConvId}/messages`, {
      method: "POST",
      cookie: cookieAgent,
      body: { internal: true, body: "@carlos verificar desconto especial para 12 licencas" },
    });
    expect(noteRes.status).toBe(201);
    expect(noteRes.json!.mentionedUserIds).toContain(supId);

    const supLogin = await apiJson("/api/auth/login", {
      method: "POST",
      body: { email: "carlos@norte.example", password: "Password123!" },
    });
    const cookieSup = extractCookie(supLogin.res);
    const supNotifs = await apiJson("/api/notifications", { cookie: cookieSup });
    expect(
      (supNotifs.json!.notifications as Array<{ type: string }>).some((n) => n.type === "mention"),
    ).toBe(true);

    // 12. Transfer department with history entry
    const transferRes = await apiJson(`/api/conversations/${waConvId}/transfer`, {
      method: "POST",
      cookie: cookieSup,
      body: { departmentId: depVenId, reason: "Fechamento comercial" },
    });
    expect(transferRes.status).toBe(200);
    expect(String(transferRes.json!.historyEntry)).toContain("Comercial");
    expect(String(transferRes.json!.historyEntry)).toContain("Venda");

    const convDetail = await apiJson(`/api/conversations/${waConvId}`, { cookie: cookieA });
    const msgs = convDetail.json!.messages as Array<{ direction: string; body: string }>;
    // Ensure replay did not duplicate inbound
    expect(msgs.filter((m) => m.direction === "inbound").length).toBe(1);
    expect(
      msgs.some((m) => m.direction === "system" && m.body.includes("Fechamento comercial")),
    ).toBe(true);

    // 13. Pipeline deal linked to conversation: advance stage, value, probability and close won
    const stagesRes = await apiJson("/api/pipeline/stages", { cookie: cookieA });
    const stages = stagesRes.json!.stages as Array<{ id: string }>;
    const dealCreate = await apiJson("/api/deals", {
      method: "POST",
      cookie: cookieA,
      body: {
        conversationId: waConvId,
        stageId: stages[0].id,
        title: "Contrato Norte 12 atendentes",
        valueCents: 240000,
        probability: 40,
      },
    });
    expect(dealCreate.status).toBe(201);
    const dealId = (dealCreate.json!.deal as { id: string }).id;

    const dealWin = await apiJson(`/api/deals/${dealId}`, {
      method: "PATCH",
      cookie: cookieA,
      body: {
        stageId: stages[stages.length - 1].id,
        valueCents: 360000,
        probability: 100,
        status: "won",
      },
    });
    expect(dealWin.status).toBe(200);
    expect((dealWin.json!.deal as { status: string; valueCents: number }).status).toBe("won");
    expect((dealWin.json!.deal as { valueCents: number }).valueCents).toBe(360000);

    // 14. Task created, rescheduled, and completed
    const taskCreate = await apiJson("/api/tasks", {
      method: "POST",
      cookie: cookieA,
      body: {
        conversationId: waConvId,
        title: "Confirmar assinatura do contrato",
        dueAt: new Date(Date.now() + 86400_000).toISOString(),
      },
    });
    expect(taskCreate.status).toBe(201);
    const taskId = (taskCreate.json!.task as { id: string }).id;

    const nextDue = new Date(Date.now() + 2 * 86400_000).toISOString();
    const taskResched = await apiJson(`/api/tasks/${taskId}`, {
      method: "PATCH",
      cookie: cookieA,
      body: { dueAt: nextDue },
    });
    expect(taskResched.status).toBe(200);
    expect((taskResched.json!.task as { dueAt: string }).dueAt).toBe(nextDue);

    const taskDone = await apiJson(`/api/tasks/${taskId}`, {
      method: "PATCH",
      cookie: cookieA,
      body: { status: "done" },
    });
    expect(taskDone.status).toBe(200);
    expect((taskDone.json!.task as { status: string }).status).toBe("done");

    // 15. Reports reflect conversion, first response, SLA
    const rep = await apiJson("/api/reports/summary", { cookie: cookieSup });
    expect(rep.status).toBe(200);
    const pipeline = rep.json!.pipeline as {
      wonCount: number;
      wonValueCents: number;
      conversionRate: number;
    };
    const service = rep.json!.service as { totalConversations: number; slaMetCount: number };
    expect(pipeline.wonCount).toBe(1);
    expect(pipeline.wonValueCents).toBe(360000);
    expect(pipeline.conversionRate).toBe(100);
    expect(service.totalConversations).toBe(4);
    expect(service.slaMetCount).toBeGreaterThanOrEqual(2);

    // 16. CSV export (formula neutralized) & JSON backup (no secrets)
    const csvRes = await apiJson("/api/reports/export.csv", { cookie: cookieSup });
    expect(csvRes.status).toBe(200);
    expect(csvRes.text).toContain("Contrato Norte 12 atendentes");
    expect(csvRes.text).toContain("'=Formula Cliente");

    const backupRes = await apiJson("/api/backup.json", { cookie: cookieA });
    expect(backupRes.status).toBe(200);
    expect(backupRes.text).toContain("Contrato Norte 12 atendentes");
    expect(backupRes.text).not.toContain("password_hash");
    expect(backupRes.text).not.toContain("scrypt:");

    // 17. Logout and re-login preserves data
    await apiJson("/api/auth/logout", { method: "POST", cookie: cookieA });
    expect((await apiJson("/api/conversations", { cookie: cookieA })).status).toBe(401);

    const relogin = await apiJson("/api/auth/login", {
      method: "POST",
      body: { email: "ana@norte.example", password: "Password123!" },
    });
    expect(relogin.status).toBe(200);
    cookieA = extractCookie(relogin.res);
    const persistedConvs = await apiJson("/api/conversations", { cookie: cookieA });
    expect((persistedConvs.json!.conversations as unknown[]).length).toBe(4);

    // 18. Second company completely isolated (404 on everything from first)
    const regB = await apiJson("/api/auth/register", {
      method: "POST",
      body: {
        companyName: "Sul Comercio",
        name: "Bruno Admin",
        email: "bruno@sul.example",
        password: "Password123!",
      },
    });
    expect(regB.status).toBe(201);
    const cookieB = extractCookie(regB.res);
    expect((await apiJson(`/api/conversations/${waConvId}`, { cookie: cookieB })).status).toBe(404);
    expect((await apiJson(`/api/contacts/${unifiedContactId}`, { cookie: cookieB })).status).toBe(
      404,
    );
    expect(
      (
        await apiJson(`/api/deals/${dealId}`, {
          method: "PATCH",
          cookie: cookieB,
          body: { title: "Hack" },
        })
      ).status,
    ).toBe(404);
    expect(
      (
        await apiJson(`/api/tasks/${taskId}`, {
          method: "PATCH",
          cookie: cookieB,
          body: { status: "canceled" },
        })
      ).status,
    ).toBe(404);

    // 19. Plan limit enforcement blocks with clear error
    await apiJson("/api/company", {
      method: "PATCH",
      cookie: cookieB,
      body: { maxUsers: 1, maxChannels: 1 },
    });
    const overUsers = await apiJson("/api/users", {
      method: "POST",
      cookie: cookieB,
      body: {
        name: "Extra",
        email: "extra@sul.example",
        password: "Password123!",
        role: "agent",
      },
    });
    expect(overUsers.status).toBe(403);
    expect(overUsers.json!.code).toBe("PLAN_LIMIT_USERS");
  });
});
