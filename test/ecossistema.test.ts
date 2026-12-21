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
      expect(res.json?.emits).toEqual(["lead.ganho"]);
      expect(res.json?.consumes).toEqual(["followup.criado"]);
      const roadmap = res.json?.contract_roadmap as Record<string, unknown>;
      expect(roadmap.emits).toEqual([
        "lead.criado",
        "lead.perdido",
        "conversa.transferida",
        "conversa.resolvida",
      ]);
      expect(roadmap.consumes).toContain("proposta.aceita");
      expect(res.json?.environments).toEqual(["sandbox", "production"]);
      const moduleApi = res.json?.module_api as Record<string, unknown>;
      expect(moduleApi.scope).toBe("module:read");
      expect(String(moduleApi.auth)).toContain("hash");
      expect(moduleApi.endpoints).toEqual([
        "/api/modulo/negocios-ganhos",
        "/api/modulo/negocios/:id",
        "/api/modulo/leads",
        "/api/modulo/integracoes/status",
      ]);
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

  it("exposes scoped module API keys (SHA-256 hash only) and read-only /api/modulo/* endpoints with tenant isolation", async () => {
    let publishOk = true;
    const fakeFetch: typeof fetch = async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.endsWith("/.well-known/ecossistema.json")) {
        return new Response(JSON.stringify({ name: "nuncia", contract_version: 1, version: 1 }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (!publishOk) {
        return new Response(JSON.stringify({ error: "Upstream 503" }), {
          status: 503,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ id: "nuncia_evt_mod_1" }), {
        status: 202,
        headers: { "Content-Type": "application/json" },
      });
    };

    const { app, db } = createApp({
      dbPath: path.join(tmpDir, "modulo.db"),
      uploadsDir: path.join(tmpDir, "modulo-up"),
      integrationFetch: fakeFetch,
      env: {
        NODE_ENV: "test",
        INTEGRATIONS_ENCRYPTION_KEY: TEST_MASTER_KEY,
        PUBLIC_BASE_URL: "https://ostiva.modulo.test",
      },
    });

    try {
      // Company A (admin, supervisor, agent)
      const regA = await reqJson(app, "/api/auth/register", {
        method: "POST",
        body: {
          companyName: "Empresa Modulo A",
          name: "Admin A",
          email: "admin@moda.example",
          password: "Password123!",
        },
      });
      const cookieA = extractCookie(regA.res);
      const slugA = String((regA.json?.company as Record<string, unknown>).slug);

      await reqJson(app, "/api/users", {
        method: "POST",
        cookie: cookieA,
        body: {
          name: "Sup A",
          email: "sup@moda.example",
          password: "Password123!",
          role: "supervisor",
        },
      });
      await reqJson(app, "/api/users", {
        method: "POST",
        cookie: cookieA,
        body: {
          name: "Agent A",
          email: "ag@moda.example",
          password: "Password123!",
          role: "agent",
        },
      });
      const cookieSup = extractCookie(
        (
          await reqJson(app, "/api/auth/login", {
            method: "POST",
            body: { email: "sup@moda.example", password: "Password123!" },
          })
        ).res,
      );
      const cookieAgent = extractCookie(
        (
          await reqJson(app, "/api/auth/login", {
            method: "POST",
            body: { email: "ag@moda.example", password: "Password123!" },
          })
        ).res,
      );

      // RBAC: agent cannot list or create; supervisor can list, cannot create or revoke
      expect((await reqJson(app, "/api/module-keys", { cookie: cookieAgent })).status).toBe(403);
      expect(
        (
          await reqJson(app, "/api/module-keys", {
            method: "POST",
            cookie: cookieAgent,
            body: { name: "Negado", environment: "sandbox" },
          })
        ).status,
      ).toBe(403);
      expect((await reqJson(app, "/api/module-keys", { cookie: cookieSup })).status).toBe(200);
      expect(
        (
          await reqJson(app, "/api/module-keys", {
            method: "POST",
            cookie: cookieSup,
            body: { name: "Negado Sup", environment: "sandbox" },
          })
        ).status,
      ).toBe(403);

      // Admin creates a module API key
      const createKey = await reqJson(app, "/api/module-keys", {
        method: "POST",
        cookie: cookieA,
        body: { name: "Casca Sandbox", environment: "sandbox" },
      });
      expect(createKey.status).toBe(201);
      const rawKeyA = String(createKey.json?.apiKey || "");
      expect(rawKeyA.startsWith("ostmod_")).toBe(true);
      const keyMetaA = createKey.json?.key as Record<string, unknown>;
      const keyIdA = String(keyMetaA.id);
      expect(keyMetaA.scope).toBe("module:read");
      expect(keyMetaA.keyLast4).toBe(rawKeyA.slice(-4));
      expect(keyMetaA.revokedAt).toBeNull();
      expect(keyMetaA.lastUsedAt).toBeNull();

      // Supervisor cannot revoke
      expect(
        (
          await reqJson(app, `/api/module-keys/${keyIdA}/revoke`, {
            method: "POST",
            cookie: cookieSup,
          })
        ).status,
      ).toBe(403);

      // DB stores only SHA-256 hash, never plaintext
      const dbKeyRow = db
        .prepare(`SELECT key_hash, key_last4, scope FROM module_api_keys WHERE id = ?`)
        .get(keyIdA) as { key_hash: string; key_last4: string; scope: string };
      const expectedHash = crypto.createHash("sha256").update(rawKeyA, "utf8").digest("hex");
      expect(dbKeyRow.key_hash).toBe(expectedHash);
      expect(dbKeyRow.key_hash).not.toContain(rawKeyA);
      expect(dbKeyRow.scope).toBe("module:read");

      // Listing never returns plaintext key or hash
      const listKeys = await reqJson(app, "/api/module-keys", { cookie: cookieA });
      expect(listKeys.status).toBe(200);
      expect(listKeys.text).not.toContain(rawKeyA);
      expect(listKeys.text).not.toContain(expectedHash);

      // Backup never exposes module key or hash
      const backup = await reqJson(app, "/api/backup.json", { cookie: cookieA });
      expect(backup.status).toBe(200);
      expect(backup.text).not.toContain(rawKeyA);
      expect(backup.text).not.toContain(expectedHash);

      // Company B (separate tenant) with its own won deal
      const regB = await reqJson(app, "/api/auth/register", {
        method: "POST",
        body: {
          companyName: "Empresa Modulo B",
          name: "Admin B",
          email: "admin@modb.example",
          password: "Password123!",
        },
      });
      const cookieB = extractCookie(regB.res);
      const ctB = await reqJson(app, "/api/contacts", {
        method: "POST",
        cookie: cookieB,
        body: { name: "Lead B", email: "leadb@b.example" },
      });
      const dealBRes = await reqJson(app, "/api/deals", {
        method: "POST",
        cookie: cookieB,
        body: {
          title: "Negócio Exclusivo B",
          contactId: String((ctB.json?.contact as Record<string, unknown>).id),
          valueCents: 99000,
        },
      });
      const dealBId = String((dealBRes.json?.deal as Record<string, unknown>).id);
      await reqJson(app, `/api/deals/${dealBId}`, {
        method: "PATCH",
        cookie: cookieB,
        body: { status: "won", probability: 100 },
      });

      // Configure Nuncia in Company A + test discovery
      const nunciaSecretKey = "nun_secret_modulo_5555";
      const intARes = await reqJson(app, "/api/integrations", {
        method: "POST",
        cookie: cookieA,
        body: {
          provider: "nuncia",
          environment: "sandbox",
          baseUrl: "http://127.0.0.1:4199",
          apiKey: nunciaSecretKey,
        },
      });
      const intAId = String((intARes.json?.integration as Record<string, unknown>).id);
      const cbSecretA = String(intARes.json?.callbackSecret);
      await reqJson(app, `/api/integrations/${intAId}/test`, { method: "POST", cookie: cookieA });

      // Create channel, conversation and 2 deals in Company A (1 published + callback, 1 failed)
      await reqJson(app, "/api/channels", {
        method: "POST",
        cookie: cookieA,
        body: { type: "webchat", name: "Webchat A", externalId: slugA },
      });
      const wc = await reqJson(app, `/api/public/webchat/${slugA}/messages`, {
        method: "POST",
        body: {
          visitorId: "vis-mod-1",
          name: "Renata Lima",
          email: "renata@cliente.example",
          phone: "+5511977776666",
          body: "Vamos fechar hoje.",
        },
      });
      const convAId = String(wc.json?.conversationId);
      const contactAId = String(wc.json?.contactId);

      const dealA1Res = await reqJson(app, "/api/deals", {
        method: "POST",
        cookie: cookieA,
        body: {
          title: "Contrato Renata",
          contactId: contactAId,
          conversationId: convAId,
          valueCents: 420000,
          probability: 90,
        },
      });
      const dealA1Id = String((dealA1Res.json?.deal as Record<string, unknown>).id);
      await reqJson(app, `/api/deals/${dealA1Id}`, {
        method: "PATCH",
        cookie: cookieA,
        body: { status: "won", probability: 100 },
      });

      // Signed callback for dealA1
      const nowSec = Math.floor(Date.now() / 1000);
      const cbPayload = JSON.stringify({
        type: "followup.criado",
        data: { deal_id: dealA1Id, summary: "Follow-up Tovena agendado" },
      });
      const cbSig = signStandardWebhook({
        rawBody: cbPayload,
        webhookId: "wh_mod_1",
        webhookTimestamp: nowSec,
        secret: cbSecretA,
      });
      expect(
        (
          await reqJson(app, `/api/integrations/callback/${intAId}`, {
            method: "POST",
            rawBody: cbPayload,
            headers: {
              "Content-Type": "application/json",
              "webhook-id": "wh_mod_1",
              "webhook-timestamp": String(nowSec),
              "webhook-signature": cbSig,
            },
          })
        ).status,
      ).toBe(200);

      // Second deal fails publication
      publishOk = false;
      const dealA2Res = await reqJson(app, "/api/deals", {
        method: "POST",
        cookie: cookieA,
        body: {
          title: "Contrato Falha",
          contactId: contactAId,
          valueCents: 150000,
        },
      });
      const dealA2Id = String((dealA2Res.json?.deal as Record<string, unknown>).id);
      await reqJson(app, `/api/deals/${dealA2Id}`, {
        method: "PATCH",
        cookie: cookieA,
        body: { status: "won", probability: 100 },
      });

      const bearerA = { Authorization: `Bearer ${rawKeyA}` };

      // 1) GET /api/modulo/negocios-ganhos (no session cookie; tenant-isolated)
      const ganhos = await reqJson(app, "/api/modulo/negocios-ganhos?limit=10", {
        headers: bearerA,
      });
      expect(ganhos.status).toBe(200);
      const ganhosItems = ganhos.json?.items as Array<Record<string, unknown>>;
      expect(ganhosItems).toHaveLength(2);
      expect(ganhos.text).not.toContain("Negócio Exclusivo B");
      expect(ganhos.text).not.toContain(nunciaSecretKey);

      const item1 = ganhosItems.find((i) => i.id === dealA1Id)!;
      expect(item1.titulo).toBe("Contrato Renata");
      expect(item1.valor_cents).toBe(420000);
      expect(item1.moeda).toBe("BRL");
      expect(item1.conversation_id).toBe(convAId);
      expect(item1.integracao_status).toBe("publicado");
      expect((item1.ultimo_retorno as Record<string, unknown>).tipo).toBe("followup.criado");
      expect((item1.contato as Record<string, unknown>).nome).toBe("Renata Lima");

      const item2 = ganhosItems.find((i) => i.id === dealA2Id)!;
      expect(item2.integracao_status).toBe("falhou");

      // since filter & limit ceiling (limit=500 clamped to 100)
      const futureSince = new Date(Date.now() + 60_000).toISOString();
      const ganhosFuture = await reqJson(
        app,
        `/api/modulo/negocios-ganhos?since=${encodeURIComponent(futureSince)}&limit=500`,
        { headers: bearerA },
      );
      expect(ganhosFuture.status).toBe(200);
      expect(ganhosFuture.json?.limit).toBe(100);
      expect(ganhosFuture.json?.items as unknown[]).toHaveLength(0);

      // Invalid since and limit -> 400
      expect(
        (
          await reqJson(app, "/api/modulo/negocios-ganhos?since=nao-e-data", {
            headers: bearerA,
          })
        ).status,
      ).toBe(400);
      expect(
        (
          await reqJson(app, "/api/modulo/negocios-ganhos?since=2026-02-31", {
            headers: bearerA,
          })
        ).status,
      ).toBe(400);
      expect(
        (
          await reqJson(app, "/api/modulo/negocios-ganhos?limit=0", {
            headers: bearerA,
          })
        ).status,
      ).toBe(400);
      expect(
        (
          await reqJson(app, "/api/modulo/negocios-ganhos?limit=abc", {
            headers: bearerA,
          })
        ).status,
      ).toBe(400);

      // 2) GET /api/modulo/negocios/:id (detail with publications, callbacks, conversation)
      const detail1 = await reqJson(app, `/api/modulo/negocios/${dealA1Id}`, {
        headers: bearerA,
      });
      expect(detail1.status).toBe(200);
      expect((detail1.json?.negocio as Record<string, unknown>).status).toBe("won");
      expect((detail1.json?.conversa as Record<string, unknown>).id).toBe(convAId);
      expect((detail1.json?.conversa as Record<string, unknown>).canal).toBe("webchat");
      const detailInt = detail1.json?.integracao as Record<string, unknown>;
      expect(detailInt.publicacoes as unknown[]).toHaveLength(1);
      expect(detailInt.retornos as unknown[]).toHaveLength(1);
      expect(detail1.text).not.toContain(nunciaSecretKey);
      expect(detail1.text).not.toContain(cbSecretA);

      // Another company's deal -> 404
      expect(
        (await reqJson(app, `/api/modulo/negocios/${dealBId}`, { headers: bearerA })).status,
      ).toBe(404);

      // 3) GET /api/modulo/leads
      const leads = await reqJson(app, "/api/modulo/leads?limit=10", { headers: bearerA });
      expect(leads.status).toBe(200);
      const leadItems = leads.json?.items as Array<Record<string, unknown>>;
      expect(leadItems).toHaveLength(1);
      expect(leadItems[0].nome).toBe("Renata Lima");
      expect(leadItems[0].negocio_recente).toBeTruthy();
      expect(leads.text).not.toContain("Lead B");

      // 4) GET /api/modulo/integracoes/status (no secrets/ciphertext)
      const statusRes = await reqJson(app, "/api/modulo/integracoes/status", {
        headers: bearerA,
      });
      expect(statusRes.status).toBe(200);
      expect(statusRes.text).not.toContain(nunciaSecretKey);
      expect(statusRes.text).not.toContain(cbSecretA);
      expect(statusRes.text).not.toContain("ciphertext");
      expect((statusRes.json?.integracoes as unknown[]).length).toBe(1);
      const pubCounts = statusRes.json?.publicacoes as Record<string, number>;
      expect(pubCounts.published).toBe(1);
      expect(pubCounts.failed).toBe(1);
      expect(pubCounts.total).toBe(2);
      expect((statusRes.json?.falhas_recentes as unknown[]).length).toBe(1);
      expect((statusRes.json?.ultimos_retornos as unknown[]).length).toBe(1);

      // last_used_at was updated
      const listAfterUse = await reqJson(app, "/api/module-keys", { cookie: cookieA });
      const usedKey = (listAfterUse.json?.keys as Array<Record<string, unknown>>).find(
        (k) => k.id === keyIdA,
      )!;
      expect(usedKey.lastUsedAt).not.toBeNull();

      // Invalid / missing keys -> 401
      expect((await reqJson(app, "/api/modulo/negocios-ganhos")).status).toBe(401);
      expect(
        (
          await reqJson(app, "/api/modulo/negocios-ganhos", {
            headers: { Authorization: "Bearer ostmod_invalida_00000000" },
          })
        ).status,
      ).toBe(401);

      // Revoke key -> 401 on subsequent calls
      const rev = await reqJson(app, `/api/module-keys/${keyIdA}/revoke`, {
        method: "POST",
        cookie: cookieA,
      });
      expect(rev.status).toBe(200);
      expect((rev.json?.key as Record<string, unknown>).revokedAt).not.toBeNull();

      expect((await reqJson(app, "/api/modulo/negocios-ganhos", { headers: bearerA })).status).toBe(
        401,
      );
    } finally {
      db.close();
    }
  });

  it("proves dual criterion: complete standalone journey without any integration or module key", async () => {
    const { app, db } = createApp({
      dbPath: path.join(tmpDir, "standalone.db"),
      uploadsDir: path.join(tmpDir, "standalone-up"),
      env: { NODE_ENV: "test" }, // No INTEGRATIONS_ENCRYPTION_KEY, no Nuncia, no module keys
    });
    try {
      // 1. Register company
      const reg = await reqJson(app, "/api/auth/register", {
        method: "POST",
        body: {
          companyName: "Clinica Standalone",
          name: "Dra. Sofia",
          email: "sofia@standalone.example",
          password: "Password123!",
        },
      });
      expect(reg.status).toBe(201);
      const cookie = extractCookie(reg.res);
      const slug = String((reg.json?.company as Record<string, unknown>).slug);

      // Integrations & module keys endpoints work cleanly in empty state without blocking
      const ints = await reqJson(app, "/api/integrations", { cookie });
      expect(ints.status).toBe(200);
      expect(ints.json?.integrations as unknown[]).toHaveLength(0);
      const mkeys = await reqJson(app, "/api/module-keys", { cookie });
      expect(mkeys.status).toBe(200);
      expect(mkeys.json?.keys as unknown[]).toHaveLength(0);

      // 2. Channel + inbound contact + conversation
      expect(
        (
          await reqJson(app, "/api/channels", {
            method: "POST",
            cookie,
            body: { type: "webchat", name: "Site", externalId: slug },
          })
        ).status,
      ).toBe(201);

      const inbound = await reqJson(app, `/api/public/webchat/${slug}/messages`, {
        method: "POST",
        body: {
          visitorId: "vis-solo-1",
          name: "Bruno Costa",
          email: "bruno@solo.example",
          body: "Preciso de avaliação para implante.",
        },
      });
      expect(inbound.status).toBe(201);
      const convId = String(inbound.json?.conversationId);
      const contactId = String(inbound.json?.contactId);

      // Reply to conversation
      expect(
        (
          await reqJson(app, `/api/conversations/${convId}/messages`, {
            method: "POST",
            cookie,
            body: { body: "Olá Bruno, horário confirmado para amanhã às 10h." },
          })
        ).status,
      ).toBe(201);

      // 3. Deal created and closed as won with zero integration configured
      const dealRes = await reqJson(app, "/api/deals", {
        method: "POST",
        cookie,
        body: {
          title: "Tratamento Bruno",
          contactId,
          conversationId: convId,
          valueCents: 280000,
        },
      });
      expect(dealRes.status).toBe(201);
      const dealId = String((dealRes.json?.deal as Record<string, unknown>).id);

      const won = await reqJson(app, `/api/deals/${dealId}`, {
        method: "PATCH",
        cookie,
        body: { status: "won", probability: 100 },
      });
      expect(won.status).toBe(200);
      expect((won.json?.deal as Record<string, unknown>).status).toBe("won");
      expect((won.json?.integrationPublication as Record<string, unknown>).status).toBe("none");

      // 4. Task created and completed
      const taskRes = await reqJson(app, "/api/tasks", {
        method: "POST",
        cookie,
        body: {
          title: "Confirmar exames pré-operatórios",
          contactId,
          conversationId: convId,
          dueAt: new Date(Date.now() + 86_400_000).toISOString(),
        },
      });
      expect(taskRes.status).toBe(201);
      const taskId = String((taskRes.json?.task as Record<string, unknown>).id);
      expect(
        (
          await reqJson(app, `/api/tasks/${taskId}`, {
            method: "PATCH",
            cookie,
            body: { status: "done" },
          })
        ).status,
      ).toBe(200);

      // 5. Report summary reflects won deal and conversation normally
      const report = await reqJson(app, "/api/reports/summary", { cookie });
      expect(report.status).toBe(200);
      const pipeline = report.json?.pipeline as Record<string, number>;
      const service = report.json?.service as Record<string, number>;
      expect(pipeline.wonCount).toBe(1);
      expect(pipeline.wonValueCents).toBe(280000);
      expect(service.totalConversations).toBe(1);
    } finally {
      db.close();
    }
  });
});
