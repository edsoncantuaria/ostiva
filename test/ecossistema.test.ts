import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { createApp } from "../src/server/app.js";
import { signStandardWebhook } from "../src/server/ecossistema.js";

const TEST_MASTER_KEY = crypto.randomBytes(32).toString("base64");

function extractCookie(res: Response): string {
  const raw = res.headers.get("set-cookie") || "";
  return raw.split(";")[0];
}

async function reqJson(
  app: ReturnType<typeof createApp>["app"],
  reqPath: string,
  opts: {
    method?: string;
    cookie?: string;
    body?: unknown;
    rawBody?: string;
    headers?: Record<string, string>;
  } = {},
) {
  const headers: Record<string, string> = { ...(opts.headers || {}) };
  if (opts.cookie) headers.Cookie = opts.cookie;
  let bodyStr: string | undefined = opts.rawBody;
  if (bodyStr === undefined && opts.body !== undefined) {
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

describe("Ecossistema — integração Nuncia, cofre cifrado, callback e isolamento", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ostiva-eco-"));

  afterAll(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("exposes GET /.well-known/ecossistema.json without authentication", async () => {
    const { app, db } = createApp({
      dbPath: path.join(tmpDir, "wk.db"),
      uploadsDir: path.join(tmpDir, "wk-up"),
      env: { NODE_ENV: "test", INTEGRATIONS_ENCRYPTION_KEY: TEST_MASTER_KEY },
    });
    try {
      const res = await reqJson(app, "/.well-known/ecossistema.json");
      expect(res.status).toBe(200);
      expect(res.json?.name).toBe("ostiva");
      expect(res.json?.contract_version).toBe(1);
      expect(res.json?.version).toBe(1);
      expect(res.json?.emits).toEqual([
        "lead.criado",
        "lead.ganho",
        "lead.perdido",
        "conversa.transferida",
        "conversa.resolvida",
      ]);
      expect(res.json?.consumes).toContain("followup.criado");
      expect(res.json?.consumes).toContain("proposta.aceita");
      expect(res.json?.environments).toEqual(["sandbox", "production"]);
    } finally {
      db.close();
    }
  });

  it("refuses saving integration when INTEGRATIONS_ENCRYPTION_KEY is missing or invalid", async () => {
    const { app, db } = createApp({
      dbPath: path.join(tmpDir, "nokey.db"),
      uploadsDir: path.join(tmpDir, "nokey-up"),
      env: { NODE_ENV: "test" },
    });
    try {
      const reg = await reqJson(app, "/api/auth/register", {
        method: "POST",
        body: {
          companyName: "Empresa Sem Chave",
          name: "Admin",
          email: "admin@semchave.example",
          password: "Password123!",
        },
      });
      const cookie = extractCookie(reg.res);

      const list = await reqJson(app, "/api/integrations", { cookie });
      expect(list.status).toBe(200);
      expect(list.json?.encryptionConfigured).toBe(false);

      const create = await reqJson(app, "/api/integrations", {
        method: "POST",
        cookie,
        body: {
          provider: "nuncia",
          environment: "sandbox",
          baseUrl: "http://127.0.0.1:4100",
          apiKey: "nun_test_key_12345678",
        },
      });
      expect(create.status).toBe(400);
      expect(String(create.json?.error)).toContain("INTEGRATIONS_ENCRYPTION_KEY");
    } finally {
      db.close();
    }
  });

  it("rejects production http URLs and URLs with embedded credentials", async () => {
    const { app, db } = createApp({
      dbPath: path.join(tmpDir, "urlval.db"),
      uploadsDir: path.join(tmpDir, "urlval-up"),
      env: { NODE_ENV: "test", INTEGRATIONS_ENCRYPTION_KEY: TEST_MASTER_KEY },
    });
    try {
      const reg = await reqJson(app, "/api/auth/register", {
        method: "POST",
        body: {
          companyName: "Empresa URL",
          name: "Admin",
          email: "admin@url.example",
          password: "Password123!",
        },
      });
      const cookie = extractCookie(reg.res);

      const prodHttp = await reqJson(app, "/api/integrations", {
        method: "POST",
        cookie,
        body: {
          provider: "nuncia",
          environment: "production",
          baseUrl: "http://nuncia.empresa.example",
          apiKey: "nun_prod_key_12345678",
        },
      });
      expect(prodHttp.status).toBe(400);
      expect(String(prodHttp.json?.error).toLowerCase()).toContain("https");

      const embeddedCreds = await reqJson(app, "/api/integrations", {
        method: "POST",
        cookie,
        body: {
          provider: "nuncia",
          environment: "sandbox",
          baseUrl: "https://user:pass@nuncia.empresa.example",
          apiKey: "nun_sbx_key_12345678",
        },
      });
      expect(embeddedCreds.status).toBe(400);
      expect(String(embeddedCreds.json?.error).toLowerCase()).toContain("credencia");
    } finally {
      db.close();
    }
  });

  it("runs full pilot: vault encryption, deal.won publish, failure/resend, pause/resume, signed callback, replay, and tenant isolation", async () => {
    const calls: Array<{ url: string; method: string; auth: string | null; body: unknown }> = [];
    let nextPublishMode: "ok" | "fail_500" | "network_error" = "ok";

    const fakeFetch: typeof fetch = async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      const method = init?.method || "GET";
      const headers = new Headers(init?.headers);
      const auth = headers.get("authorization");

      if (url.endsWith("/.well-known/ecossistema.json")) {
        return new Response(JSON.stringify({ name: "nuncia", contract_version: 1, version: 1 }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }

      const body = init?.body ? JSON.parse(String(init.body)) : null;
      calls.push({ url, method, auth, body });

      if (nextPublishMode === "network_error") {
        throw new Error("ECONNREFUSED 127.0.0.1:4199");
      }
      if (nextPublishMode === "fail_500") {
        return new Response(JSON.stringify({ error: "Upstream unavailable" }), {
          status: 500,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ id: `nuncia_evt_${calls.length}`, ok: true }), {
        status: 202,
        headers: { "Content-Type": "application/json" },
      });
    };

    const { app, db } = createApp({
      dbPath: path.join(tmpDir, "pilot.db"),
      uploadsDir: path.join(tmpDir, "pilot-up"),
      integrationFetch: fakeFetch,
      env: {
        NODE_ENV: "test",
        INTEGRATIONS_ENCRYPTION_KEY: TEST_MASTER_KEY,
        PUBLIC_BASE_URL: "https://ostiva.example.test",
      },
    });

    try {
      // Register Company A (admin)
      const regA = await reqJson(app, "/api/auth/register", {
        method: "POST",
        body: {
          companyName: "Empresa A",
          name: "Admin A",
          email: "admin@a.example",
          password: "Password123!",
        },
      });
      expect(regA.status).toBe(201);
      const cookieA = extractCookie(regA.res);
      const companyAId = String((regA.json?.company as Record<string, unknown>).id);
      const companyASlug = String((regA.json?.company as Record<string, unknown>).slug);

      // Create supervisor & agent in Company A to test RBAC
      await reqJson(app, "/api/users", {
        method: "POST",
        cookie: cookieA,
        body: {
          name: "Sup A",
          email: "sup@a.example",
          password: "Password123!",
          role: "supervisor",
        },
      });
      await reqJson(app, "/api/users", {
        method: "POST",
        cookie: cookieA,
        body: {
          name: "Agente A",
          email: "agent@a.example",
          password: "Password123!",
          role: "agent",
        },
      });

      const loginSup = await reqJson(app, "/api/auth/login", {
        method: "POST",
        body: { email: "sup@a.example", password: "Password123!" },
      });
      const cookieSup = extractCookie(loginSup.res);

      const loginAgent = await reqJson(app, "/api/auth/login", {
        method: "POST",
        body: { email: "agent@a.example", password: "Password123!" },
      });
      const cookieAgent = extractCookie(loginAgent.res);

      // Agent gets 403 on GET/POST /api/integrations
      expect((await reqJson(app, "/api/integrations", { cookie: cookieAgent })).status).toBe(403);
      // Supervisor gets 403 on POST /api/integrations
      expect(
        (
          await reqJson(app, "/api/integrations", {
            method: "POST",
            cookie: cookieSup,
            body: {
              provider: "nuncia",
              environment: "sandbox",
              baseUrl: "http://127.0.0.1:4199",
              apiKey: "nun_sup_blocked_9999",
            },
          })
        ).status,
      ).toBe(403);

      // Admin configures Nuncia sandbox
      const secretApiKey = "nun_sandbox_live_secret_9876";
      const createInt = await reqJson(app, "/api/integrations", {
        method: "POST",
        cookie: cookieA,
        body: {
          provider: "nuncia",
          environment: "sandbox",
          baseUrl: "http://127.0.0.1:4199/",
          apiKey: secretApiKey,
        },
      });
      expect(createInt.status).toBe(201);
      const integrationA = createInt.json?.integration as Record<string, unknown>;
      const integrationAId = String(integrationA.id);
      const generatedCallbackSecret = String(createInt.json?.callbackSecret || "");
      expect(generatedCallbackSecret.startsWith("whsec_")).toBe(true);
      expect(integrationA.apiKeyLast4).toBe("9876");
      expect(createInt.text).not.toContain(secretApiKey);

      // GET never returns apiKey or callbackSecret
      const listA = await reqJson(app, "/api/integrations", { cookie: cookieA });
      expect(listA.status).toBe(200);
      expect(listA.text).not.toContain(secretApiKey);
      expect(listA.text).not.toContain(generatedCallbackSecret);

      // DB stores ciphertext, never plaintext
      const rawRow = db
        .prepare(
          `SELECT api_key_ciphertext, callback_secret_ciphertext FROM integrations WHERE id = ?`,
        )
        .get(integrationAId) as {
        api_key_ciphertext: string;
        callback_secret_ciphertext: string;
      };
      expect(rawRow.api_key_ciphertext.startsWith("v1:")).toBe(true);
      expect(rawRow.api_key_ciphertext).not.toContain(secretApiKey);
      expect(rawRow.callback_secret_ciphertext.startsWith("v1:")).toBe(true);
      expect(rawRow.callback_secret_ciphertext).not.toContain(generatedCallbackSecret);

      // Backup JSON never exposes secrets or ciphertexts
      const backupA = await reqJson(app, "/api/backup.json", { cookie: cookieA });
      expect(backupA.status).toBe(200);
      expect(backupA.text).not.toContain(secretApiKey);
      expect(backupA.text).not.toContain(generatedCallbackSecret);
      expect(backupA.text).not.toContain(rawRow.api_key_ciphertext);

      // Test discovery endpoint
      const testRes = await reqJson(app, `/api/integrations/${integrationAId}/test`, {
        method: "POST",
        cookie: cookieA,
      });
      expect(testRes.status).toBe(200);
      expect(testRes.json?.ok).toBe(true);
      expect(testRes.json?.discoveredName).toBe("nuncia");

      // Create Webchat channel + visitor message -> creates contact + conversation
      await reqJson(app, "/api/channels", {
        method: "POST",
        cookie: cookieA,
        body: { type: "webchat", name: "Chat A", externalId: companyASlug },
      });
      const msgRes = await reqJson(app, `/api/public/webchat/${companyASlug}/messages`, {
        method: "POST",
        body: {
          visitorId: "vis-eco-1",
          name: "Carla Oliveira",
          email: "carla@cliente.example",
          phone: "+5511988887777",
          body: "Quero fechar o plano anual.",
        },
      });
      expect(msgRes.status).toBe(201);
      const conversationId = String(msgRes.json?.conversationId);
      const contactId = String(msgRes.json?.contactId);

      // Create Deal 1 linked to conversation and close as won
      const deal1Res = await reqJson(app, "/api/deals", {
        method: "POST",
        cookie: cookieA,
        body: {
          title: "Plano Anual Carla",
          contactId,
          conversationId,
          valueCents: 350000,
          probability: 80,
        },
      });
      expect(deal1Res.status).toBe(201);
      const deal1Id = String((deal1Res.json?.deal as Record<string, unknown>).id);

      const won1 = await reqJson(app, `/api/deals/${deal1Id}`, {
        method: "PATCH",
        cookie: cookieA,
        body: { status: "won", probability: 100 },
      });
      expect(won1.status).toBe(200);
      expect((won1.json?.integrationPublication as Record<string, unknown>).status).toBe(
        "published",
      );

      // Verify exact POST /v1/events call to Nuncia
      expect(calls).toHaveLength(1);
      expect(calls[0].url).toBe("http://127.0.0.1:4199/v1/events");
      expect(calls[0].method).toBe("POST");
      expect(calls[0].auth).toBe(`Bearer ${secretApiKey}`);

      const envBody = calls[0].body as Record<string, unknown>;
      expect(JSON.stringify(envBody).length).toBeLessThan(2048);
      expect(envBody.type).toBe("lead.ganho");
      expect(envBody.version).toBe(1);
      expect(envBody.source).toBe("ostiva");
      expect(envBody.environment).toBe("sandbox");
      expect(String(envBody.id)).toMatch(/^evt_/);
      expect(String(envBody.correlation_id)).toMatch(/^cor_/);
      expect(envBody.causation_id).toBeNull();
      expect(String(envBody.tenant_ref)).toMatch(/^emp_/);
      expect(String(envBody.tenant_ref)).not.toContain(companyAId);
      expect(envBody.idempotency_key).toBe(`ostiva:deal:${deal1Id}:ganho`);
      expect(envBody.idempotencyKey).toBe(`ostiva:deal:${deal1Id}:ganho`);
      expect((envBody.links as Record<string, unknown>).status_callback).toBe(
        `https://ostiva.example.test/api/integrations/callback/${integrationAId}`,
      );
      const envData = envBody.data as Record<string, unknown>;
      expect((envData.deal as Record<string, unknown>).id).toBe(deal1Id);
      expect((envData.deal as Record<string, unknown>).currency).toBe("BRL");
      expect((envData.contact as Record<string, unknown>).name).toBe("Carla Oliveira");
      expect(envData.conversation_id).toBe(conversationId);

      // Closing again (won -> won) must NOT republish
      const won1Again = await reqJson(app, `/api/deals/${deal1Id}`, {
        method: "PATCH",
        cookie: cookieA,
        body: { status: "won" },
      });
      expect(won1Again.status).toBe(200);
      expect(calls).toHaveLength(1);

      // Supervisor can read publications log
      const supLog = await reqJson(app, `/api/integrations/${integrationAId}/publications`, {
        cookie: cookieSup,
      });
      expect(supLog.status).toBe(200);
      const supPubs = supLog.json?.publications as Array<Record<string, unknown>>;
      expect(supPubs).toHaveLength(1);
      expect(supPubs[0].status).toBe("published");
      const pub1Id = String(supPubs[0].id);

      // Resending an already-published publication must NOT call Nuncia again
      const resendPublished = await reqJson(
        app,
        `/api/integrations/publications/${pub1Id}/resend`,
        { method: "POST", cookie: cookieA },
      );
      expect(resendPublished.status).toBe(200);
      expect(resendPublished.json?.alreadyPublished).toBe(true);
      expect(calls).toHaveLength(1);

      // ---- Failure + Resend with SAME idempotency_key & event_id ----
      const deal2Res = await reqJson(app, "/api/deals", {
        method: "POST",
        cookie: cookieA,
        body: { title: "Expansão Filial", contactId, valueCents: 120000 },
      });
      const deal2Id = String((deal2Res.json?.deal as Record<string, unknown>).id);

      nextPublishMode = "fail_500";
      const won2 = await reqJson(app, `/api/deals/${deal2Id}`, {
        method: "PATCH",
        cookie: cookieA,
        body: { status: "won" },
      });
      expect(won2.status).toBe(200);
      expect((won2.json?.deal as Record<string, unknown>).status).toBe("won");
      expect((won2.json?.integrationPublication as Record<string, unknown>).status).toBe("failed");
      expect(calls).toHaveLength(2);
      const failedBody = calls[1].body as Record<string, unknown>;

      const deal2EventsFail = await reqJson(app, `/api/deals/${deal2Id}/integration-events`, {
        cookie: cookieA,
      });
      const failedPub = (deal2EventsFail.json?.publications as Array<Record<string, unknown>>)[0];
      expect(failedPub.status).toBe("failed");
      expect(failedPub.attempts).toBe(1);

      nextPublishMode = "ok";
      const resend2 = await reqJson(
        app,
        `/api/integrations/publications/${String(failedPub.id)}/resend`,
        { method: "POST", cookie: cookieA },
      );
      expect(resend2.status).toBe(200);
      expect((resend2.json?.publication as Record<string, unknown>).status).toBe("published");
      expect((resend2.json?.publication as Record<string, unknown>).attempts).toBe(2);
      expect(calls).toHaveLength(3);
      const resentBody = calls[2].body as Record<string, unknown>;
      expect(resentBody.id).toBe(failedBody.id);
      expect(resentBody.idempotency_key).toBe(failedBody.idempotency_key);
      expect(resentBody.correlation_id).toBe(failedBody.correlation_id);

      // ---- Paused integration -> records paused without calling double; resume sends ----
      const pauseRes = await reqJson(app, `/api/integrations/${integrationAId}/pause`, {
        method: "POST",
        cookie: cookieA,
      });
      expect(pauseRes.status).toBe(200);
      expect((pauseRes.json?.integration as Record<string, unknown>).status).toBe("paused");

      const deal3Res = await reqJson(app, "/api/deals", {
        method: "POST",
        cookie: cookieA,
        body: { title: "Contrato Pausado", contactId, valueCents: 90000 },
      });
      const deal3Id = String((deal3Res.json?.deal as Record<string, unknown>).id);
      const won3 = await reqJson(app, `/api/deals/${deal3Id}`, {
        method: "PATCH",
        cookie: cookieA,
        body: { status: "won" },
      });
      expect(won3.status).toBe(200);
      expect((won3.json?.integrationPublication as Record<string, unknown>).status).toBe("paused");
      expect(calls).toHaveLength(3); // NOT called while paused!

      const resumeRes = await reqJson(app, `/api/integrations/${integrationAId}/resume`, {
        method: "POST",
        cookie: cookieA,
      });
      expect(resumeRes.status).toBe(200);
      expect(resumeRes.json?.retried).toBe(1);
      expect(resumeRes.json?.publishedCount).toBe(1);
      expect(calls).toHaveLength(4);

      // ---- Signed Callback (followup.criado) + Replay + Invalid Sig + Old Timestamp ----
      const cbPayload = JSON.stringify({
        type: "followup.criado",
        correlation_id: String(envBody.correlation_id),
        data: { summary: "Sequência de onboarding criada no destino" },
      });
      const nowSec = Math.floor(Date.now() / 1000);
      const validSig = signStandardWebhook({
        rawBody: cbPayload,
        webhookId: "msg_cb_001",
        webhookTimestamp: nowSec,
        secret: generatedCallbackSecret,
      });

      // Invalid signature -> 401
      const badSigRes = await reqJson(app, `/api/integrations/callback/${integrationAId}`, {
        method: "POST",
        rawBody: cbPayload,
        headers: {
          "Content-Type": "application/json",
          "webhook-id": "msg_cb_bad",
          "webhook-timestamp": String(nowSec),
          "webhook-signature": "v1,invalidbase64signature==",
        },
      });
      expect(badSigRes.status).toBe(401);

      // Stale timestamp (> 5 min) -> 401
      const oldTs = nowSec - 600;
      const oldSig = signStandardWebhook({
        rawBody: cbPayload,
        webhookId: "msg_cb_old",
        webhookTimestamp: oldTs,
        secret: generatedCallbackSecret,
      });
      const oldTsRes = await reqJson(app, `/api/integrations/callback/${integrationAId}`, {
        method: "POST",
        rawBody: cbPayload,
        headers: {
          "Content-Type": "application/json",
          "webhook-id": "msg_cb_old",
          "webhook-timestamp": String(oldTs),
          "webhook-signature": oldSig,
        },
      });
      expect(oldTsRes.status).toBe(401);

      // Valid callback -> 200, linked to deal1 & conversation system message
      const validCbRes = await reqJson(app, `/api/integrations/callback/${integrationAId}`, {
        method: "POST",
        rawBody: cbPayload,
        headers: {
          "Content-Type": "application/json",
          "webhook-id": "msg_cb_001",
          "webhook-timestamp": String(nowSec),
          "webhook-signature": validSig,
        },
      });
      expect(validCbRes.status).toBe(200);
      expect(validCbRes.json?.linked).toBe(true);
      expect(validCbRes.json?.dealId).toBe(deal1Id);

      // Replay with same webhook-id -> 200 duplicate:true without duplicating message
      const replayCbRes = await reqJson(app, `/api/integrations/callback/${integrationAId}`, {
        method: "POST",
        rawBody: cbPayload,
        headers: {
          "Content-Type": "application/json",
          "webhook-id": "msg_cb_001",
          "webhook-timestamp": String(nowSec),
          "webhook-signature": validSig,
        },
      });
      expect(replayCbRes.status).toBe(200);
      expect(replayCbRes.json?.duplicate).toBe(true);

      // Verify deal1 integration events & conversation system message (only 1!)
      const deal1Events = await reqJson(app, `/api/deals/${deal1Id}/integration-events`, {
        cookie: cookieA,
      });
      expect(deal1Events.status).toBe(200);
      expect(deal1Events.json?.callbacks as Array<Record<string, unknown>>).toHaveLength(1);
      expect((deal1Events.json?.callbacks as Array<Record<string, unknown>>)[0].eventType).toBe(
        "followup.criado",
      );

      const convDetail = await reqJson(app, `/api/conversations/${conversationId}`, {
        cookie: cookieA,
      });
      const sysMsgs = (convDetail.json?.messages as Array<Record<string, unknown>>).filter(
        (m) => m.direction === "system" && String(m.body).includes("followup.criado"),
      );
      expect(sysMsgs).toHaveLength(1);

      // ---- Tenant Isolation (Company B) ----
      const regB = await reqJson(app, "/api/auth/register", {
        method: "POST",
        body: {
          companyName: "Empresa B",
          name: "Admin B",
          email: "admin@b.example",
          password: "Password123!",
        },
      });
      const cookieB = extractCookie(regB.res);

      // Company B cannot access Company A's integration or publications
      expect(
        (
          await reqJson(app, `/api/integrations/${integrationAId}`, {
            method: "PATCH",
            cookie: cookieB,
            body: { baseUrl: "http://127.0.0.1:9999" },
          })
        ).status,
      ).toBe(404);
      expect(
        (
          await reqJson(app, `/api/integrations/${integrationAId}/test`, {
            method: "POST",
            cookie: cookieB,
          })
        ).status,
      ).toBe(404);
      expect(
        (
          await reqJson(app, `/api/integrations/${integrationAId}/publications`, {
            cookie: cookieB,
          })
        ).status,
      ).toBe(404);
      expect(
        (
          await reqJson(app, `/api/integrations/publications/${pub1Id}/resend`, {
            method: "POST",
            cookie: cookieB,
          })
        ).status,
      ).toBe(404);

      // Company B creates its own integration and receives a callback pointing at Company A's dealId
      const createIntB = await reqJson(app, "/api/integrations", {
        method: "POST",
        cookie: cookieB,
        body: {
          provider: "nuncia",
          environment: "sandbox",
          baseUrl: "http://127.0.0.1:4199",
          apiKey: "nun_company_b_key_1234",
        },
      });
      const intBId = String((createIntB.json?.integration as Record<string, unknown>).id);
      const secretB = String(createIntB.json?.callbackSecret);

      const crossPayload = JSON.stringify({
        type: "proposta.aceita",
        data: { deal_id: deal1Id, summary: "Tentativa cross-tenant" },
      });
      const crossSig = signStandardWebhook({
        rawBody: crossPayload,
        webhookId: "msg_cross_1",
        webhookTimestamp: nowSec,
        secret: secretB,
      });
      const crossRes = await reqJson(app, `/api/integrations/callback/${intBId}`, {
        method: "POST",
        rawBody: crossPayload,
        headers: {
          "Content-Type": "application/json",
          "webhook-id": "msg_cross_1",
          "webhook-timestamp": String(nowSec),
          "webhook-signature": crossSig,
        },
      });
      // Must NOT link to Company A's deal; returns 202 orphan
      expect(crossRes.status).toBe(202);
      expect(crossRes.json?.linked).toBe(false);

      // Company A's deal1 still has only 1 callback
      const deal1EventsAfter = await reqJson(app, `/api/deals/${deal1Id}/integration-events`, {
        cookie: cookieA,
      });
      expect(deal1EventsAfter.json?.callbacks as Array<Record<string, unknown>>).toHaveLength(1);
    } finally {
      db.close();
    }
  });
});
