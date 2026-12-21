import fs from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { Hono, type Context } from "hono";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import type { ChannelType, UserRole } from "../shared/types.js";
import { openDatabase } from "./db.js";
import {
  createSessionToken,
  hashPassword,
  hashToken,
  newId,
  slugify,
  verifyMetaSignature,
  verifyPassword,
} from "./security.js";
import {
  createAiProvider,
  createMetaProvider,
  type AiProvider,
  type OutboundProvider,
} from "./providers.js";
import {
  assignAgentForDepartment,
  ingestInboundEvent,
  normalizeEmail,
  normalizeMetaWebhookPayload,
  normalizePhone,
} from "./routing.js";
import { buildCompanyBackup, buildReportCsv, buildReportSummary } from "./reports.js";
import {
  buildLeadGanhoEnvelope,
  buildStatusCallbackUrl,
  buildWellKnownPayload,
  decryptSecret,
  ECOSSISTEMA_SCOPE,
  EncryptionKeyError,
  encryptSecret,
  extractCallbackSummary,
  extractLast4,
  generateCallbackSecret,
  generateModuleApiKey,
  hashModuleApiKey,
  MODULE_API_SCOPE,
  MODULE_KEY_PREFIX,
  publishEnvelopeToNuncia,
  resolveEncryptionKey,
  testNunciaDiscovery,
  validateIntegrationBaseUrl,
  verifyStandardWebhookSignature,
  type LeadGanhoEnvelope,
} from "./ecossistema.js";

const SESSION_COOKIE = "ostiva_session";
const SESSION_TTL_MS = 14 * 24 * 60 * 60 * 1000;

interface AuthState {
  userId: string;
  companyId: string;
  role: UserRole;
  userName: string;
  userEmail: string;
}

interface ModuleAuthState {
  keyId: string;
  companyId: string;
  environment: "sandbox" | "production";
  scope: "module:read";
}

type AppEnv = {
  Variables: {
    auth: AuthState;
    moduleAuth: ModuleAuthState;
  };
};

export interface CreateAppOptions {
  db?: DatabaseSync;
  dbPath?: string;
  uploadsDir?: string;
  staticDir?: string;
  outboundProvider?: OutboundProvider;
  aiProvider?: AiProvider;
  integrationFetch?: typeof fetch;
  env?: NodeJS.ProcessEnv;
}

function parseJsonArray<T = string>(raw: unknown): T[] {
  if (typeof raw !== "string") return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function shouldUseSecureCookie(c: Context, env: NodeJS.ProcessEnv): boolean {
  if (env.COOKIE_SECURE === "1" || env.COOKIE_SECURE === "true") return true;
  const proto = c.req.header("x-forwarded-proto");
  if (proto && proto.split(",")[0].trim().toLowerCase() === "https") return true;
  return c.req.url.startsWith("https://");
}

function uniqueCompanySlug(db: DatabaseSync, companyName: string): string {
  const base = slugify(companyName);
  let candidate = base;
  let idx = 2;
  while (db.prepare(`SELECT 1 FROM companies WHERE slug = ?`).get(candidate)) {
    candidate = `${base}-${idx}`;
    idx += 1;
  }
  return candidate;
}

export function createApp(options: CreateAppOptions = {}) {
  const env = options.env || process.env;
  const dbPath = options.dbPath || env.DATABASE_PATH || "./data/ostiva.db";
  const uploadsDir = path.resolve(options.uploadsDir || env.UPLOADS_DIR || "./data/uploads");
  const staticDir = options.staticDir ? path.resolve(options.staticDir) : null;
  const db = options.db || openDatabase(dbPath);
  const outboundProvider = options.outboundProvider || createMetaProvider(env);
  const aiProvider = options.aiProvider || createAiProvider(env);
  const integrationFetch = options.integrationFetch || fetch;

  fs.mkdirSync(uploadsDir, { recursive: true });

  const app = new Hono<AppEnv>();

  function getPublicBaseUrl(c: Context): { url: string; fromRequestOrigin: boolean } {
    const configured = env.PUBLIC_BASE_URL?.trim();
    if (configured) {
      return { url: configured.replace(/\/+$/, ""), fromRequestOrigin: false };
    }
    try {
      const origin = new URL(c.req.url).origin;
      return { url: origin.replace(/\/+$/, ""), fromRequestOrigin: true };
    } catch {
      return { url: "http://127.0.0.1:3100", fromRequestOrigin: true };
    }
  }

  function mapIntegrationRow(r: Record<string, unknown>, publicBaseUrl: string) {
    const id = String(r.id);
    return {
      id,
      companyId: String(r.company_id),
      provider: String(r.provider) as "nuncia",
      baseUrl: String(r.base_url),
      environment: String(r.environment) as "sandbox" | "production",
      apiKeyConfigured: Boolean(r.api_key_ciphertext),
      apiKeyLast4: String(r.api_key_last4 || ""),
      callbackSecretConfigured: Boolean(r.callback_secret_ciphertext),
      callbackUrl: buildStatusCallbackUrl(publicBaseUrl, id),
      scope: ECOSSISTEMA_SCOPE,
      status: String(r.status) as "active" | "paused",
      lastTestAt: r.last_test_at ? String(r.last_test_at) : null,
      lastTestStatus:
        r.last_test_status === "ok" || r.last_test_status === "failed"
          ? (r.last_test_status as "ok" | "failed")
          : null,
      lastTestError: r.last_test_error ? String(r.last_test_error) : null,
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    };
  }

  function mapPublicationRow(r: Record<string, unknown>) {
    return {
      id: String(r.id),
      companyId: String(r.company_id),
      integrationId: String(r.integration_id),
      dealId: String(r.deal_id),
      dealTitle: r.deal_title ? String(r.deal_title) : null,
      contactId: String(r.contact_id),
      conversationId: r.conversation_id ? String(r.conversation_id) : null,
      eventType: String(r.event_type),
      eventId: String(r.event_id),
      idempotencyKey: String(r.idempotency_key),
      correlationId: String(r.correlation_id),
      environment: String(r.environment) as "sandbox" | "production",
      status: String(r.status) as "queued" | "published" | "failed" | "paused",
      attempts: Number(r.attempts || 0),
      lastError: r.last_error ? String(r.last_error) : null,
      remoteRef: r.remote_ref ? String(r.remote_ref) : null,
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
      publishedAt: r.published_at ? String(r.published_at) : null,
    };
  }

  function mapCallbackRow(r: Record<string, unknown>) {
    let summary: string | null = null;
    if (typeof r.payload_json === "string") {
      try {
        const parsed = JSON.parse(r.payload_json) as Record<string, unknown>;
        summary = extractCallbackSummary(parsed);
      } catch {
        summary = null;
      }
    }
    return {
      id: String(r.id),
      companyId: String(r.company_id),
      integrationId: String(r.integration_id),
      publicationId: r.publication_id ? String(r.publication_id) : null,
      dealId: r.deal_id ? String(r.deal_id) : null,
      dealTitle: r.deal_title ? String(r.deal_title) : null,
      contactId: r.contact_id ? String(r.contact_id) : null,
      conversationId: r.conversation_id ? String(r.conversation_id) : null,
      webhookId: String(r.webhook_id),
      eventType: String(r.event_type),
      summary,
      receivedAt: String(r.received_at),
    };
  }

  function mapModuleKeyRow(r: Record<string, unknown>) {
    return {
      id: String(r.id),
      companyId: String(r.company_id),
      name: String(r.name),
      environment: String(r.environment) as "sandbox" | "production",
      keyLast4: String(r.key_last4),
      scope: String(r.scope) as "module:read",
      revokedAt: r.revoked_at ? String(r.revoked_at) : null,
      lastUsedAt: r.last_used_at ? String(r.last_used_at) : null,
      createdAt: String(r.created_at),
    };
  }

  function parseModuleLimit(
    raw: string | undefined,
    defaultLimit = 50,
    maxLimit = 100,
  ): { ok: true; value: number } | { ok: false; error: string } {
    if (raw === undefined || raw.trim() === "") {
      return { ok: true, value: defaultLimit };
    }
    const trimmed = raw.trim();
    if (!/^\d+$/.test(trimmed)) {
      return { ok: false, error: "Parâmetro limit inválido (use inteiro positivo até 100)" };
    }
    const parsed = Number.parseInt(trimmed, 10);
    if (!Number.isFinite(parsed) || parsed < 1) {
      return { ok: false, error: "Parâmetro limit inválido (use inteiro positivo até 100)" };
    }
    return { ok: true, value: Math.min(parsed, maxLimit) };
  }

  function parseModuleSince(
    raw: string | undefined,
  ): { ok: true; value: string | null } | { ok: false; error: string } {
    if (raw === undefined || raw.trim() === "") {
      return { ok: true, value: null };
    }
    const trimmed = raw.trim();
    const isoRe =
      /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,6})?)?(?:Z|[+-]\d{2}:\d{2})?)?$/;
    if (!isoRe.test(trimmed)) {
      return { ok: false, error: "Parâmetro since inválido (use data ISO-8601)" };
    }
    const ms = Date.parse(trimmed);
    if (Number.isNaN(ms)) {
      return { ok: false, error: "Parâmetro since inválido (use data ISO-8601)" };
    }
    const datePart = trimmed.slice(0, 10);
    const [y, m, d] = datePart.split("-").map((n) => Number.parseInt(n, 10));
    const check = new Date(Date.UTC(y, m - 1, d));
    if (check.getUTCFullYear() !== y || check.getUTCMonth() + 1 !== m || check.getUTCDate() !== d) {
      return { ok: false, error: "Parâmetro since inválido (data inexistente)" };
    }
    return { ok: true, value: new Date(ms).toISOString() };
  }

  function toModuleIntegrationStatus(
    rawStatus: "queued" | "published" | "failed" | "paused" | "none" | undefined,
  ): "publicado" | "falhou" | "pausado" | "sem_integracao" {
    if (rawStatus === "published") return "publicado";
    if (rawStatus === "failed") return "falhou";
    if (rawStatus === "paused" || rawStatus === "queued") return "pausado";
    return "sem_integracao";
  }

  async function executePublicationAttempt(publicationId: string): Promise<{
    ok: boolean;
    status: "published" | "failed";
    error: string | null;
  }> {
    const pub = db
      .prepare(`SELECT * FROM integration_publications WHERE id = ?`)
      .get(publicationId) as Record<string, unknown> | undefined;
    if (!pub) {
      return { ok: false, status: "failed", error: "Publicação não encontrada" };
    }
    const integration = db
      .prepare(`SELECT * FROM integrations WHERE id = ? AND company_id = ?`)
      .get(String(pub.integration_id), String(pub.company_id)) as
      | Record<string, unknown>
      | undefined;
    if (!integration) {
      const now = new Date().toISOString();
      db.prepare(
        `UPDATE integration_publications
         SET status = 'failed', attempts = attempts + 1, last_error = ?, updated_at = ?
         WHERE id = ?`,
      ).run("Integração não encontrada", now, publicationId);
      return { ok: false, status: "failed", error: "Integração não encontrada" };
    }

    let apiKey: string;
    try {
      const key = resolveEncryptionKey(env);
      apiKey = decryptSecret(String(integration.api_key_ciphertext), key);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erro ao decifrar credencial";
      const now = new Date().toISOString();
      db.prepare(
        `UPDATE integration_publications
         SET status = 'failed', attempts = attempts + 1, last_error = ?, updated_at = ?
         WHERE id = ?`,
      ).run(msg, now, publicationId);
      return { ok: false, status: "failed", error: msg };
    }

    let envelope: LeadGanhoEnvelope;
    try {
      envelope = JSON.parse(String(pub.payload_json)) as LeadGanhoEnvelope;
    } catch {
      const now = new Date().toISOString();
      db.prepare(
        `UPDATE integration_publications
         SET status = 'failed', attempts = attempts + 1, last_error = ?, updated_at = ?
         WHERE id = ?`,
      ).run("Envelope de publicação corrompido", now, publicationId);
      return { ok: false, status: "failed", error: "Envelope de publicação corrompido" };
    }

    const res = await publishEnvelopeToNuncia({
      baseUrl: String(integration.base_url),
      apiKey,
      envelope,
      fetchImpl: integrationFetch,
    });
    const now = new Date().toISOString();
    if (res.ok) {
      db.prepare(
        `UPDATE integration_publications
         SET status = 'published', attempts = attempts + 1, last_error = NULL,
             remote_ref = ?, published_at = ?, updated_at = ?
         WHERE id = ?`,
      ).run(res.remoteRef, now, now, publicationId);
      return { ok: true, status: "published", error: null };
    }
    db.prepare(
      `UPDATE integration_publications
       SET status = 'failed', attempts = attempts + 1, last_error = ?, updated_at = ?
       WHERE id = ?`,
    ).run(res.error, now, publicationId);
    return { ok: false, status: "failed", error: res.error };
  }

  function loadDealIntegrationSummaries(companyId: string) {
    const pubRows = db
      .prepare(
        `SELECT deal_id, status, last_error
         FROM integration_publications
         WHERE company_id = ?
         ORDER BY updated_at DESC`,
      )
      .all(companyId) as Array<{
      deal_id: string;
      status: "queued" | "published" | "failed" | "paused";
      last_error: string | null;
    }>;

    const cbRows = db
      .prepare(
        `SELECT deal_id, event_type
         FROM integration_callbacks
         WHERE company_id = ? AND deal_id IS NOT NULL
         ORDER BY received_at DESC`,
      )
      .all(companyId) as Array<{ deal_id: string; event_type: string }>;

    const map = new Map<
      string,
      {
        status: "queued" | "published" | "failed" | "paused" | "none";
        count: number;
        publishedCount: number;
        failedCount: number;
        pausedCount: number;
        callbackCount: number;
        lastEventType: string | null;
        lastError: string | null;
      }
    >();

    for (const p of pubRows) {
      const cur = map.get(p.deal_id) || {
        status: "none" as const,
        count: 0,
        publishedCount: 0,
        failedCount: 0,
        pausedCount: 0,
        callbackCount: 0,
        lastEventType: null,
        lastError: null,
      };
      cur.count += 1;
      if (p.status === "published") cur.publishedCount += 1;
      if (p.status === "failed") {
        cur.failedCount += 1;
        if (!cur.lastError && p.last_error) cur.lastError = p.last_error;
      }
      if (p.status === "paused") cur.pausedCount += 1;
      map.set(p.deal_id, cur);
    }

    for (const cb of cbRows) {
      const cur = map.get(cb.deal_id) || {
        status: "none" as const,
        count: 0,
        publishedCount: 0,
        failedCount: 0,
        pausedCount: 0,
        callbackCount: 0,
        lastEventType: null,
        lastError: null,
      };
      cur.callbackCount += 1;
      if (!cur.lastEventType) cur.lastEventType = cb.event_type;
      map.set(cb.deal_id, cur);
    }

    for (const [, summary] of map) {
      if (summary.failedCount > 0) summary.status = "failed";
      else if (summary.publishedCount > 0) summary.status = "published";
      else if (summary.pausedCount > 0) summary.status = "paused";
      else if (summary.count > 0) summary.status = "queued";
      else summary.status = "none";
    }

    return map;
  }

  // ---- Ecosystem Discovery (public, no auth) ----
  app.get("/.well-known/ecossistema.json", (c) => {
    return c.json(buildWellKnownPayload());
  });

  // ---- Ecosystem Status Callback (public, verified by Standard Webhooks HMAC) ----
  app.post("/api/integrations/callback/:integrationId", async (c) => {
    const integrationId = c.req.param("integrationId");
    const rawBody = await c.req.text();
    const webhookId = c.req.header("webhook-id");
    const webhookTimestamp = c.req.header("webhook-timestamp");
    const webhookSignature = c.req.header("webhook-signature");

    if (!webhookId || !webhookTimestamp || !webhookSignature) {
      return c.json({ error: "Cabeçalhos de assinatura Standard Webhooks obrigatórios" }, 401);
    }

    const integration = db.prepare(`SELECT * FROM integrations WHERE id = ?`).get(integrationId) as
      | Record<string, unknown>
      | undefined;
    if (!integration) {
      return c.json({ error: "Integração não encontrada" }, 404);
    }

    let callbackSecret: string;
    try {
      const key = resolveEncryptionKey(env);
      callbackSecret = decryptSecret(String(integration.callback_secret_ciphertext), key);
    } catch {
      return c.json({ error: "Cofre de integrações indisponível" }, 500);
    }

    const verify = verifyStandardWebhookSignature({
      rawBody,
      webhookId,
      webhookTimestamp,
      webhookSignature,
      secret: callbackSecret,
    });
    if (!verify.ok) {
      return c.json({ error: verify.reason }, 401);
    }

    const companyId = String(integration.company_id);

    // Idempotency check by (integration_id, webhook_id)
    const existingCb = db
      .prepare(
        `SELECT id, deal_id, conversation_id FROM integration_callbacks
         WHERE integration_id = ? AND webhook_id = ?`,
      )
      .get(integrationId, webhookId.trim()) as
      | { id: string; deal_id: string | null; conversation_id: string | null }
      | undefined;
    if (existingCb) {
      return c.json({
        ok: true,
        duplicate: true,
        callbackId: existingCb.id,
        dealId: existingCb.deal_id,
        conversationId: existingCb.conversation_id,
      });
    }

    let payload: Record<string, unknown>;
    try {
      const parsed = JSON.parse(rawBody);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return c.json({ error: "Corpo JSON deve ser um objeto" }, 400);
      }
      payload = parsed as Record<string, unknown>;
    } catch {
      return c.json({ error: "Payload JSON inválido" }, 400);
    }

    const eventType =
      typeof payload.type === "string" && payload.type.trim()
        ? payload.type.trim().slice(0, 80)
        : "callback.received";
    const dataObj =
      payload.data && typeof payload.data === "object" && !Array.isArray(payload.data)
        ? (payload.data as Record<string, unknown>)
        : {};

    const correlationId =
      (typeof payload.correlation_id === "string" && payload.correlation_id.trim()) ||
      (typeof dataObj.correlation_id === "string" && dataObj.correlation_id.trim()) ||
      null;
    const idempotencyKey =
      (typeof payload.idempotency_key === "string" && payload.idempotency_key.trim()) ||
      (typeof payload.idempotencyKey === "string" && payload.idempotencyKey.trim()) ||
      (typeof dataObj.idempotency_key === "string" && dataObj.idempotency_key.trim()) ||
      (typeof dataObj.idempotencyKey === "string" && dataObj.idempotencyKey.trim()) ||
      null;
    const nestedDeal =
      dataObj.deal && typeof dataObj.deal === "object" && !Array.isArray(dataObj.deal)
        ? (dataObj.deal as Record<string, unknown>)
        : null;
    const rawDealId =
      (typeof dataObj.deal_id === "string" && dataObj.deal_id.trim()) ||
      (typeof dataObj.dealId === "string" && dataObj.dealId.trim()) ||
      (nestedDeal && typeof nestedDeal.id === "string" && nestedDeal.id.trim()) ||
      (typeof payload.deal_id === "string" && payload.deal_id.trim()) ||
      null;

    let publicationId: string | null = null;
    let dealId: string | null = null;
    let contactId: string | null = null;
    let conversationId: string | null = null;

    if (correlationId) {
      const pub = db
        .prepare(
          `SELECT id, deal_id, contact_id, conversation_id
           FROM integration_publications
           WHERE company_id = ? AND correlation_id = ?
           ORDER BY created_at DESC LIMIT 1`,
        )
        .get(companyId, correlationId) as
        | { id: string; deal_id: string; contact_id: string; conversation_id: string | null }
        | undefined;
      if (pub) {
        publicationId = pub.id;
        dealId = pub.deal_id;
        contactId = pub.contact_id;
        conversationId = pub.conversation_id;
      }
    }

    if (!dealId && idempotencyKey) {
      const pub = db
        .prepare(
          `SELECT id, deal_id, contact_id, conversation_id
           FROM integration_publications
           WHERE company_id = ? AND idempotency_key = ?
           ORDER BY created_at DESC LIMIT 1`,
        )
        .get(companyId, idempotencyKey) as
        | { id: string; deal_id: string; contact_id: string; conversation_id: string | null }
        | undefined;
      if (pub) {
        publicationId = pub.id;
        dealId = pub.deal_id;
        contactId = pub.contact_id;
        conversationId = pub.conversation_id;
      }
    }

    if (!dealId && rawDealId) {
      const deal = db
        .prepare(
          `SELECT id, contact_id, conversation_id FROM deals
           WHERE id = ? AND company_id = ?`,
        )
        .get(rawDealId, companyId) as
        | { id: string; contact_id: string; conversation_id: string | null }
        | undefined;
      if (deal) {
        dealId = deal.id;
        contactId = deal.contact_id;
        conversationId = deal.conversation_id;
        const pub = db
          .prepare(
            `SELECT id FROM integration_publications
             WHERE company_id = ? AND integration_id = ? AND deal_id = ?
             ORDER BY created_at DESC LIMIT 1`,
          )
          .get(companyId, integrationId, deal.id) as { id: string } | undefined;
        publicationId = pub?.id || null;
      }
    }

    const callbackId = newId("icb");
    const now = new Date().toISOString();
    const safePayloadJson = JSON.stringify(payload).slice(0, 8192);

    db.prepare(
      `INSERT INTO integration_callbacks (
         id, company_id, integration_id, publication_id, deal_id, contact_id, conversation_id,
         webhook_id, event_type, payload_json, received_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      callbackId,
      companyId,
      integrationId,
      publicationId,
      dealId,
      contactId,
      conversationId,
      webhookId.trim(),
      eventType,
      safePayloadJson,
      now,
    );

    if (!dealId) {
      return c.json({ ok: true, linked: false, callbackId }, 202);
    }

    if (conversationId) {
      const summary = extractCallbackSummary(payload);
      const systemText = summary
        ? `Retorno da integração: ${eventType} — ${summary}`
        : `Retorno da integração: ${eventType}`;
      db.prepare(
        `INSERT INTO messages (
           id, company_id, conversation_id, direction, sender_type, body, delivery_status, metadata_json, created_at
         ) VALUES (?, ?, ?, 'system', 'system', ?, 'sent', ?, ?)`,
      ).run(
        newId("msg"),
        companyId,
        conversationId,
        systemText,
        JSON.stringify({ integrationCallbackId: callbackId, eventType, dealId }),
        now,
      );
    }

    return c.json({
      ok: true,
      duplicate: false,
      linked: true,
      callbackId,
      dealId,
      conversationId,
    });
  });

  app.get("/api/health", (c) => {
    return c.json({
      ok: true,
      service: "ostiva",
      aiConfigured: aiProvider.isConfigured(),
      metaConfigured: Boolean(env.META_ACCESS_TOKEN?.trim()),
    });
  });

  // ---- Static uploads ----
  app.get("/uploads/:companyId/:filename", (c) => {
    const companyId = c.req.param("companyId").replace(/[^a-zA-Z0-9_-]/g, "");
    const filename = c.req.param("filename").replace(/[^a-zA-Z0-9._-]/g, "");
    const filePath = path.join(uploadsDir, companyId, filename);
    if (!fs.existsSync(filePath)) return c.text("Not found", 404);
    const ext = path.extname(filename).toLowerCase();
    const mime =
      ext === ".png"
        ? "image/png"
        : ext === ".webp"
          ? "image/webp"
          : ext === ".svg"
            ? "image/svg+xml"
            : "image/jpeg";
    const data = fs.readFileSync(filePath);
    return new Response(data, {
      status: 200,
      headers: { "Content-Type": mime, "Cache-Control": "public, max-age=86400" },
    });
  });

  // ---- Auth ----
  app.post("/api/auth/register", async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as {
      companyName?: string;
      name?: string;
      email?: string;
      password?: string;
    };
    const companyName = (body.companyName || "").trim();
    const name = (body.name || "").trim();
    const email = (body.email || "").trim().toLowerCase();
    const password = body.password || "";

    if (!companyName || !name || !email.includes("@") || password.length < 6) {
      return c.json({ error: "Dados de cadastro inválidos (senha mínima de 6 caracteres)" }, 400);
    }

    const exists = db.prepare(`SELECT id FROM users WHERE lower(email) = ?`).get(email);
    if (exists) {
      return c.json({ error: "E-mail já cadastrado" }, 409);
    }

    const now = new Date().toISOString();
    const companyId = newId("cmp");
    const userId = newId("usr");
    const slug = uniqueCompanySlug(db, companyName);

    db.prepare(`INSERT INTO companies (id, name, slug, created_at) VALUES (?, ?, ?, ?)`).run(
      companyId,
      companyName,
      slug,
      now,
    );

    db.prepare(
      `INSERT INTO users (id, company_id, name, email, password_hash, role, active, created_at)
       VALUES (?, ?, ?, ?, ?, 'admin', 1, ?)`,
    ).run(userId, companyId, name, email, hashPassword(password), now);

    // Default pipeline stages
    const defaultStages = ["Novo contato", "Qualificação", "Proposta", "Negociação"];
    defaultStages.forEach((stageName, idx) => {
      db.prepare(
        `INSERT INTO pipeline_stages (id, company_id, name, position, archived, created_at)
         VALUES (?, ?, ?, ?, 0, ?)`,
      ).run(newId("stg"), companyId, stageName, idx, now);
    });

    const { raw, hash } = createSessionToken();
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
    db.prepare(
      `INSERT INTO sessions (token_hash, user_id, company_id, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?)`,
    ).run(hash, userId, companyId, expiresAt, now);

    setCookie(c, SESSION_COOKIE, raw, {
      httpOnly: true,
      sameSite: "Lax",
      secure: shouldUseSecureCookie(c, env),
      path: "/",
      maxAge: Math.floor(SESSION_TTL_MS / 1000),
    });

    return c.json(
      {
        company: { id: companyId, name: companyName, slug },
        user: { id: userId, companyId, name, email, role: "admin" },
      },
      201,
    );
  });

  app.post("/api/auth/login", async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as {
      email?: string;
      password?: string;
    };
    const email = (body.email || "").trim().toLowerCase();
    const password = body.password || "";
    const user = db
      .prepare(
        `SELECT id, company_id, name, email, password_hash, role, active, avatar_url
         FROM users WHERE lower(email) = ?`,
      )
      .get(email) as
      | {
          id: string;
          company_id: string;
          name: string;
          email: string;
          password_hash: string;
          role: UserRole;
          active: number;
          avatar_url: string | null;
        }
      | undefined;

    if (!user || !user.active || !verifyPassword(password, user.password_hash)) {
      return c.json({ error: "Credenciais inválidas" }, 401);
    }

    const now = new Date().toISOString();
    const { raw, hash } = createSessionToken();
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
    db.prepare(
      `INSERT INTO sessions (token_hash, user_id, company_id, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?)`,
    ).run(hash, user.id, user.company_id, expiresAt, now);

    setCookie(c, SESSION_COOKIE, raw, {
      httpOnly: true,
      sameSite: "Lax",
      secure: shouldUseSecureCookie(c, env),
      path: "/",
      maxAge: Math.floor(SESSION_TTL_MS / 1000),
    });

    return c.json({
      user: {
        id: user.id,
        companyId: user.company_id,
        name: user.name,
        email: user.email,
        role: user.role,
        avatarUrl: user.avatar_url,
      },
    });
  });

  app.post("/api/auth/logout", (c) => {
    const raw = getCookie(c, SESSION_COOKIE);
    if (raw) {
      db.prepare(`DELETE FROM sessions WHERE token_hash = ?`).run(hashToken(raw));
    }
    deleteCookie(c, SESSION_COOKIE, { path: "/" });
    return c.json({ ok: true });
  });

  // ---- Meta Webhooks (public, verified by token/HMAC) ----
  app.get("/webhooks/meta", (c) => {
    const mode = c.req.query("hub.mode");
    const token = c.req.query("hub.verify_token");
    const challenge = c.req.query("hub.challenge") || "";
    if (mode !== "subscribe" || !token) {
      return c.text("Forbidden", 403);
    }
    const envToken = env.META_VERIFY_TOKEN?.trim();
    if (envToken && token === envToken) {
      return c.text(challenge, 200);
    }
    const channelMatch = db
      .prepare(`SELECT id FROM channels WHERE active = 1 AND verify_token = ? LIMIT 1`)
      .get(token);
    if (channelMatch) {
      return c.text(challenge, 200);
    }
    return c.text("Forbidden", 403);
  });

  app.post("/webhooks/meta", async (c) => {
    const rawBody = await c.req.text();
    const signature = c.req.header("x-hub-signature-256");
    if (!verifyMetaSignature(rawBody, signature, env.META_APP_SECRET?.trim())) {
      return c.json({ error: "Assinatura X-Hub-Signature-256 inválida" }, 401);
    }

    let payload: unknown;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return c.json({ error: "Payload JSON inválido" }, 400);
    }

    const events = normalizeMetaWebhookPayload(payload);
    const results: Array<Record<string, unknown>> = [];

    for (const ev of events) {
      const channel = db
        .prepare(
          `SELECT id, company_id, type, default_department_id
           FROM channels
           WHERE type = ? AND external_id = ? AND active = 1
           LIMIT 1`,
        )
        .get(ev.channelType, ev.channelExternalId) as
        | {
            id: string;
            company_id: string;
            type: ChannelType;
            default_department_id: string | null;
          }
        | undefined;

      if (!channel) {
        results.push({
          skipped: true,
          reason: "channel_not_found",
          externalId: ev.channelExternalId,
        });
        continue;
      }

      const ingested = ingestInboundEvent(db, channel.company_id, channel, ev);
      if (!ingested.ok) {
        results.push({ ok: false, errorCode: ingested.errorCode });
        continue;
      }

      // Optional AI handoff / auto-reply
      if (!ingested.duplicate && ingested.conversationId) {
        await maybeRunAiForInbound(
          db,
          aiProvider,
          outboundProvider,
          channel.company_id,
          ingested.conversationId,
          ev.body,
        );
      }

      results.push({
        ok: true,
        duplicate: Boolean(ingested.duplicate),
        conversationId: ingested.conversationId,
        contactId: ingested.contactId,
        messageId: ingested.messageId,
        departmentId: ingested.departmentId,
        assignedUserId: ingested.assignedUserId,
      });
    }

    return c.json({ received: events.length, results });
  });

  // ---- Public Webchat ----
  app.get("/api/public/webchat/:slug", (c) => {
    const slug = c.req.param("slug");
    const company = db
      .prepare(`SELECT id, name, slug, avatar_url FROM companies WHERE slug = ?`)
      .get(slug) as
      | { id: string; name: string; slug: string; avatar_url: string | null }
      | undefined;
    if (!company) return c.json({ error: "Empresa não encontrada" }, 404);

    const channel = db
      .prepare(
        `SELECT id, name, active FROM channels
         WHERE company_id = ? AND type = 'webchat' AND active = 1
         ORDER BY created_at ASC LIMIT 1`,
      )
      .get(company.id) as { id: string; name: string; active: number } | undefined;

    return c.json({
      company: { name: company.name, slug: company.slug, avatarUrl: company.avatar_url },
      webchatEnabled: Boolean(channel),
      channelName: channel?.name || null,
    });
  });

  app.post("/api/public/webchat/:slug/messages", async (c) => {
    const slug = c.req.param("slug");
    const company = db.prepare(`SELECT id, name FROM companies WHERE slug = ?`).get(slug) as
      | { id: string; name: string }
      | undefined;
    if (!company) return c.json({ error: "Empresa não encontrada" }, 404);

    const channel = db
      .prepare(
        `SELECT id, type, default_department_id FROM channels
         WHERE company_id = ? AND type = 'webchat' AND active = 1
         ORDER BY created_at ASC LIMIT 1`,
      )
      .get(company.id) as
      | { id: string; type: ChannelType; default_department_id: string | null }
      | undefined;
    if (!channel) return c.json({ error: "Chat web não configurado para esta empresa" }, 404);

    const body = (await c.req.json().catch(() => ({}))) as {
      visitorId?: string;
      name?: string;
      email?: string;
      phone?: string;
      body?: string;
    };
    const visitorId = (body.visitorId || "").trim();
    const messageBody = (body.body || "").trim();
    if (!visitorId || !messageBody) {
      return c.json({ error: "visitorId e mensagem são obrigatórios" }, 400);
    }

    const ingested = ingestInboundEvent(db, company.id, channel, {
      channelType: "webchat",
      channelExternalId: slug,
      senderExternalId: visitorId,
      senderName: (body.name || "").trim() || `Visitante ${visitorId.slice(-6)}`,
      senderEmail: body.email || null,
      senderPhone: body.phone || null,
      senderHandle: visitorId,
      messageExternalId: null,
      body: messageBody,
    });

    if (!ingested.ok) {
      return c.json(
        { error: "Limite mensal de conversas do plano atingido", code: ingested.errorCode },
        403,
      );
    }

    if (ingested.conversationId) {
      await maybeRunAiForInbound(
        db,
        aiProvider,
        outboundProvider,
        company.id,
        ingested.conversationId,
        messageBody,
      );
    }

    return c.json(
      {
        conversationId: ingested.conversationId,
        contactId: ingested.contactId,
        messageId: ingested.messageId,
      },
      201,
    );
  });

  app.get("/api/public/webchat/:slug/messages", (c) => {
    const slug = c.req.param("slug");
    const visitorId = (c.req.query("visitorId") || "").trim();
    if (!visitorId) return c.json({ messages: [] });

    const company = db.prepare(`SELECT id FROM companies WHERE slug = ?`).get(slug) as
      | { id: string }
      | undefined;
    if (!company) return c.json({ error: "Empresa não encontrada" }, 404);

    const identity = db
      .prepare(
        `SELECT contact_id FROM contact_identities
         WHERE company_id = ? AND channel_type = 'webchat' AND external_id = ?`,
      )
      .get(company.id, visitorId) as { contact_id: string } | undefined;
    if (!identity) return c.json({ conversationId: null, messages: [] });

    const conv = db
      .prepare(
        `SELECT id, status FROM conversations
         WHERE company_id = ? AND contact_id = ? AND channel_type = 'webchat'
         ORDER BY last_message_at DESC LIMIT 1`,
      )
      .get(company.id, identity.contact_id) as { id: string; status: string } | undefined;
    if (!conv) return c.json({ conversationId: null, messages: [] });

    const messages = db
      .prepare(
        `SELECT m.id, m.direction, m.sender_type, m.body, m.created_at, u.name AS sender_name
         FROM messages m
         LEFT JOIN users u ON u.id = m.sender_user_id
         WHERE m.conversation_id = ? AND m.direction IN ('inbound','outbound')
         ORDER BY m.created_at ASC`,
      )
      .all(conv.id) as Array<{
      id: string;
      direction: string;
      sender_type: string;
      body: string;
      created_at: string;
      sender_name: string | null;
    }>;

    return c.json({
      conversationId: conv.id,
      status: conv.status,
      messages: messages.map((m) => ({
        id: m.id,
        direction: m.direction,
        senderType: m.sender_type,
        senderName: m.sender_name,
        body: m.body,
        createdAt: m.created_at,
      })),
    });
  });

  // ---- Module API (scoped bearer key for external unified shell; no session cookie) ----
  app.use("/api/modulo/*", async (c, next) => {
    const authHeader = (c.req.header("authorization") || "").trim();
    if (!authHeader.toLowerCase().startsWith("bearer ")) {
      return c.json({ error: "Chave de módulo obrigatória (Authorization: Bearer)" }, 401);
    }
    const rawKey = authHeader.slice(7).trim();
    if (!rawKey || !rawKey.startsWith(MODULE_KEY_PREFIX)) {
      return c.json({ error: "Chave de módulo inválida" }, 401);
    }
    const keyHash = hashModuleApiKey(rawKey);
    const row = db
      .prepare(
        `SELECT id, company_id, environment, scope, revoked_at
         FROM module_api_keys
         WHERE key_hash = ?`,
      )
      .get(keyHash) as
      | {
          id: string;
          company_id: string;
          environment: "sandbox" | "production";
          scope: "module:read";
          revoked_at: string | null;
        }
      | undefined;

    if (!row || row.revoked_at) {
      return c.json({ error: "Chave de módulo inválida ou revogada" }, 401);
    }

    const now = new Date().toISOString();
    db.prepare(`UPDATE module_api_keys SET last_used_at = ? WHERE id = ?`).run(now, row.id);
    c.set("moduleAuth", {
      keyId: row.id,
      companyId: row.company_id,
      environment: row.environment,
      scope: row.scope,
    });
    await next();
  });

  app.get("/api/modulo/negocios-ganhos", (c) => {
    const mAuth = c.get("moduleAuth");
    const limitRes = parseModuleLimit(c.req.query("limit"), 50, 100);
    if (!limitRes.ok) return c.json({ error: limitRes.error }, 400);
    const sinceRes = parseModuleSince(c.req.query("since"));
    if (!sinceRes.ok) return c.json({ error: sinceRes.error }, 400);

    const rows = sinceRes.value
      ? (db
          .prepare(
            `SELECT d.id, d.title, d.value_cents, d.closed_at, d.updated_at, d.conversation_id,
                    ct.id AS contact_id, ct.name AS contact_name, ct.phone AS contact_phone, ct.email AS contact_email
             FROM deals d
             JOIN contacts ct ON ct.id = d.contact_id
             WHERE d.company_id = ? AND d.status = 'won' AND COALESCE(d.closed_at, d.updated_at) >= ?
             ORDER BY COALESCE(d.closed_at, d.updated_at) DESC
             LIMIT ?`,
          )
          .all(mAuth.companyId, sinceRes.value, limitRes.value) as Array<Record<string, unknown>>)
      : (db
          .prepare(
            `SELECT d.id, d.title, d.value_cents, d.closed_at, d.updated_at, d.conversation_id,
                    ct.id AS contact_id, ct.name AS contact_name, ct.phone AS contact_phone, ct.email AS contact_email
             FROM deals d
             JOIN contacts ct ON ct.id = d.contact_id
             WHERE d.company_id = ? AND d.status = 'won'
             ORDER BY COALESCE(d.closed_at, d.updated_at) DESC
             LIMIT ?`,
          )
          .all(mAuth.companyId, limitRes.value) as Array<Record<string, unknown>>);

    const summaries = loadDealIntegrationSummaries(mAuth.companyId);
    const cbRows = db
      .prepare(
        `SELECT deal_id, event_type, received_at
         FROM integration_callbacks
         WHERE company_id = ? AND deal_id IS NOT NULL
         ORDER BY received_at DESC`,
      )
      .all(mAuth.companyId) as Array<{ deal_id: string; event_type: string; received_at: string }>;
    const lastCallbackByDeal = new Map<string, { tipo: string; recebido_em: string }>();
    for (const cb of cbRows) {
      if (!lastCallbackByDeal.has(cb.deal_id)) {
        lastCallbackByDeal.set(cb.deal_id, { tipo: cb.event_type, recebido_em: cb.received_at });
      }
    }

    const items = rows.map((r) => {
      const dealId = String(r.id);
      const summary = summaries.get(dealId);
      return {
        id: dealId,
        titulo: String(r.title),
        valor_cents: Number(r.value_cents),
        moeda: "BRL" as const,
        closed_at: r.closed_at ? String(r.closed_at) : String(r.updated_at),
        contato: {
          id: String(r.contact_id),
          nome: String(r.contact_name),
          telefone: r.contact_phone ? String(r.contact_phone) : null,
          email: r.contact_email ? String(r.contact_email) : null,
        },
        conversation_id: r.conversation_id ? String(r.conversation_id) : null,
        integracao_status: toModuleIntegrationStatus(summary?.status),
        ultimo_retorno: lastCallbackByDeal.get(dealId) || null,
      };
    });

    return c.json({ items, limit: limitRes.value, count: items.length });
  });

  app.get("/api/modulo/negocios/:id", (c) => {
    const mAuth = c.get("moduleAuth");
    const dealId = c.req.param("id");
    const row = db
      .prepare(
        `SELECT d.*, s.name AS stage_name,
                ct.name AS contact_name, ct.phone AS contact_phone, ct.email AS contact_email
         FROM deals d
         JOIN pipeline_stages s ON s.id = d.stage_id
         JOIN contacts ct ON ct.id = d.contact_id
         WHERE d.id = ? AND d.company_id = ?`,
      )
      .get(dealId, mAuth.companyId) as Record<string, unknown> | undefined;
    if (!row) return c.json({ error: "Negócio não encontrado" }, 404);

    let conversa: { id: string; canal: string; status: string } | null = null;
    if (row.conversation_id) {
      const conv = db
        .prepare(
          `SELECT id, channel_type, status
           FROM conversations
           WHERE id = ? AND company_id = ?`,
        )
        .get(String(row.conversation_id), mAuth.companyId) as
        | { id: string; channel_type: string; status: string }
        | undefined;
      if (conv) {
        conversa = { id: conv.id, canal: conv.channel_type, status: conv.status };
      }
    }

    const pubs = db
      .prepare(
        `SELECT id, event_type, event_id, environment, status, attempts, last_error, remote_ref,
                created_at, updated_at, published_at
         FROM integration_publications
         WHERE company_id = ? AND deal_id = ?
         ORDER BY created_at DESC`,
      )
      .all(mAuth.companyId, dealId) as Array<Record<string, unknown>>;

    const cbs = db
      .prepare(
        `SELECT id, event_type, webhook_id, payload_json, received_at
         FROM integration_callbacks
         WHERE company_id = ? AND deal_id = ?
         ORDER BY received_at DESC`,
      )
      .all(mAuth.companyId, dealId) as Array<Record<string, unknown>>;

    const summary = loadDealIntegrationSummaries(mAuth.companyId).get(dealId);

    return c.json({
      negocio: {
        id: String(row.id),
        titulo: String(row.title),
        valor_cents: Number(row.value_cents),
        moeda: "BRL" as const,
        etapa: { id: String(row.stage_id), nome: String(row.stage_name) },
        probabilidade: Number(row.probability),
        status: String(row.status),
        motivo_perda: row.loss_reason ? String(row.loss_reason) : null,
        closed_at: row.closed_at ? String(row.closed_at) : null,
        created_at: String(row.created_at),
        updated_at: String(row.updated_at),
      },
      contato: {
        id: String(row.contact_id),
        nome: String(row.contact_name),
        telefone: row.contact_phone ? String(row.contact_phone) : null,
        email: row.contact_email ? String(row.contact_email) : null,
      },
      conversa,
      integracao: {
        status: toModuleIntegrationStatus(summary?.status),
        publicacoes: pubs.map((p) => ({
          id: String(p.id),
          event_type: String(p.event_type),
          event_id: String(p.event_id),
          environment: String(p.environment),
          status: String(p.status),
          attempts: Number(p.attempts || 0),
          last_error: p.last_error ? String(p.last_error) : null,
          remote_ref: p.remote_ref ? String(p.remote_ref) : null,
          created_at: String(p.created_at),
          updated_at: String(p.updated_at),
          published_at: p.published_at ? String(p.published_at) : null,
        })),
        retornos: cbs.map((cb) => {
          let resumo: string | null = null;
          if (typeof cb.payload_json === "string") {
            try {
              resumo = extractCallbackSummary(
                JSON.parse(cb.payload_json) as Record<string, unknown>,
              );
            } catch {
              resumo = null;
            }
          }
          return {
            id: String(cb.id),
            event_type: String(cb.event_type),
            webhook_id: String(cb.webhook_id),
            resumo,
            received_at: String(cb.received_at),
          };
        }),
      },
    });
  });

  app.get("/api/modulo/leads", (c) => {
    const mAuth = c.get("moduleAuth");
    const limitRes = parseModuleLimit(c.req.query("limit"), 50, 100);
    if (!limitRes.ok) return c.json({ error: limitRes.error }, 400);

    const contacts = db
      .prepare(
        `SELECT id, name, phone, email, updated_at
         FROM contacts
         WHERE company_id = ?
         ORDER BY updated_at DESC
         LIMIT ?`,
      )
      .all(mAuth.companyId, limitRes.value) as Array<Record<string, unknown>>;

    const deals = db
      .prepare(
        `SELECT d.id, d.contact_id, d.title, d.status, d.value_cents, d.updated_at, d.closed_at,
                s.name AS stage_name
         FROM deals d
         JOIN pipeline_stages s ON s.id = d.stage_id
         WHERE d.company_id = ?
         ORDER BY d.updated_at DESC`,
      )
      .all(mAuth.companyId) as Array<Record<string, unknown>>;

    const latestDealByContact = new Map<string, Record<string, unknown>>();
    for (const d of deals) {
      const cid = String(d.contact_id);
      if (!latestDealByContact.has(cid)) {
        latestDealByContact.set(cid, d);
      }
    }

    const items = contacts.map((ct) => {
      const cid = String(ct.id);
      const latest = latestDealByContact.get(cid);
      return {
        id: cid,
        nome: String(ct.name),
        telefone: ct.phone ? String(ct.phone) : null,
        email: ct.email ? String(ct.email) : null,
        updated_at: String(ct.updated_at),
        negocio_recente: latest
          ? {
              id: String(latest.id),
              titulo: String(latest.title),
              status: String(latest.status),
              valor_cents: Number(latest.value_cents),
              moeda: "BRL" as const,
              etapa: String(latest.stage_name),
              updated_at: String(latest.updated_at),
              closed_at: latest.closed_at ? String(latest.closed_at) : null,
            }
          : null,
      };
    });

    return c.json({ items, limit: limitRes.value, count: items.length });
  });

  app.get("/api/modulo/integracoes/status", (c) => {
    const mAuth = c.get("moduleAuth");

    const integRows = db
      .prepare(
        `SELECT id, provider, environment, status, last_test_at, last_test_status, last_test_error, updated_at
         FROM integrations
         WHERE company_id = ?
         ORDER BY environment ASC, created_at ASC`,
      )
      .all(mAuth.companyId) as Array<Record<string, unknown>>;

    const countRows = db
      .prepare(
        `SELECT status, COUNT(*) AS cnt
         FROM integration_publications
         WHERE company_id = ?
         GROUP BY status`,
      )
      .all(mAuth.companyId) as Array<{ status: string; cnt: number }>;

    const counts = { queued: 0, published: 0, failed: 0, paused: 0, total: 0 };
    for (const cr of countRows) {
      const n = Number(cr.cnt || 0);
      if (cr.status === "queued") counts.queued = n;
      else if (cr.status === "published") counts.published = n;
      else if (cr.status === "failed") counts.failed = n;
      else if (cr.status === "paused") counts.paused = n;
      counts.total += n;
    }

    const failedRows = db
      .prepare(
        `SELECT p.id, p.deal_id, d.title AS deal_title, p.event_type, p.environment,
                p.attempts, p.last_error, p.updated_at
         FROM integration_publications p
         LEFT JOIN deals d ON d.id = p.deal_id
         WHERE p.company_id = ? AND p.status = 'failed'
         ORDER BY p.updated_at DESC
         LIMIT 10`,
      )
      .all(mAuth.companyId) as Array<Record<string, unknown>>;

    const cbRows = db
      .prepare(
        `SELECT cb.id, cb.deal_id, d.title AS deal_title, cb.event_type, cb.payload_json, cb.received_at
         FROM integration_callbacks cb
         LEFT JOIN deals d ON d.id = cb.deal_id
         WHERE cb.company_id = ?
         ORDER BY cb.received_at DESC
         LIMIT 10`,
      )
      .all(mAuth.companyId) as Array<Record<string, unknown>>;

    return c.json({
      integracoes: integRows.map((i) => ({
        id: String(i.id),
        provedor: String(i.provider),
        ambiente: String(i.environment),
        status: String(i.status),
        ultimo_teste: {
          em: i.last_test_at ? String(i.last_test_at) : null,
          status: i.last_test_status ? String(i.last_test_status) : null,
          erro: i.last_test_error ? String(i.last_test_error) : null,
        },
        updated_at: String(i.updated_at),
      })),
      publicacoes: counts,
      falhas_recentes: failedRows.map((f) => ({
        id: String(f.id),
        deal_id: String(f.deal_id),
        deal_titulo: f.deal_title ? String(f.deal_title) : null,
        event_type: String(f.event_type),
        ambiente: String(f.environment),
        tentativas: Number(f.attempts || 0),
        erro: f.last_error ? String(f.last_error) : null,
        updated_at: String(f.updated_at),
      })),
      ultimos_retornos: cbRows.map((cb) => {
        let resumo: string | null = null;
        if (typeof cb.payload_json === "string") {
          try {
            resumo = extractCallbackSummary(JSON.parse(cb.payload_json) as Record<string, unknown>);
          } catch {
            resumo = null;
          }
        }
        return {
          id: String(cb.id),
          deal_id: cb.deal_id ? String(cb.deal_id) : null,
          deal_titulo: cb.deal_title ? String(cb.deal_title) : null,
          event_type: String(cb.event_type),
          resumo,
          received_at: String(cb.received_at),
        };
      }),
    });
  });

  // ---- Auth Middleware for all remaining /api/* routes ----
  app.use("/api/*", async (c, next) => {
    const raw = getCookie(c, SESSION_COOKIE);
    if (!raw) return c.json({ error: "Sessão obrigatória" }, 401);
    const tokenHash = hashToken(raw);
    const row = db
      .prepare(
        `SELECT s.user_id, s.company_id, s.expires_at, u.role, u.active, u.name, u.email
         FROM sessions s
         JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = ?`,
      )
      .get(tokenHash) as
      | {
          user_id: string;
          company_id: string;
          expires_at: string;
          role: UserRole;
          active: number;
          name: string;
          email: string;
        }
      | undefined;

    if (!row || !row.active || Date.parse(row.expires_at) < Date.now()) {
      return c.json({ error: "Sessão inválida ou expirada" }, 401);
    }

    c.set("auth", {
      userId: row.user_id,
      companyId: row.company_id,
      role: row.role,
      userName: row.name,
      userEmail: row.email,
    });
    await next();
  });

  function requireRole(c: Context<AppEnv>, allowed: UserRole[]): Response | null {
    const auth = c.get("auth");
    if (!allowed.includes(auth.role)) {
      return c.json({ error: "Permissão insuficiente para esta ação" }, 403);
    }
    return null;
  }

  // ---- Current session & company ----
  app.get("/api/auth/me", (c) => {
    const auth = c.get("auth");
    const user = db
      .prepare(
        `SELECT id, company_id, name, email, role, active, avatar_url, created_at
         FROM users WHERE id = ? AND company_id = ?`,
      )
      .get(auth.userId, auth.companyId) as Record<string, unknown>;
    const company = db
      .prepare(
        `SELECT id, name, slug, avatar_url, plan_name, max_users, max_channels,
                max_conversations_month, ai_enabled, ai_handoff_keywords, created_at
         FROM companies WHERE id = ?`,
      )
      .get(auth.companyId) as Record<string, unknown>;

    return c.json({
      user: mapUserRow(user),
      company: mapCompanyRow(company),
      aiConfigured: aiProvider.isConfigured(),
      metaConfigured: Boolean(env.META_ACCESS_TOKEN?.trim()),
    });
  });

  app.get("/api/company", (c) => {
    const auth = c.get("auth");
    const company = db
      .prepare(
        `SELECT id, name, slug, avatar_url, plan_name, max_users, max_channels,
                max_conversations_month, ai_enabled, ai_handoff_keywords, created_at
         FROM companies WHERE id = ?`,
      )
      .get(auth.companyId) as Record<string, unknown>;
    return c.json({
      company: mapCompanyRow(company),
      aiConfigured: aiProvider.isConfigured(),
      metaConfigured: Boolean(env.META_ACCESS_TOKEN?.trim()),
    });
  });

  app.patch("/api/company", async (c) => {
    const denied = requireRole(c, ["admin"]);
    if (denied) return denied;
    const auth = c.get("auth");
    const body = (await c.req.json().catch(() => ({}))) as {
      name?: string;
      avatarUrl?: string | null;
      aiEnabled?: boolean;
      aiHandoffKeywords?: string[];
      planName?: string;
      maxUsers?: number;
      maxChannels?: number;
      maxConversationsMonth?: number;
    };

    const current = db
      .prepare(`SELECT * FROM companies WHERE id = ?`)
      .get(auth.companyId) as Record<string, unknown>;

    const nextName = body.name?.trim() || String(current.name);
    const nextAvatar =
      body.avatarUrl !== undefined ? body.avatarUrl : (current.avatar_url as string | null);
    const nextAiEnabled =
      body.aiEnabled !== undefined ? (body.aiEnabled ? 1 : 0) : Number(current.ai_enabled);
    const nextKeywords =
      body.aiHandoffKeywords !== undefined
        ? JSON.stringify(body.aiHandoffKeywords.map((k) => k.trim()).filter(Boolean))
        : String(current.ai_handoff_keywords);
    const nextPlanName = body.planName?.trim() || String(current.plan_name);
    const nextMaxUsers =
      typeof body.maxUsers === "number" && body.maxUsers >= 1
        ? Math.floor(body.maxUsers)
        : Number(current.max_users);
    const nextMaxChannels =
      typeof body.maxChannels === "number" && body.maxChannels >= 1
        ? Math.floor(body.maxChannels)
        : Number(current.max_channels);
    const nextMaxConvs =
      typeof body.maxConversationsMonth === "number" && body.maxConversationsMonth >= 1
        ? Math.floor(body.maxConversationsMonth)
        : Number(current.max_conversations_month);

    db.prepare(
      `UPDATE companies
       SET name = ?, avatar_url = ?, ai_enabled = ?, ai_handoff_keywords = ?,
           plan_name = ?, max_users = ?, max_channels = ?, max_conversations_month = ?
       WHERE id = ?`,
    ).run(
      nextName,
      nextAvatar,
      nextAiEnabled,
      nextKeywords,
      nextPlanName,
      nextMaxUsers,
      nextMaxChannels,
      nextMaxConvs,
      auth.companyId,
    );

    const updated = db
      .prepare(`SELECT * FROM companies WHERE id = ?`)
      .get(auth.companyId) as Record<string, unknown>;
    return c.json({ company: mapCompanyRow(updated) });
  });

  app.get("/api/onboarding", (c) => {
    const auth = c.get("auth");
    const chCount = (
      db
        .prepare(`SELECT COUNT(*) AS cnt FROM channels WHERE company_id = ? AND active = 1`)
        .get(auth.companyId) as { cnt: number }
    ).cnt;
    const deptWithMembers = (
      db
        .prepare(
          `SELECT COUNT(DISTINCT d.id) AS cnt
           FROM departments d
           JOIN department_members dm ON dm.department_id = d.id
           WHERE d.company_id = ? AND d.archived = 0`,
        )
        .get(auth.companyId) as { cnt: number }
    ).cnt;
    const convCount = (
      db
        .prepare(`SELECT COUNT(*) AS cnt FROM conversations WHERE company_id = ?`)
        .get(auth.companyId) as { cnt: number }
    ).cnt;

    const hasChannel = chCount > 0;
    const hasDepartmentWithMembers = deptWithMembers > 0;
    const hasConversation = convCount > 0;
    return c.json({
      hasChannel,
      hasDepartmentWithMembers,
      hasConversation,
      completed: hasChannel && hasDepartmentWithMembers && hasConversation,
    });
  });

  app.get("/api/plan", (c) => {
    const auth = c.get("auth");
    const comp = db
      .prepare(
        `SELECT plan_name, max_users, max_channels, max_conversations_month
         FROM companies WHERE id = ?`,
      )
      .get(auth.companyId) as {
      plan_name: string;
      max_users: number;
      max_channels: number;
      max_conversations_month: number;
    };
    const usersCount = (
      db
        .prepare(`SELECT COUNT(*) AS cnt FROM users WHERE company_id = ? AND active = 1`)
        .get(auth.companyId) as { cnt: number }
    ).cnt;
    const channelsCount = (
      db
        .prepare(`SELECT COUNT(*) AS cnt FROM channels WHERE company_id = ? AND active = 1`)
        .get(auth.companyId) as { cnt: number }
    ).cnt;
    const monthPrefix = new Date().toISOString().slice(0, 7);
    const convsCount = (
      db
        .prepare(
          `SELECT COUNT(*) AS cnt FROM conversations
           WHERE company_id = ? AND substr(created_at, 1, 7) = ?`,
        )
        .get(auth.companyId, monthPrefix) as { cnt: number }
    ).cnt;

    return c.json({
      planName: comp.plan_name,
      limits: {
        users: comp.max_users,
        channels: comp.max_channels,
        conversationsMonth: comp.max_conversations_month,
      },
      usage: {
        users: usersCount,
        channels: channelsCount,
        conversationsMonth: convsCount,
      },
    });
  });

  // ---- Uploads (avatar for company, user, contact) ----
  app.post("/api/uploads", async (c) => {
    const auth = c.get("auth");
    const contentType = c.req.header("content-type") || "";
    let buffer: Buffer;
    let ext = ".png";

    if (contentType.includes("multipart/form-data")) {
      const form = await c.req.formData();
      const file = form.get("file");
      if (!(file instanceof File)) return c.json({ error: "Arquivo obrigatório" }, 400);
      if (!file.type.startsWith("image/")) {
        return c.json({ error: "Apenas imagens são permitidas" }, 400);
      }
      if (file.size > 2 * 1024 * 1024) {
        return c.json({ error: "Imagem excede o limite de 2 MB" }, 400);
      }
      ext = file.type === "image/jpeg" ? ".jpg" : file.type === "image/webp" ? ".webp" : ".png";
      buffer = Buffer.from(await file.arrayBuffer());
    } else {
      const body = (await c.req.json().catch(() => ({}))) as { dataUrl?: string };
      const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(
        body.dataUrl || "",
      );
      if (!match) return c.json({ error: "Imagem base64 inválida" }, 400);
      ext = match[1] === "image/jpeg" ? ".jpg" : match[1] === "image/webp" ? ".webp" : ".png";
      buffer = Buffer.from(match[2], "base64");
      if (buffer.length > 2 * 1024 * 1024) {
        return c.json({ error: "Imagem excede o limite de 2 MB" }, 400);
      }
    }

    const companyDir = path.join(uploadsDir, auth.companyId);
    fs.mkdirSync(companyDir, { recursive: true });
    const filename = `${newId("img")}${ext}`;
    fs.writeFileSync(path.join(companyDir, filename), buffer);
    return c.json({ url: `/uploads/${auth.companyId}/${filename}` }, 201);
  });

  // ---- Users / Team ----
  app.get("/api/users", (c) => {
    const auth = c.get("auth");
    const rows = db
      .prepare(
        `SELECT id, company_id, name, email, role, active, avatar_url, created_at
         FROM users WHERE company_id = ? ORDER BY created_at ASC`,
      )
      .all(auth.companyId) as Array<Record<string, unknown>>;
    return c.json({ users: rows.map(mapUserRow) });
  });

  app.post("/api/users", async (c) => {
    const denied = requireRole(c, ["admin"]);
    if (denied) return denied;
    const auth = c.get("auth");

    const comp = db.prepare(`SELECT max_users FROM companies WHERE id = ?`).get(auth.companyId) as {
      max_users: number;
    };
    const activeCount = (
      db
        .prepare(`SELECT COUNT(*) AS cnt FROM users WHERE company_id = ? AND active = 1`)
        .get(auth.companyId) as { cnt: number }
    ).cnt;
    if (activeCount >= comp.max_users) {
      return c.json(
        {
          error: `Limite do plano atingido: máximo de ${comp.max_users} usuários ativos`,
          code: "PLAN_LIMIT_USERS",
        },
        403,
      );
    }

    const body = (await c.req.json().catch(() => ({}))) as {
      name?: string;
      email?: string;
      password?: string;
      role?: UserRole;
      avatarUrl?: string | null;
    };
    const name = (body.name || "").trim();
    const email = (body.email || "").trim().toLowerCase();
    const password = body.password || "";
    const role: UserRole =
      body.role === "admin" || body.role === "supervisor" ? body.role : "agent";

    if (!name || !email.includes("@") || password.length < 6) {
      return c.json({ error: "Nome, e-mail válido e senha (min. 6) são obrigatórios" }, 400);
    }
    const existing = db.prepare(`SELECT id FROM users WHERE lower(email) = ?`).get(email);
    if (existing) return c.json({ error: "E-mail já cadastrado" }, 409);

    const id = newId("usr");
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO users (id, company_id, name, email, password_hash, role, active, avatar_url, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`,
    ).run(
      id,
      auth.companyId,
      name,
      email,
      hashPassword(password),
      role,
      body.avatarUrl || null,
      now,
    );

    const row = db
      .prepare(
        `SELECT id, company_id, name, email, role, active, avatar_url, created_at
         FROM users WHERE id = ?`,
      )
      .get(id) as Record<string, unknown>;
    return c.json({ user: mapUserRow(row) }, 201);
  });

  app.patch("/api/users/:id", async (c) => {
    const auth = c.get("auth");
    const targetId = c.req.param("id");
    const isSelf = targetId === auth.userId;
    if (!isSelf && auth.role !== "admin") {
      return c.json({ error: "Permissão insuficiente" }, 403);
    }

    const existing = db
      .prepare(`SELECT * FROM users WHERE id = ? AND company_id = ?`)
      .get(targetId, auth.companyId) as Record<string, unknown> | undefined;
    if (!existing) return c.json({ error: "Usuário não encontrado" }, 404);

    const body = (await c.req.json().catch(() => ({}))) as {
      name?: string;
      role?: UserRole;
      active?: boolean;
      avatarUrl?: string | null;
      password?: string;
    };

    const nextName = body.name?.trim() || String(existing.name);
    const nextAvatar =
      body.avatarUrl !== undefined ? body.avatarUrl : (existing.avatar_url as string | null);
    const nextRole =
      auth.role === "admin" &&
      (body.role === "admin" || body.role === "supervisor" || body.role === "agent")
        ? body.role
        : (existing.role as UserRole);
    const nextActive =
      auth.role === "admin" && typeof body.active === "boolean"
        ? body.active
          ? 1
          : 0
        : Number(existing.active);
    const nextPasswordHash =
      body.password && body.password.length >= 6
        ? hashPassword(body.password)
        : String(existing.password_hash);

    db.prepare(
      `UPDATE users SET name = ?, role = ?, active = ?, avatar_url = ?, password_hash = ?
       WHERE id = ? AND company_id = ?`,
    ).run(nextName, nextRole, nextActive, nextAvatar, nextPasswordHash, targetId, auth.companyId);

    const updated = db
      .prepare(
        `SELECT id, company_id, name, email, role, active, avatar_url, created_at
         FROM users WHERE id = ?`,
      )
      .get(targetId) as Record<string, unknown>;
    return c.json({ user: mapUserRow(updated) });
  });

  // ---- Departments ----
  app.get("/api/departments", (c) => {
    const auth = c.get("auth");
    const includeArchived = c.req.query("includeArchived") === "1";
    const rows = db
      .prepare(
        `SELECT * FROM departments
         WHERE company_id = ? ${includeArchived ? "" : "AND archived = 0"}
         ORDER BY created_at ASC`,
      )
      .all(auth.companyId) as Array<Record<string, unknown>>;

    const memberships = db
      .prepare(
        `SELECT dm.department_id, dm.user_id
         FROM department_members dm
         JOIN departments d ON d.id = dm.department_id
         WHERE d.company_id = ?`,
      )
      .all(auth.companyId) as Array<{ department_id: string; user_id: string }>;

    const byDept = new Map<string, string[]>();
    for (const m of memberships) {
      const list = byDept.get(m.department_id) || [];
      list.push(m.user_id);
      byDept.set(m.department_id, list);
    }

    return c.json({
      departments: rows.map((r) => ({
        id: String(r.id),
        companyId: String(r.company_id),
        name: String(r.name),
        routingStrategy: r.routing_strategy,
        maxCapacityPerAgent: Number(r.max_capacity_per_agent),
        slaFirstResponseMinutes: Number(r.sla_first_response_minutes),
        businessHours: String(r.business_hours),
        archived: Boolean(r.archived),
        memberIds: byDept.get(String(r.id)) || [],
        createdAt: String(r.created_at),
      })),
    });
  });

  app.post("/api/departments", async (c) => {
    const denied = requireRole(c, ["admin"]);
    if (denied) return denied;
    const auth = c.get("auth");
    const body = (await c.req.json().catch(() => ({}))) as {
      name?: string;
      routingStrategy?: "round_robin" | "least_load";
      maxCapacityPerAgent?: number;
      slaFirstResponseMinutes?: number;
      businessHours?: string;
      memberIds?: string[];
    };
    const name = (body.name || "").trim();
    if (!name) return c.json({ error: "Nome do departamento obrigatório" }, 400);

    const id = newId("dep");
    const now = new Date().toISOString();
    const strategy = body.routingStrategy === "least_load" ? "least_load" : "round_robin";
    const capacity = Math.max(1, Math.floor(body.maxCapacityPerAgent || 10));
    const sla = Math.max(1, Math.floor(body.slaFirstResponseMinutes || 15));
    const hours = (body.businessHours || "08:00-18:00").trim();

    db.prepare(
      `INSERT INTO departments
         (id, company_id, name, routing_strategy, max_capacity_per_agent, sla_first_response_minutes, business_hours, archived, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`,
    ).run(id, auth.companyId, name, strategy, capacity, sla, hours, now);

    const validMemberIds: string[] = [];
    for (const uid of body.memberIds || []) {
      const exists = db
        .prepare(`SELECT id FROM users WHERE id = ? AND company_id = ?`)
        .get(uid, auth.companyId);
      if (exists) {
        db.prepare(
          `INSERT OR IGNORE INTO department_members (department_id, user_id, created_at) VALUES (?, ?, ?)`,
        ).run(id, uid, now);
        validMemberIds.push(uid);
      }
    }

    return c.json(
      {
        department: {
          id,
          companyId: auth.companyId,
          name,
          routingStrategy: strategy,
          maxCapacityPerAgent: capacity,
          slaFirstResponseMinutes: sla,
          businessHours: hours,
          archived: false,
          memberIds: validMemberIds,
          createdAt: now,
        },
      },
      201,
    );
  });

  app.patch("/api/departments/:id", async (c) => {
    const denied = requireRole(c, ["admin"]);
    if (denied) return denied;
    const auth = c.get("auth");
    const id = c.req.param("id");
    const existing = db
      .prepare(`SELECT * FROM departments WHERE id = ? AND company_id = ?`)
      .get(id, auth.companyId) as Record<string, unknown> | undefined;
    if (!existing) return c.json({ error: "Departamento não encontrado" }, 404);

    const body = (await c.req.json().catch(() => ({}))) as {
      name?: string;
      routingStrategy?: "round_robin" | "least_load";
      maxCapacityPerAgent?: number;
      slaFirstResponseMinutes?: number;
      businessHours?: string;
      archived?: boolean;
      memberIds?: string[];
    };

    const nextName = body.name?.trim() || String(existing.name);
    const nextStrategy =
      body.routingStrategy === "least_load" || body.routingStrategy === "round_robin"
        ? body.routingStrategy
        : String(existing.routing_strategy);
    const nextCap =
      typeof body.maxCapacityPerAgent === "number" && body.maxCapacityPerAgent >= 1
        ? Math.floor(body.maxCapacityPerAgent)
        : Number(existing.max_capacity_per_agent);
    const nextSla =
      typeof body.slaFirstResponseMinutes === "number" && body.slaFirstResponseMinutes >= 1
        ? Math.floor(body.slaFirstResponseMinutes)
        : Number(existing.sla_first_response_minutes);
    const nextHours = body.businessHours?.trim() || String(existing.business_hours);
    const nextArchived =
      typeof body.archived === "boolean" ? (body.archived ? 1 : 0) : Number(existing.archived);

    db.prepare(
      `UPDATE departments
       SET name = ?, routing_strategy = ?, max_capacity_per_agent = ?,
           sla_first_response_minutes = ?, business_hours = ?, archived = ?
       WHERE id = ? AND company_id = ?`,
    ).run(nextName, nextStrategy, nextCap, nextSla, nextHours, nextArchived, id, auth.companyId);

    if (Array.isArray(body.memberIds)) {
      db.prepare(`DELETE FROM department_members WHERE department_id = ?`).run(id);
      const now = new Date().toISOString();
      for (const uid of body.memberIds) {
        const exists = db
          .prepare(`SELECT id FROM users WHERE id = ? AND company_id = ?`)
          .get(uid, auth.companyId);
        if (exists) {
          db.prepare(
            `INSERT OR IGNORE INTO department_members (department_id, user_id, created_at) VALUES (?, ?, ?)`,
          ).run(id, uid, now);
        }
      }
    }

    const memberRows = db
      .prepare(`SELECT user_id FROM department_members WHERE department_id = ?`)
      .all(id) as Array<{ user_id: string }>;

    return c.json({
      department: {
        id,
        companyId: auth.companyId,
        name: nextName,
        routingStrategy: nextStrategy,
        maxCapacityPerAgent: nextCap,
        slaFirstResponseMinutes: nextSla,
        businessHours: nextHours,
        archived: Boolean(nextArchived),
        memberIds: memberRows.map((m) => m.user_id),
        createdAt: String(existing.created_at),
      },
    });
  });

  app.delete("/api/departments/:id", (c) => {
    const denied = requireRole(c, ["admin"]);
    if (denied) return denied;
    const auth = c.get("auth");
    const id = c.req.param("id");
    const res = db
      .prepare(`UPDATE departments SET archived = 1 WHERE id = ? AND company_id = ?`)
      .run(id, auth.companyId);
    if (res.changes === 0) return c.json({ error: "Departamento não encontrado" }, 404);
    return c.json({ ok: true });
  });

  // ---- Channels ----
  app.get("/api/channels", (c) => {
    const auth = c.get("auth");
    const rows = db
      .prepare(`SELECT * FROM channels WHERE company_id = ? ORDER BY created_at ASC`)
      .all(auth.companyId) as Array<Record<string, unknown>>;
    return c.json({
      channels: rows.map((r) => ({
        id: String(r.id),
        companyId: String(r.company_id),
        type: r.type,
        name: String(r.name),
        externalId: String(r.external_id),
        defaultDepartmentId: r.default_department_id ? String(r.default_department_id) : null,
        verifyToken: r.verify_token ? String(r.verify_token) : null,
        active: Boolean(r.active),
        createdAt: String(r.created_at),
      })),
    });
  });

  app.post("/api/channels", async (c) => {
    const denied = requireRole(c, ["admin"]);
    if (denied) return denied;
    const auth = c.get("auth");

    const comp = db
      .prepare(`SELECT max_channels, slug FROM companies WHERE id = ?`)
      .get(auth.companyId) as { max_channels: number; slug: string };
    const activeCount = (
      db
        .prepare(`SELECT COUNT(*) AS cnt FROM channels WHERE company_id = ? AND active = 1`)
        .get(auth.companyId) as { cnt: number }
    ).cnt;
    if (activeCount >= comp.max_channels) {
      return c.json(
        {
          error: `Limite do plano atingido: máximo de ${comp.max_channels} canais ativos`,
          code: "PLAN_LIMIT_CHANNELS",
        },
        403,
      );
    }

    const body = (await c.req.json().catch(() => ({}))) as {
      type?: ChannelType;
      name?: string;
      externalId?: string;
      defaultDepartmentId?: string | null;
      verifyToken?: string | null;
    };
    const validTypes: ChannelType[] = ["whatsapp", "instagram", "messenger", "webchat"];
    if (!body.type || !validTypes.includes(body.type)) {
      return c.json({ error: "Tipo de canal inválido" }, 400);
    }
    const name = (body.name || "").trim();
    const externalId = (body.externalId || "").trim() || (body.type === "webchat" ? comp.slug : "");
    if (!name || !externalId) {
      return c.json({ error: "Nome e identificador externo do canal são obrigatórios" }, 400);
    }

    if (body.defaultDepartmentId) {
      const dept = db
        .prepare(`SELECT id FROM departments WHERE id = ? AND company_id = ?`)
        .get(body.defaultDepartmentId, auth.companyId);
      if (!dept) return c.json({ error: "Departamento padrão não encontrado" }, 404);
    }

    const id = newId("chn");
    const now = new Date().toISOString();
    try {
      db.prepare(
        `INSERT INTO channels
           (id, company_id, type, name, external_id, default_department_id, verify_token, active, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`,
      ).run(
        id,
        auth.companyId,
        body.type,
        name,
        externalId,
        body.defaultDepartmentId || null,
        body.verifyToken?.trim() || null,
        now,
      );
    } catch {
      return c.json({ error: "Canal com mesmo tipo e identificador externo já existe" }, 409);
    }

    return c.json(
      {
        channel: {
          id,
          companyId: auth.companyId,
          type: body.type,
          name,
          externalId,
          defaultDepartmentId: body.defaultDepartmentId || null,
          verifyToken: body.verifyToken?.trim() || null,
          active: true,
          createdAt: now,
        },
      },
      201,
    );
  });

  app.patch("/api/channels/:id", async (c) => {
    const denied = requireRole(c, ["admin"]);
    if (denied) return denied;
    const auth = c.get("auth");
    const id = c.req.param("id");
    const existing = db
      .prepare(`SELECT * FROM channels WHERE id = ? AND company_id = ?`)
      .get(id, auth.companyId) as Record<string, unknown> | undefined;
    if (!existing) return c.json({ error: "Canal não encontrado" }, 404);

    const body = (await c.req.json().catch(() => ({}))) as {
      name?: string;
      externalId?: string;
      defaultDepartmentId?: string | null;
      verifyToken?: string | null;
      active?: boolean;
    };

    const nextName = body.name?.trim() || String(existing.name);
    const nextExt = body.externalId?.trim() || String(existing.external_id);
    const nextDept =
      body.defaultDepartmentId !== undefined
        ? body.defaultDepartmentId
        : (existing.default_department_id as string | null);
    const nextVerify =
      body.verifyToken !== undefined ? body.verifyToken : (existing.verify_token as string | null);
    const nextActive =
      typeof body.active === "boolean" ? (body.active ? 1 : 0) : Number(existing.active);

    db.prepare(
      `UPDATE channels
       SET name = ?, external_id = ?, default_department_id = ?, verify_token = ?, active = ?
       WHERE id = ? AND company_id = ?`,
    ).run(nextName, nextExt, nextDept, nextVerify, nextActive, id, auth.companyId);

    return c.json({
      channel: {
        id,
        companyId: auth.companyId,
        type: existing.type,
        name: nextName,
        externalId: nextExt,
        defaultDepartmentId: nextDept,
        verifyToken: nextVerify,
        active: Boolean(nextActive),
        createdAt: String(existing.created_at),
      },
    });
  });

  app.delete("/api/channels/:id", (c) => {
    const denied = requireRole(c, ["admin"]);
    if (denied) return denied;
    const auth = c.get("auth");
    const id = c.req.param("id");
    const res = db
      .prepare(`UPDATE channels SET active = 0 WHERE id = ? AND company_id = ?`)
      .run(id, auth.companyId);
    if (res.changes === 0) return c.json({ error: "Canal não encontrado" }, 404);
    return c.json({ ok: true });
  });

  // ---- Contacts ----
  app.get("/api/contacts", (c) => {
    const auth = c.get("auth");
    const q = (c.req.query("q") || "").trim().toLowerCase();
    const rows = db
      .prepare(`SELECT * FROM contacts WHERE company_id = ? ORDER BY updated_at DESC`)
      .all(auth.companyId) as Array<Record<string, unknown>>;

    const identities = db
      .prepare(`SELECT * FROM contact_identities WHERE company_id = ?`)
      .all(auth.companyId) as Array<Record<string, unknown>>;
    const idByContact = new Map<string, Array<Record<string, unknown>>>();
    for (const ci of identities) {
      const cid = String(ci.contact_id);
      const list = idByContact.get(cid) || [];
      list.push(ci);
      idByContact.set(cid, list);
    }

    const mapped = rows
      .map((r) => mapContactRow(r, idByContact.get(String(r.id)) || []))
      .filter((ct) => {
        if (!q) return true;
        return (
          ct.name.toLowerCase().includes(q) ||
          (ct.phone && ct.phone.includes(q)) ||
          (ct.email && ct.email.toLowerCase().includes(q)) ||
          ct.tags.some((t) => t.toLowerCase().includes(q))
        );
      });

    return c.json({ contacts: mapped });
  });

  app.post("/api/contacts", async (c) => {
    const auth = c.get("auth");
    const body = (await c.req.json().catch(() => ({}))) as {
      name?: string;
      phone?: string | null;
      email?: string | null;
      avatarUrl?: string | null;
      tags?: string[];
      notes?: string;
    };
    const name = (body.name || "").trim();
    if (!name) return c.json({ error: "Nome do contato obrigatório" }, 400);

    const id = newId("cnt");
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO contacts (id, company_id, name, phone, email, avatar_url, tags_json, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      auth.companyId,
      name,
      normalizePhone(body.phone),
      normalizeEmail(body.email),
      body.avatarUrl || null,
      JSON.stringify((body.tags || []).map((t) => t.trim()).filter(Boolean)),
      body.notes || "",
      now,
      now,
    );

    const row = db.prepare(`SELECT * FROM contacts WHERE id = ?`).get(id) as Record<
      string,
      unknown
    >;
    return c.json({ contact: mapContactRow(row, []) }, 201);
  });

  app.get("/api/contacts/:id", (c) => {
    const auth = c.get("auth");
    const id = c.req.param("id");
    const row = db
      .prepare(`SELECT * FROM contacts WHERE id = ? AND company_id = ?`)
      .get(id, auth.companyId) as Record<string, unknown> | undefined;
    if (!row) return c.json({ error: "Contato não encontrado" }, 404);

    const identities = db
      .prepare(`SELECT * FROM contact_identities WHERE contact_id = ? AND company_id = ?`)
      .all(id, auth.companyId) as Array<Record<string, unknown>>;
    const conversations = db
      .prepare(
        `SELECT c.id, c.channel_type, c.status, c.last_message_at, c.last_message_preview, d.name AS department_name
         FROM conversations c
         LEFT JOIN departments d ON d.id = c.department_id
         WHERE c.contact_id = ? AND c.company_id = ?
         ORDER BY c.last_message_at DESC`,
      )
      .all(id, auth.companyId);
    const deals = db
      .prepare(
        `SELECT d.*, s.name AS stage_name
         FROM deals d JOIN pipeline_stages s ON s.id = d.stage_id
         WHERE d.contact_id = ? AND d.company_id = ?
         ORDER BY d.updated_at DESC`,
      )
      .all(id, auth.companyId);
    const tasks = db
      .prepare(
        `SELECT t.*, u.name AS assigned_user_name
         FROM tasks t LEFT JOIN users u ON u.id = t.assigned_user_id
         WHERE t.contact_id = ? AND t.company_id = ?
         ORDER BY t.due_at ASC`,
      )
      .all(id, auth.companyId);

    return c.json({
      contact: mapContactRow(row, identities),
      conversations,
      deals,
      tasks,
    });
  });

  app.patch("/api/contacts/:id", async (c) => {
    const auth = c.get("auth");
    const id = c.req.param("id");
    const existing = db
      .prepare(`SELECT * FROM contacts WHERE id = ? AND company_id = ?`)
      .get(id, auth.companyId) as Record<string, unknown> | undefined;
    if (!existing) return c.json({ error: "Contato não encontrado" }, 404);

    const body = (await c.req.json().catch(() => ({}))) as {
      name?: string;
      phone?: string | null;
      email?: string | null;
      avatarUrl?: string | null;
      tags?: string[];
      notes?: string;
    };

    const nextName = body.name?.trim() || String(existing.name);
    const nextPhone =
      body.phone !== undefined ? normalizePhone(body.phone) : (existing.phone as string | null);
    const nextEmail =
      body.email !== undefined ? normalizeEmail(body.email) : (existing.email as string | null);
    const nextAvatar =
      body.avatarUrl !== undefined ? body.avatarUrl : (existing.avatar_url as string | null);
    const nextTags =
      body.tags !== undefined
        ? JSON.stringify(body.tags.map((t) => t.trim()).filter(Boolean))
        : String(existing.tags_json);
    const nextNotes = body.notes !== undefined ? body.notes : String(existing.notes);

    db.prepare(
      `UPDATE contacts
       SET name = ?, phone = ?, email = ?, avatar_url = ?, tags_json = ?, notes = ?, updated_at = ?
       WHERE id = ? AND company_id = ?`,
    ).run(
      nextName,
      nextPhone,
      nextEmail,
      nextAvatar,
      nextTags,
      nextNotes,
      new Date().toISOString(),
      id,
      auth.companyId,
    );

    const updated = db.prepare(`SELECT * FROM contacts WHERE id = ?`).get(id) as Record<
      string,
      unknown
    >;
    const identities = db
      .prepare(`SELECT * FROM contact_identities WHERE contact_id = ?`)
      .all(id) as Array<Record<string, unknown>>;
    return c.json({ contact: mapContactRow(updated, identities) });
  });

  app.post("/api/contacts/merge", async (c) => {
    const auth = c.get("auth");
    const body = (await c.req.json().catch(() => ({}))) as {
      sourceContactId?: string;
      targetContactId?: string;
    };
    const { sourceContactId, targetContactId } = body;
    if (!sourceContactId || !targetContactId || sourceContactId === targetContactId) {
      return c.json({ error: "Contatos de origem e destino distintos são obrigatórios" }, 400);
    }

    const source = db
      .prepare(`SELECT * FROM contacts WHERE id = ? AND company_id = ?`)
      .get(sourceContactId, auth.companyId) as Record<string, unknown> | undefined;
    const target = db
      .prepare(`SELECT * FROM contacts WHERE id = ? AND company_id = ?`)
      .get(targetContactId, auth.companyId) as Record<string, unknown> | undefined;
    if (!source || !target) return c.json({ error: "Contato não encontrado" }, 404);

    const mergedTags = Array.from(
      new Set([
        ...parseJsonArray<string>(target.tags_json),
        ...parseJsonArray<string>(source.tags_json),
      ]),
    );
    const mergedNotes = [String(target.notes || ""), String(source.notes || "")]
      .filter(Boolean)
      .join("\n---\n");

    db.prepare(
      `UPDATE contact_identities SET contact_id = ? WHERE contact_id = ? AND company_id = ?`,
    ).run(targetContactId, sourceContactId, auth.companyId);
    db.prepare(
      `UPDATE conversations SET contact_id = ? WHERE contact_id = ? AND company_id = ?`,
    ).run(targetContactId, sourceContactId, auth.companyId);
    db.prepare(`UPDATE deals SET contact_id = ? WHERE contact_id = ? AND company_id = ?`).run(
      targetContactId,
      sourceContactId,
      auth.companyId,
    );
    db.prepare(`UPDATE tasks SET contact_id = ? WHERE contact_id = ? AND company_id = ?`).run(
      targetContactId,
      sourceContactId,
      auth.companyId,
    );
    db.prepare(
      `UPDATE contacts
       SET phone = COALESCE(phone, ?),
           email = COALESCE(email, ?),
           avatar_url = COALESCE(avatar_url, ?),
           tags_json = ?,
           notes = ?,
           updated_at = ?
       WHERE id = ? AND company_id = ?`,
    ).run(
      (source.phone as string | null) ?? null,
      (source.email as string | null) ?? null,
      (source.avatar_url as string | null) ?? null,
      JSON.stringify(mergedTags),
      mergedNotes,
      new Date().toISOString(),
      targetContactId,
      auth.companyId,
    );
    db.prepare(`DELETE FROM contacts WHERE id = ? AND company_id = ?`).run(
      sourceContactId,
      auth.companyId,
    );

    const updated = db
      .prepare(`SELECT * FROM contacts WHERE id = ?`)
      .get(targetContactId) as Record<string, unknown>;
    const identities = db
      .prepare(`SELECT * FROM contact_identities WHERE contact_id = ?`)
      .all(targetContactId) as Array<Record<string, unknown>>;
    return c.json({ contact: mapContactRow(updated, identities) });
  });

  // ---- Conversations / Inbox ----
  app.get("/api/conversations", (c) => {
    const auth = c.get("auth");
    const q = (c.req.query("q") || "").trim().toLowerCase();
    const channelType = c.req.query("channelType") || "";
    const departmentId = c.req.query("departmentId") || "";
    const status = c.req.query("status") || "";
    const assignedUserId = c.req.query("assignedUserId") || "";
    const tag = (c.req.query("tag") || "").trim().toLowerCase();

    const rows = db
      .prepare(
        `SELECT c.*,
                ct.name AS contact_name, ct.avatar_url AS contact_avatar_url,
                ch.name AS channel_name,
                d.name AS department_name,
                u.name AS assigned_user_name
         FROM conversations c
         JOIN contacts ct ON ct.id = c.contact_id
         JOIN channels ch ON ch.id = c.channel_id
         LEFT JOIN departments d ON d.id = c.department_id
         LEFT JOIN users u ON u.id = c.assigned_user_id
         WHERE c.company_id = ?
         ORDER BY c.last_message_at DESC`,
      )
      .all(auth.companyId) as Array<Record<string, unknown>>;

    const mapped = rows.map(mapConversationRow).filter((conv) => {
      if (channelType && conv.channelType !== channelType) return false;
      if (departmentId && conv.departmentId !== departmentId) return false;
      if (status && conv.status !== status) return false;
      if (assignedUserId === "unassigned" && conv.assignedUserId !== null) return false;
      if (
        assignedUserId &&
        assignedUserId !== "unassigned" &&
        conv.assignedUserId !== assignedUserId
      )
        return false;
      if (tag && !conv.tags.some((t) => t.toLowerCase() === tag)) return false;
      if (q) {
        const hay =
          `${conv.contactName} ${conv.lastMessagePreview} ${conv.departmentName || ""} ${conv.tags.join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return c.json({ conversations: mapped });
  });

  app.get("/api/conversations/:id", (c) => {
    const auth = c.get("auth");
    const id = c.req.param("id");
    const row = db
      .prepare(
        `SELECT c.*,
                ct.name AS contact_name, ct.avatar_url AS contact_avatar_url,
                ch.name AS channel_name,
                d.name AS department_name,
                u.name AS assigned_user_name
         FROM conversations c
         JOIN contacts ct ON ct.id = c.contact_id
         JOIN channels ch ON ch.id = c.channel_id
         LEFT JOIN departments d ON d.id = c.department_id
         LEFT JOIN users u ON u.id = c.assigned_user_id
         WHERE c.id = ? AND c.company_id = ?`,
      )
      .get(id, auth.companyId) as Record<string, unknown> | undefined;
    if (!row) return c.json({ error: "Conversa não encontrada" }, 404);

    const messages = db
      .prepare(
        `SELECT m.*, u.name AS sender_name
         FROM messages m
         LEFT JOIN users u ON u.id = m.sender_user_id
         WHERE m.conversation_id = ? AND m.company_id = ?
         ORDER BY m.created_at ASC`,
      )
      .all(id, auth.companyId) as Array<Record<string, unknown>>;

    const contactRow = db
      .prepare(`SELECT * FROM contacts WHERE id = ? AND company_id = ?`)
      .get(row.contact_id as string, auth.companyId) as Record<string, unknown>;
    const identities = db
      .prepare(`SELECT * FROM contact_identities WHERE contact_id = ? AND company_id = ?`)
      .all(row.contact_id as string, auth.companyId) as Array<Record<string, unknown>>;

    const deals = db
      .prepare(
        `SELECT d.*, s.name AS stage_name, ct.name AS contact_name
         FROM deals d
         JOIN pipeline_stages s ON s.id = d.stage_id
         JOIN contacts ct ON ct.id = d.contact_id
         WHERE (d.conversation_id = ? OR d.contact_id = ?) AND d.company_id = ?
         ORDER BY d.updated_at DESC`,
      )
      .all(id, row.contact_id as string, auth.companyId) as Array<Record<string, unknown>>;

    const tasks = db
      .prepare(
        `SELECT t.*, ct.name AS contact_name, u.name AS assigned_user_name
         FROM tasks t
         LEFT JOIN contacts ct ON ct.id = t.contact_id
         LEFT JOIN users u ON u.id = t.assigned_user_id
         WHERE (t.conversation_id = ? OR t.contact_id = ?) AND t.company_id = ?
         ORDER BY t.due_at ASC`,
      )
      .all(id, row.contact_id as string, auth.companyId) as Array<Record<string, unknown>>;

    return c.json({
      conversation: mapConversationRow(row),
      messages: messages.map(mapMessageRow),
      contact: mapContactRow(contactRow, identities),
      deals: deals.map(mapDealRow),
      tasks: tasks.map(mapTaskRow),
    });
  });

  app.post("/api/conversations/:id/messages", async (c) => {
    const auth = c.get("auth");
    const id = c.req.param("id");
    const conv = db
      .prepare(
        `SELECT c.*, ch.external_id AS channel_external_id
         FROM conversations c
         JOIN channels ch ON ch.id = c.channel_id
         WHERE c.id = ? AND c.company_id = ?`,
      )
      .get(id, auth.companyId) as Record<string, unknown> | undefined;
    if (!conv) return c.json({ error: "Conversa não encontrada" }, 404);

    const body = (await c.req.json().catch(() => ({}))) as {
      body?: string;
      internal?: boolean;
    };
    const text = (body.body || "").trim();
    if (!text) return c.json({ error: "Texto da mensagem obrigatório" }, 400);

    const now = new Date().toISOString();
    const messageId = newId("msg");

    if (body.internal) {
      db.prepare(
        `INSERT INTO messages (
           id, company_id, conversation_id, direction, sender_type,
           sender_user_id, body, delivery_status, created_at
         ) VALUES (?, ?, ?, 'internal', 'agent', ?, ?, 'sent', ?)`,
      ).run(messageId, auth.companyId, id, auth.userId, text, now);

      // Parse @mentions matching user name or email prefix
      const companyUsers = db
        .prepare(`SELECT id, name, email FROM users WHERE company_id = ? AND active = 1`)
        .all(auth.companyId) as Array<{ id: string; name: string; email: string }>;

      const mentions = new Set<string>();
      const lowerText = text.toLowerCase();
      for (const u of companyUsers) {
        const firstName = u.name.split(/\s+/)[0].toLowerCase();
        const emailPrefix = u.email.split("@")[0].toLowerCase();
        if (
          lowerText.includes(`@${firstName}`) ||
          lowerText.includes(`@${emailPrefix}`) ||
          lowerText.includes(`@${u.email.toLowerCase()}`)
        ) {
          mentions.add(u.id);
        }
      }

      for (const targetUid of mentions) {
        db.prepare(
          `INSERT INTO notifications (id, company_id, user_id, type, conversation_id, message, created_at)
           VALUES (?, ?, ?, 'mention', ?, ?, ?)`,
        ).run(
          newId("ntf"),
          auth.companyId,
          targetUid,
          id,
          `${auth.userName} mencionou você em uma nota interna`,
          now,
        );
      }

      const row = db
        .prepare(
          `SELECT m.*, u.name AS sender_name FROM messages m
           LEFT JOIN users u ON u.id = m.sender_user_id WHERE m.id = ?`,
        )
        .get(messageId) as Record<string, unknown>;
      return c.json({ message: mapMessageRow(row), mentionedUserIds: Array.from(mentions) }, 201);
    }

    // Outbound reply
    const identity = db
      .prepare(
        `SELECT external_id FROM contact_identities
         WHERE company_id = ? AND contact_id = ? AND channel_type = ?
         ORDER BY created_at ASC LIMIT 1`,
      )
      .get(auth.companyId, conv.contact_id as string, conv.channel_type as string) as
      | { external_id: string }
      | undefined;

    const sendRes = await outboundProvider.send({
      channelType: conv.channel_type as ChannelType,
      channelExternalId: String(conv.channel_external_id),
      recipientExternalId: identity?.external_id || String(conv.contact_id),
      body: text,
    });

    db.prepare(
      `INSERT INTO messages (
         id, company_id, conversation_id, direction, sender_type,
         sender_user_id, body, external_id, delivery_status, delivery_error, created_at
       ) VALUES (?, ?, ?, 'outbound', 'agent', ?, ?, ?, ?, ?, ?)`,
    ).run(
      messageId,
      auth.companyId,
      id,
      auth.userId,
      text,
      sendRes.externalId || null,
      sendRes.status,
      sendRes.error || null,
      now,
    );

    db.prepare(
      `UPDATE conversations
       SET first_response_at = COALESCE(first_response_at, ?),
           last_message_at = ?,
           last_message_preview = ?
       WHERE id = ? AND company_id = ?`,
    ).run(now, now, text.slice(0, 140), id, auth.companyId);

    const row = db
      .prepare(
        `SELECT m.*, u.name AS sender_name FROM messages m
         LEFT JOIN users u ON u.id = m.sender_user_id WHERE m.id = ?`,
      )
      .get(messageId) as Record<string, unknown>;
    return c.json({ message: mapMessageRow(row), delivery: sendRes }, 201);
  });

  app.post("/api/conversations/:id/ai-suggest", async (c) => {
    const auth = c.get("auth");
    const id = c.req.param("id");
    const conv = db
      .prepare(
        `SELECT c.id, ct.name AS contact_name, cmp.name AS company_name
         FROM conversations c
         JOIN contacts ct ON ct.id = c.contact_id
         JOIN companies cmp ON cmp.id = c.company_id
         WHERE c.id = ? AND c.company_id = ?`,
      )
      .get(id, auth.companyId) as
      | { id: string; contact_name: string; company_name: string }
      | undefined;
    if (!conv) return c.json({ error: "Conversa não encontrada" }, 404);

    if (!aiProvider.isConfigured()) {
      return c.json({
        configured: false,
        message: "Assistente de IA não configurado (defina AI_API_URL, AI_API_KEY e AI_MODEL)",
      });
    }

    const recent = db
      .prepare(
        `SELECT direction, body FROM messages
         WHERE conversation_id = ? AND direction IN ('inbound','outbound')
         ORDER BY created_at DESC LIMIT 10`,
      )
      .all(id) as Array<{ direction: string; body: string }>;

    const result = await aiProvider.suggestReply({
      companyName: conv.company_name,
      contactName: conv.contact_name,
      messages: recent.reverse().map((m) => ({
        role: m.direction === "inbound" ? "user" : "assistant",
        content: m.body,
      })),
    });

    if (!result.ok) return c.json({ configured: true, ok: false, error: result.error }, 502);
    return c.json({ configured: true, ok: true, suggestion: result.reply });
  });

  app.post("/api/conversations/:id/transfer", async (c) => {
    const auth = c.get("auth");
    const id = c.req.param("id");
    const conv = db
      .prepare(
        `SELECT c.*, d.name AS old_dept_name, u.name AS old_user_name
         FROM conversations c
         LEFT JOIN departments d ON d.id = c.department_id
         LEFT JOIN users u ON u.id = c.assigned_user_id
         WHERE c.id = ? AND c.company_id = ?`,
      )
      .get(id, auth.companyId) as Record<string, unknown> | undefined;
    if (!conv) return c.json({ error: "Conversa não encontrada" }, 404);

    const body = (await c.req.json().catch(() => ({}))) as {
      departmentId?: string | null;
      assignedUserId?: string | null;
      reason?: string;
    };

    let targetDeptId =
      body.departmentId !== undefined ? body.departmentId : (conv.department_id as string | null);
    let targetDeptName: string | null = (conv.old_dept_name as string | null) || null;
    if (targetDeptId) {
      const dept = db
        .prepare(`SELECT id, name FROM departments WHERE id = ? AND company_id = ?`)
        .get(targetDeptId, auth.companyId) as { id: string; name: string } | undefined;
      if (!dept) return c.json({ error: "Departamento destino não encontrado" }, 404);
      targetDeptName = dept.name;
    }

    let targetUserId: string | null;
    if (body.assignedUserId !== undefined) {
      if (body.assignedUserId) {
        const usr = db
          .prepare(`SELECT id FROM users WHERE id = ? AND company_id = ? AND active = 1`)
          .get(body.assignedUserId, auth.companyId);
        if (!usr) return c.json({ error: "Atendente destino não encontrado" }, 404);
      }
      targetUserId = body.assignedUserId;
    } else if (targetDeptId && targetDeptId !== conv.department_id) {
      targetUserId = assignAgentForDepartment(db, auth.companyId, targetDeptId);
    } else {
      targetUserId = (conv.assigned_user_id as string | null) || null;
    }

    const targetUserName = targetUserId
      ? (
          db.prepare(`SELECT name FROM users WHERE id = ?`).get(targetUserId) as
            | {
                name: string;
              }
            | undefined
        )?.name || null
      : null;

    const now = new Date().toISOString();
    db.prepare(
      `UPDATE conversations SET department_id = ?, assigned_user_id = ? WHERE id = ? AND company_id = ?`,
    ).run(targetDeptId, targetUserId, id, auth.companyId);

    const fromLabel = `${conv.old_dept_name || "Sem departamento"}${conv.old_user_name ? ` (${conv.old_user_name})` : ""}`;
    const toLabel = `${targetDeptName || "Sem departamento"}${targetUserName ? ` (${targetUserName})` : ""}`;
    const reasonPart = body.reason?.trim() ? ` — Motivo: ${body.reason.trim()}` : "";
    const systemText = `${auth.userName} transferiu de ${fromLabel} para ${toLabel}${reasonPart}`;

    db.prepare(
      `INSERT INTO messages (
         id, company_id, conversation_id, direction, sender_type,
         sender_user_id, body, delivery_status, metadata_json, created_at
       ) VALUES (?, ?, ?, 'system', 'system', ?, ?, 'sent', ?, ?)`,
    ).run(
      newId("msg"),
      auth.companyId,
      id,
      auth.userId,
      systemText,
      JSON.stringify({
        type: "transfer",
        fromDepartmentId: conv.department_id,
        toDepartmentId: targetDeptId,
        fromUserId: conv.assigned_user_id,
        toUserId: targetUserId,
        reason: body.reason?.trim() || null,
      }),
      now,
    );

    if (targetUserId && targetUserId !== auth.userId) {
      db.prepare(
        `INSERT INTO notifications (id, company_id, user_id, type, conversation_id, message, created_at)
         VALUES (?, ?, ?, 'transfer', ?, ?, ?)`,
      ).run(newId("ntf"), auth.companyId, targetUserId, id, systemText, now);
    }

    return c.json({
      ok: true,
      departmentId: targetDeptId,
      assignedUserId: targetUserId,
      historyEntry: systemText,
    });
  });

  app.post("/api/conversations/:id/claim", (c) => {
    const auth = c.get("auth");
    const id = c.req.param("id");
    const res = db
      .prepare(`UPDATE conversations SET assigned_user_id = ? WHERE id = ? AND company_id = ?`)
      .run(auth.userId, id, auth.companyId);
    if (res.changes === 0) return c.json({ error: "Conversa não encontrada" }, 404);
    db.prepare(
      `INSERT INTO messages (id, company_id, conversation_id, direction, sender_type, sender_user_id, body, delivery_status, created_at)
       VALUES (?, ?, ?, 'system', 'system', ?, ?, 'sent', ?)`,
    ).run(
      newId("msg"),
      auth.companyId,
      id,
      auth.userId,
      `${auth.userName} assumiu o atendimento`,
      new Date().toISOString(),
    );
    return c.json({ ok: true, assignedUserId: auth.userId });
  });

  app.post("/api/conversations/:id/unassign", (c) => {
    const auth = c.get("auth");
    const id = c.req.param("id");
    const res = db
      .prepare(`UPDATE conversations SET assigned_user_id = NULL WHERE id = ? AND company_id = ?`)
      .run(id, auth.companyId);
    if (res.changes === 0) return c.json({ error: "Conversa não encontrada" }, 404);
    db.prepare(
      `INSERT INTO messages (id, company_id, conversation_id, direction, sender_type, sender_user_id, body, delivery_status, created_at)
       VALUES (?, ?, ?, 'system', 'system', ?, ?, 'sent', ?)`,
    ).run(
      newId("msg"),
      auth.companyId,
      id,
      auth.userId,
      `${auth.userName} devolveu a conversa para a fila`,
      new Date().toISOString(),
    );
    return c.json({ ok: true });
  });

  app.patch("/api/conversations/:id", async (c) => {
    const auth = c.get("auth");
    const id = c.req.param("id");
    const existing = db
      .prepare(`SELECT * FROM conversations WHERE id = ? AND company_id = ?`)
      .get(id, auth.companyId) as Record<string, unknown> | undefined;
    if (!existing) return c.json({ error: "Conversa não encontrada" }, 404);

    const body = (await c.req.json().catch(() => ({}))) as {
      status?: "open" | "pending" | "resolved";
      priority?: "low" | "normal" | "high" | "urgent";
      tags?: string[];
      aiPaused?: boolean;
    };

    const nextStatus =
      body.status === "open" || body.status === "pending" || body.status === "resolved"
        ? body.status
        : String(existing.status);
    const nextPriority =
      body.priority === "low" ||
      body.priority === "normal" ||
      body.priority === "high" ||
      body.priority === "urgent"
        ? body.priority
        : String(existing.priority);
    const nextTags =
      body.tags !== undefined
        ? JSON.stringify(body.tags.map((t) => t.trim()).filter(Boolean))
        : String(existing.tags_json);
    const nextAiPaused =
      typeof body.aiPaused === "boolean" ? (body.aiPaused ? 1 : 0) : Number(existing.ai_paused);
    const nextResolvedAt =
      nextStatus === "resolved"
        ? (existing.resolved_at as string | null) || new Date().toISOString()
        : null;

    db.prepare(
      `UPDATE conversations
       SET status = ?, priority = ?, tags_json = ?, ai_paused = ?, resolved_at = ?
       WHERE id = ? AND company_id = ?`,
    ).run(nextStatus, nextPriority, nextTags, nextAiPaused, nextResolvedAt, id, auth.companyId);

    return c.json({ ok: true, status: nextStatus, priority: nextPriority });
  });

  // ---- Notifications ----
  app.get("/api/notifications", (c) => {
    const auth = c.get("auth");
    const rows = db
      .prepare(
        `SELECT * FROM notifications
         WHERE company_id = ? AND user_id = ?
         ORDER BY created_at DESC LIMIT 50`,
      )
      .all(auth.companyId, auth.userId) as Array<Record<string, unknown>>;
    return c.json({
      notifications: rows.map((r) => ({
        id: String(r.id),
        type: r.type,
        conversationId: r.conversation_id ? String(r.conversation_id) : null,
        message: String(r.message),
        readAt: r.read_at ? String(r.read_at) : null,
        createdAt: String(r.created_at),
      })),
    });
  });

  app.post("/api/notifications/:id/read", (c) => {
    const auth = c.get("auth");
    db.prepare(
      `UPDATE notifications SET read_at = ? WHERE id = ? AND user_id = ? AND company_id = ?`,
    ).run(new Date().toISOString(), c.req.param("id"), auth.userId, auth.companyId);
    return c.json({ ok: true });
  });

  app.post("/api/notifications/read-all", (c) => {
    const auth = c.get("auth");
    db.prepare(
      `UPDATE notifications SET read_at = ? WHERE user_id = ? AND company_id = ? AND read_at IS NULL`,
    ).run(new Date().toISOString(), auth.userId, auth.companyId);
    return c.json({ ok: true });
  });

  // ---- Canned Responses ----
  app.get("/api/canned-responses", (c) => {
    const auth = c.get("auth");
    const rows = db
      .prepare(`SELECT * FROM canned_responses WHERE company_id = ? ORDER BY shortcut ASC`)
      .all(auth.companyId) as Array<Record<string, unknown>>;
    return c.json({
      cannedResponses: rows.map((r) => ({
        id: String(r.id),
        shortcut: String(r.shortcut),
        title: String(r.title),
        body: String(r.body),
        departmentId: r.department_id ? String(r.department_id) : null,
        createdAt: String(r.created_at),
      })),
    });
  });

  app.post("/api/canned-responses", async (c) => {
    const auth = c.get("auth");
    const body = (await c.req.json().catch(() => ({}))) as {
      shortcut?: string;
      title?: string;
      body?: string;
      departmentId?: string | null;
    };
    const shortcut = (body.shortcut || "").trim().replace(/^\/+/, "");
    const title = (body.title || "").trim();
    const text = (body.body || "").trim();
    if (!shortcut || !title || !text) {
      return c.json({ error: "Atalho, título e texto são obrigatórios" }, 400);
    }
    const id = newId("can");
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO canned_responses (id, company_id, shortcut, title, body, department_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).run(id, auth.companyId, shortcut, title, text, body.departmentId || null, now);
    return c.json(
      {
        cannedResponse: {
          id,
          shortcut,
          title,
          body: text,
          departmentId: body.departmentId || null,
          createdAt: now,
        },
      },
      201,
    );
  });

  app.delete("/api/canned-responses/:id", (c) => {
    const auth = c.get("auth");
    const res = db
      .prepare(`DELETE FROM canned_responses WHERE id = ? AND company_id = ?`)
      .run(c.req.param("id"), auth.companyId);
    if (res.changes === 0) return c.json({ error: "Resposta rápida não encontrada" }, 404);
    return c.json({ ok: true });
  });

  // ---- Pipeline Stages & Deals ----
  app.get("/api/pipeline/stages", (c) => {
    const auth = c.get("auth");
    const rows = db
      .prepare(
        `SELECT * FROM pipeline_stages WHERE company_id = ? AND archived = 0 ORDER BY position ASC`,
      )
      .all(auth.companyId) as Array<Record<string, unknown>>;
    return c.json({
      stages: rows.map((r) => ({
        id: String(r.id),
        name: String(r.name),
        position: Number(r.position),
        archived: Boolean(r.archived),
      })),
    });
  });

  app.post("/api/pipeline/stages", async (c) => {
    const denied = requireRole(c, ["admin", "supervisor"]);
    if (denied) return denied;
    const auth = c.get("auth");
    const body = (await c.req.json().catch(() => ({}))) as { name?: string };
    const name = (body.name || "").trim();
    if (!name) return c.json({ error: "Nome da etapa obrigatório" }, 400);
    const maxPos = (
      db
        .prepare(
          `SELECT COALESCE(MAX(position), -1) AS mp FROM pipeline_stages WHERE company_id = ?`,
        )
        .get(auth.companyId) as { mp: number }
    ).mp;
    const id = newId("stg");
    db.prepare(
      `INSERT INTO pipeline_stages (id, company_id, name, position, archived, created_at)
       VALUES (?, ?, ?, ?, 0, ?)`,
    ).run(id, auth.companyId, name, maxPos + 1, new Date().toISOString());
    return c.json({ stage: { id, name, position: maxPos + 1, archived: false } }, 201);
  });

  app.patch("/api/pipeline/stages/:id", async (c) => {
    const denied = requireRole(c, ["admin", "supervisor"]);
    if (denied) return denied;
    const auth = c.get("auth");
    const id = c.req.param("id");
    const existing = db
      .prepare(`SELECT * FROM pipeline_stages WHERE id = ? AND company_id = ?`)
      .get(id, auth.companyId) as Record<string, unknown> | undefined;
    if (!existing) return c.json({ error: "Etapa não encontrada" }, 404);
    const body = (await c.req.json().catch(() => ({}))) as {
      name?: string;
      position?: number;
      archived?: boolean;
    };
    const nextName = body.name?.trim() || String(existing.name);
    const nextPos = typeof body.position === "number" ? body.position : Number(existing.position);
    const nextArchived =
      typeof body.archived === "boolean" ? (body.archived ? 1 : 0) : Number(existing.archived);
    db.prepare(
      `UPDATE pipeline_stages SET name = ?, position = ?, archived = ? WHERE id = ? AND company_id = ?`,
    ).run(nextName, nextPos, nextArchived, id, auth.companyId);
    return c.json({
      stage: { id, name: nextName, position: nextPos, archived: Boolean(nextArchived) },
    });
  });

  app.get("/api/deals", (c) => {
    const auth = c.get("auth");
    const rows = db
      .prepare(
        `SELECT d.*, s.name AS stage_name, ct.name AS contact_name
         FROM deals d
         JOIN pipeline_stages s ON s.id = d.stage_id
         JOIN contacts ct ON ct.id = d.contact_id
         WHERE d.company_id = ?
         ORDER BY d.updated_at DESC`,
      )
      .all(auth.companyId) as Array<Record<string, unknown>>;
    const summaries = loadDealIntegrationSummaries(auth.companyId);
    return c.json({
      deals: rows.map((r) => {
        const deal = mapDealRow(r);
        const summary = summaries.get(deal.id);
        return summary ? { ...deal, integrationSummary: summary } : deal;
      }),
    });
  });

  app.post("/api/deals", async (c) => {
    const auth = c.get("auth");
    const body = (await c.req.json().catch(() => ({}))) as {
      conversationId?: string | null;
      contactId?: string;
      stageId?: string;
      title?: string;
      valueCents?: number;
      probability?: number;
    };

    let contactId = body.contactId || "";
    if (body.conversationId) {
      const conv = db
        .prepare(`SELECT id, contact_id FROM conversations WHERE id = ? AND company_id = ?`)
        .get(body.conversationId, auth.companyId) as { id: string; contact_id: string } | undefined;
      if (!conv) return c.json({ error: "Conversa não encontrada" }, 404);
      if (!contactId) contactId = conv.contact_id;
    }

    const contact = db
      .prepare(`SELECT id, name FROM contacts WHERE id = ? AND company_id = ?`)
      .get(contactId, auth.companyId) as { id: string; name: string } | undefined;
    if (!contact) return c.json({ error: "Contato não encontrado" }, 404);

    let stageId = body.stageId || "";
    if (!stageId) {
      const firstStage = db
        .prepare(
          `SELECT id FROM pipeline_stages WHERE company_id = ? AND archived = 0 ORDER BY position ASC LIMIT 1`,
        )
        .get(auth.companyId) as { id: string } | undefined;
      if (!firstStage) return c.json({ error: "Nenhuma etapa de pipeline disponível" }, 400);
      stageId = firstStage.id;
    } else {
      const st = db
        .prepare(`SELECT id FROM pipeline_stages WHERE id = ? AND company_id = ?`)
        .get(stageId, auth.companyId);
      if (!st) return c.json({ error: "Etapa não encontrada" }, 404);
    }

    const title = (body.title || "").trim() || `Negócio — ${contact.name}`;
    const valueCents = Math.max(0, Math.round(body.valueCents || 0));
    const probability = Math.min(100, Math.max(0, Math.round(body.probability ?? 50)));
    const id = newId("dl");
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO deals (
         id, company_id, conversation_id, contact_id, stage_id,
         title, value_cents, probability, status, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'open', ?, ?)`,
    ).run(
      id,
      auth.companyId,
      body.conversationId || null,
      contact.id,
      stageId,
      title,
      valueCents,
      probability,
      now,
      now,
    );

    const row = db
      .prepare(
        `SELECT d.*, s.name AS stage_name, ct.name AS contact_name
         FROM deals d
         JOIN pipeline_stages s ON s.id = d.stage_id
         JOIN contacts ct ON ct.id = d.contact_id
         WHERE d.id = ?`,
      )
      .get(id) as Record<string, unknown>;
    return c.json({ deal: mapDealRow(row) }, 201);
  });

  app.patch("/api/deals/:id", async (c) => {
    const auth = c.get("auth");
    const id = c.req.param("id");
    const existing = db
      .prepare(`SELECT * FROM deals WHERE id = ? AND company_id = ?`)
      .get(id, auth.companyId) as Record<string, unknown> | undefined;
    if (!existing) return c.json({ error: "Negócio não encontrado" }, 404);

    const body = (await c.req.json().catch(() => ({}))) as {
      stageId?: string;
      title?: string;
      valueCents?: number;
      probability?: number;
      status?: "open" | "won" | "lost";
      lossReason?: string | null;
    };

    if (body.stageId) {
      const st = db
        .prepare(`SELECT id FROM pipeline_stages WHERE id = ? AND company_id = ?`)
        .get(body.stageId, auth.companyId);
      if (!st) return c.json({ error: "Etapa não encontrada" }, 404);
    }

    const nextStage = body.stageId || String(existing.stage_id);
    const nextTitle = body.title?.trim() || String(existing.title);
    const nextValue =
      typeof body.valueCents === "number"
        ? Math.max(0, Math.round(body.valueCents))
        : Number(existing.value_cents);
    const nextProb =
      typeof body.probability === "number"
        ? Math.min(100, Math.max(0, Math.round(body.probability)))
        : Number(existing.probability);
    const nextStatus =
      body.status === "open" || body.status === "won" || body.status === "lost"
        ? body.status
        : String(existing.status);
    const nextLossReason =
      body.lossReason !== undefined ? body.lossReason : (existing.loss_reason as string | null);
    const now = new Date().toISOString();
    const nextClosedAt =
      nextStatus === "open" ? null : (existing.closed_at as string | null) || now;

    db.prepare(
      `UPDATE deals
       SET stage_id = ?, title = ?, value_cents = ?, probability = ?,
           status = ?, loss_reason = ?, closed_at = ?, updated_at = ?
       WHERE id = ? AND company_id = ?`,
    ).run(
      nextStage,
      nextTitle,
      nextValue,
      nextProb,
      nextStatus,
      nextLossReason,
      nextClosedAt,
      now,
      id,
      auth.companyId,
    );

    const wasWon = String(existing.status) === "won";
    const transitionedToWon = !wasWon && nextStatus === "won";

    let integrationPublication: {
      status: "published" | "failed" | "paused" | "none";
      count: number;
      publishedCount: number;
      failedCount: number;
      pausedCount: number;
      lastError: string | null;
      callbackBaseFromRequest?: boolean;
    } = {
      status: "none",
      count: 0,
      publishedCount: 0,
      failedCount: 0,
      pausedCount: 0,
      lastError: null,
    };

    if (transitionedToWon && nextClosedAt) {
      try {
        const integrations = db
          .prepare(
            `SELECT * FROM integrations
             WHERE company_id = ? AND provider = 'nuncia'
             ORDER BY created_at ASC`,
          )
          .all(auth.companyId) as Array<Record<string, unknown>>;

        if (integrations.length > 0) {
          const contact = db
            .prepare(`SELECT id, name, phone, email FROM contacts WHERE id = ? AND company_id = ?`)
            .get(String(existing.contact_id), auth.companyId) as
            | { id: string; name: string; phone: string | null; email: string | null }
            | undefined;

          if (contact) {
            const baseInfo = getPublicBaseUrl(c);
            integrationPublication.callbackBaseFromRequest = baseInfo.fromRequestOrigin;

            for (const integ of integrations) {
              const integrationId = String(integ.id);
              const environment = String(integ.environment) as "sandbox" | "production";
              const envelope = buildLeadGanhoEnvelope({
                companyId: auth.companyId,
                integrationId,
                environment,
                publicBaseUrl: baseInfo.url,
                deal: {
                  id,
                  title: nextTitle,
                  valueCents: nextValue,
                  probability: nextProb,
                  closedAt: nextClosedAt,
                  conversationId: existing.conversation_id
                    ? String(existing.conversation_id)
                    : null,
                },
                contact,
              });

              const existingPub = db
                .prepare(
                  `SELECT id, status, last_error FROM integration_publications
                   WHERE integration_id = ? AND idempotency_key = ?`,
                )
                .get(integrationId, envelope.idempotency_key) as
                | { id: string; status: string; last_error: string | null }
                | undefined;

              if (existingPub) {
                integrationPublication.count += 1;
                if (existingPub.status === "published") integrationPublication.publishedCount += 1;
                else if (existingPub.status === "paused") integrationPublication.pausedCount += 1;
                else if (existingPub.status === "failed") {
                  integrationPublication.failedCount += 1;
                  if (!integrationPublication.lastError && existingPub.last_error) {
                    integrationPublication.lastError = existingPub.last_error;
                  }
                }
                continue;
              }

              const pubId = newId("pub");
              const pubNow = new Date().toISOString();
              const isPaused = String(integ.status) === "paused";

              db.prepare(
                `INSERT INTO integration_publications (
                   id, company_id, integration_id, deal_id, contact_id, conversation_id,
                   event_type, event_id, idempotency_key, correlation_id, environment,
                   payload_json, status, attempts, last_error, remote_ref, created_at, updated_at, published_at
                 ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, NULL, ?, ?, NULL)`,
              ).run(
                pubId,
                auth.companyId,
                integrationId,
                id,
                contact.id,
                existing.conversation_id ? String(existing.conversation_id) : null,
                envelope.type,
                envelope.id,
                envelope.idempotency_key,
                envelope.correlation_id,
                environment,
                JSON.stringify(envelope),
                isPaused ? "paused" : "queued",
                pubNow,
                pubNow,
              );

              integrationPublication.count += 1;
              if (isPaused) {
                integrationPublication.pausedCount += 1;
              } else {
                const attempt = await executePublicationAttempt(pubId);
                if (attempt.ok) {
                  integrationPublication.publishedCount += 1;
                } else {
                  integrationPublication.failedCount += 1;
                  if (!integrationPublication.lastError && attempt.error) {
                    integrationPublication.lastError = attempt.error;
                  }
                }
              }
            }

            if (integrationPublication.failedCount > 0) integrationPublication.status = "failed";
            else if (integrationPublication.publishedCount > 0)
              integrationPublication.status = "published";
            else if (integrationPublication.pausedCount > 0)
              integrationPublication.status = "paused";
          }
        }
      } catch (err) {
        integrationPublication.status = "failed";
        integrationPublication.failedCount = Math.max(1, integrationPublication.failedCount);
        integrationPublication.lastError =
          err instanceof Error ? err.message.slice(0, 200) : "Erro ao publicar evento";
      }
    }

    const row = db
      .prepare(
        `SELECT d.*, s.name AS stage_name, ct.name AS contact_name
         FROM deals d
         JOIN pipeline_stages s ON s.id = d.stage_id
         JOIN contacts ct ON ct.id = d.contact_id
         WHERE d.id = ?`,
      )
      .get(id) as Record<string, unknown>;
    const summary = loadDealIntegrationSummaries(auth.companyId).get(id);
    const deal = summary ? { ...mapDealRow(row), integrationSummary: summary } : mapDealRow(row);
    return c.json({ deal, integrationPublication });
  });

  app.get("/api/deals/:id/integration-events", (c) => {
    const auth = c.get("auth");
    const dealId = c.req.param("id");
    const deal = db
      .prepare(`SELECT id FROM deals WHERE id = ? AND company_id = ?`)
      .get(dealId, auth.companyId);
    if (!deal) return c.json({ error: "Negócio não encontrado" }, 404);

    const pubs = db
      .prepare(
        `SELECT p.*, d.title AS deal_title
         FROM integration_publications p
         LEFT JOIN deals d ON d.id = p.deal_id
         WHERE p.company_id = ? AND p.deal_id = ?
         ORDER BY p.created_at DESC`,
      )
      .all(auth.companyId, dealId) as Array<Record<string, unknown>>;

    const cbs = db
      .prepare(
        `SELECT cb.*, d.title AS deal_title
         FROM integration_callbacks cb
         LEFT JOIN deals d ON d.id = cb.deal_id
         WHERE cb.company_id = ? AND cb.deal_id = ?
         ORDER BY cb.received_at DESC`,
      )
      .all(auth.companyId, dealId) as Array<Record<string, unknown>>;

    return c.json({
      publications: pubs.map(mapPublicationRow),
      callbacks: cbs.map(mapCallbackRow),
    });
  });

  // ---- Ecosystem Integrations (Nuncia) ----
  app.get("/api/integrations", (c) => {
    const denied = requireRole(c, ["admin", "supervisor"]);
    if (denied) return denied;
    const auth = c.get("auth");
    const baseInfo = getPublicBaseUrl(c);
    let encryptionConfigured = false;
    try {
      resolveEncryptionKey(env);
      encryptionConfigured = true;
    } catch {
      encryptionConfigured = false;
    }

    const rows = db
      .prepare(
        `SELECT * FROM integrations WHERE company_id = ? ORDER BY environment ASC, created_at ASC`,
      )
      .all(auth.companyId) as Array<Record<string, unknown>>;

    return c.json({
      encryptionConfigured,
      publicBaseUrlConfigured: Boolean(env.PUBLIC_BASE_URL?.trim()),
      integrations: rows.map((r) => mapIntegrationRow(r, baseInfo.url)),
    });
  });

  app.post("/api/integrations", async (c) => {
    const denied = requireRole(c, ["admin"]);
    if (denied) return denied;
    const auth = c.get("auth");

    let key: Buffer;
    try {
      key = resolveEncryptionKey(env);
    } catch (err) {
      return c.json(
        {
          error:
            err instanceof EncryptionKeyError
              ? err.message
              : "INTEGRATIONS_ENCRYPTION_KEY inválida ou ausente",
          code: "ENCRYPTION_KEY_MISSING",
        },
        400,
      );
    }

    const body = (await c.req.json().catch(() => ({}))) as {
      provider?: string;
      environment?: string;
      baseUrl?: string;
      apiKey?: string;
      callbackSecret?: string;
    };

    const provider = body.provider || "nuncia";
    if (provider !== "nuncia") {
      return c.json({ error: "Provedor de integração não suportado" }, 400);
    }
    if (body.environment !== "sandbox" && body.environment !== "production") {
      return c.json({ error: "Ambiente deve ser sandbox ou production" }, 400);
    }
    const environment = body.environment;

    const urlCheck = validateIntegrationBaseUrl(body.baseUrl || "", environment);
    if (!urlCheck.ok) {
      return c.json({ error: urlCheck.error }, 400);
    }

    const apiKey = (body.apiKey || "").trim();
    if (apiKey.length < 8) {
      return c.json({ error: "API key obrigatória (mínimo 8 caracteres)" }, 400);
    }

    const existing = db
      .prepare(
        `SELECT id FROM integrations WHERE company_id = ? AND provider = ? AND environment = ?`,
      )
      .get(auth.companyId, provider, environment);
    if (existing) {
      return c.json({ error: `Integração Nuncia (${environment}) já configurada` }, 409);
    }

    const providedCallbackSecret = (body.callbackSecret || "").trim();
    const generatedCallbackSecret = providedCallbackSecret ? null : generateCallbackSecret();
    const effectiveCallbackSecret = providedCallbackSecret || generatedCallbackSecret!;

    const apiKeyCiphertext = encryptSecret(apiKey, key);
    const apiKeyLast4 = extractLast4(apiKey);
    const callbackSecretCiphertext = encryptSecret(effectiveCallbackSecret, key);

    const id = newId("int");
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO integrations (
         id, company_id, provider, base_url, environment,
         api_key_ciphertext, api_key_last4, callback_secret_ciphertext,
         status, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`,
    ).run(
      id,
      auth.companyId,
      provider,
      urlCheck.normalized,
      environment,
      apiKeyCiphertext,
      apiKeyLast4,
      callbackSecretCiphertext,
      now,
      now,
    );

    const row = db.prepare(`SELECT * FROM integrations WHERE id = ?`).get(id) as Record<
      string,
      unknown
    >;
    const baseInfo = getPublicBaseUrl(c);

    return c.json(
      {
        integration: mapIntegrationRow(row, baseInfo.url),
        callbackSecret: generatedCallbackSecret,
      },
      201,
    );
  });

  app.patch("/api/integrations/:id", async (c) => {
    const denied = requireRole(c, ["admin"]);
    if (denied) return denied;
    const auth = c.get("auth");
    const id = c.req.param("id");

    const existing = db
      .prepare(`SELECT * FROM integrations WHERE id = ? AND company_id = ?`)
      .get(id, auth.companyId) as Record<string, unknown> | undefined;
    if (!existing) return c.json({ error: "Integração não encontrada" }, 404);

    const body = (await c.req.json().catch(() => ({}))) as {
      baseUrl?: string;
      environment?: string;
      apiKey?: string;
      callbackSecret?: string;
      status?: "active" | "paused";
    };

    const currentEnv = String(existing.environment) as "sandbox" | "production";
    if (body.environment && body.environment !== currentEnv) {
      return c.json({ error: "O ambiente de uma integração existente não pode ser alterado" }, 400);
    }

    let nextBaseUrl = String(existing.base_url);
    if (body.baseUrl !== undefined) {
      const urlCheck = validateIntegrationBaseUrl(body.baseUrl, currentEnv);
      if (!urlCheck.ok) return c.json({ error: urlCheck.error }, 400);
      nextBaseUrl = urlCheck.normalized;
    }

    let nextApiKeyCipher = String(existing.api_key_ciphertext);
    let nextApiKeyLast4 = String(existing.api_key_last4);
    let nextCallbackCipher = String(existing.callback_secret_ciphertext);

    const newApiKey = (body.apiKey || "").trim();
    const newCallbackSecret = (body.callbackSecret || "").trim();
    if (newApiKey || newCallbackSecret) {
      let key: Buffer;
      try {
        key = resolveEncryptionKey(env);
      } catch (err) {
        return c.json(
          {
            error:
              err instanceof EncryptionKeyError
                ? err.message
                : "INTEGRATIONS_ENCRYPTION_KEY inválida ou ausente",
            code: "ENCRYPTION_KEY_MISSING",
          },
          400,
        );
      }
      if (newApiKey) {
        if (newApiKey.length < 8) {
          return c.json({ error: "API key deve ter no mínimo 8 caracteres" }, 400);
        }
        nextApiKeyCipher = encryptSecret(newApiKey, key);
        nextApiKeyLast4 = extractLast4(newApiKey);
      }
      if (newCallbackSecret) {
        if (newCallbackSecret.length < 8) {
          return c.json({ error: "Segredo de callback deve ter no mínimo 8 caracteres" }, 400);
        }
        nextCallbackCipher = encryptSecret(newCallbackSecret, key);
      }
    }

    const nextStatus =
      body.status === "active" || body.status === "paused" ? body.status : String(existing.status);
    const now = new Date().toISOString();

    db.prepare(
      `UPDATE integrations
       SET base_url = ?, api_key_ciphertext = ?, api_key_last4 = ?,
           callback_secret_ciphertext = ?, status = ?, updated_at = ?
       WHERE id = ? AND company_id = ?`,
    ).run(
      nextBaseUrl,
      nextApiKeyCipher,
      nextApiKeyLast4,
      nextCallbackCipher,
      nextStatus,
      now,
      id,
      auth.companyId,
    );

    const updated = db.prepare(`SELECT * FROM integrations WHERE id = ?`).get(id) as Record<
      string,
      unknown
    >;
    const baseInfo = getPublicBaseUrl(c);
    return c.json({ integration: mapIntegrationRow(updated, baseInfo.url) });
  });

  app.post("/api/integrations/:id/test", async (c) => {
    const denied = requireRole(c, ["admin"]);
    if (denied) return denied;
    const auth = c.get("auth");
    const id = c.req.param("id");

    const existing = db
      .prepare(`SELECT * FROM integrations WHERE id = ? AND company_id = ?`)
      .get(id, auth.companyId) as Record<string, unknown> | undefined;
    if (!existing) return c.json({ error: "Integração não encontrada" }, 404);

    const result = await testNunciaDiscovery({
      baseUrl: String(existing.base_url),
      fetchImpl: integrationFetch,
    });
    const now = new Date().toISOString();
    const status = result.ok ? "ok" : "failed";
    const errText = result.ok ? null : result.error;

    db.prepare(
      `UPDATE integrations
       SET last_test_at = ?, last_test_status = ?, last_test_error = ?, updated_at = ?
       WHERE id = ? AND company_id = ?`,
    ).run(now, status, errText, now, id, auth.companyId);

    const updated = db.prepare(`SELECT * FROM integrations WHERE id = ?`).get(id) as Record<
      string,
      unknown
    >;
    const baseInfo = getPublicBaseUrl(c);

    return c.json({
      ok: result.ok,
      discoveredName: result.ok ? result.discoveredName : null,
      error: errText,
      integration: mapIntegrationRow(updated, baseInfo.url),
    });
  });

  app.post("/api/integrations/:id/pause", (c) => {
    const denied = requireRole(c, ["admin"]);
    if (denied) return denied;
    const auth = c.get("auth");
    const id = c.req.param("id");
    const now = new Date().toISOString();

    const res = db
      .prepare(
        `UPDATE integrations SET status = 'paused', updated_at = ?
         WHERE id = ? AND company_id = ?`,
      )
      .run(now, id, auth.companyId);
    if (res.changes === 0) return c.json({ error: "Integração não encontrada" }, 404);

    const updated = db.prepare(`SELECT * FROM integrations WHERE id = ?`).get(id) as Record<
      string,
      unknown
    >;
    const baseInfo = getPublicBaseUrl(c);
    return c.json({ integration: mapIntegrationRow(updated, baseInfo.url) });
  });

  app.post("/api/integrations/:id/resume", async (c) => {
    const denied = requireRole(c, ["admin"]);
    if (denied) return denied;
    const auth = c.get("auth");
    const id = c.req.param("id");
    const now = new Date().toISOString();

    const res = db
      .prepare(
        `UPDATE integrations SET status = 'active', updated_at = ?
         WHERE id = ? AND company_id = ?`,
      )
      .run(now, id, auth.companyId);
    if (res.changes === 0) return c.json({ error: "Integração não encontrada" }, 404);

    const pending = db
      .prepare(
        `SELECT id FROM integration_publications
         WHERE company_id = ? AND integration_id = ? AND status IN ('paused', 'queued')
         ORDER BY created_at ASC`,
      )
      .all(auth.companyId, id) as Array<{ id: string }>;

    let publishedCount = 0;
    let failedCount = 0;
    for (const p of pending) {
      const attempt = await executePublicationAttempt(p.id);
      if (attempt.ok) publishedCount += 1;
      else failedCount += 1;
    }

    const updated = db.prepare(`SELECT * FROM integrations WHERE id = ?`).get(id) as Record<
      string,
      unknown
    >;
    const baseInfo = getPublicBaseUrl(c);
    return c.json({
      integration: mapIntegrationRow(updated, baseInfo.url),
      retried: pending.length,
      publishedCount,
      failedCount,
    });
  });

  app.get("/api/integrations/:id/publications", (c) => {
    const denied = requireRole(c, ["admin", "supervisor"]);
    if (denied) return denied;
    const auth = c.get("auth");
    const id = c.req.param("id");

    const integ = db
      .prepare(`SELECT id FROM integrations WHERE id = ? AND company_id = ?`)
      .get(id, auth.companyId);
    if (!integ) return c.json({ error: "Integração não encontrada" }, 404);

    const pubs = db
      .prepare(
        `SELECT p.*, d.title AS deal_title
         FROM integration_publications p
         LEFT JOIN deals d ON d.id = p.deal_id
         WHERE p.company_id = ? AND p.integration_id = ?
         ORDER BY p.created_at DESC
         LIMIT 100`,
      )
      .all(auth.companyId, id) as Array<Record<string, unknown>>;

    const cbs = db
      .prepare(
        `SELECT cb.*, d.title AS deal_title
         FROM integration_callbacks cb
         LEFT JOIN deals d ON d.id = cb.deal_id
         WHERE cb.company_id = ? AND cb.integration_id = ?
         ORDER BY cb.received_at DESC
         LIMIT 100`,
      )
      .all(auth.companyId, id) as Array<Record<string, unknown>>;

    return c.json({
      publications: pubs.map(mapPublicationRow),
      callbacks: cbs.map(mapCallbackRow),
    });
  });

  app.post("/api/integrations/publications/:id/resend", async (c) => {
    const denied = requireRole(c, ["admin"]);
    if (denied) return denied;
    const auth = c.get("auth");
    const pubId = c.req.param("id");

    const pub = db
      .prepare(
        `SELECT p.*, d.title AS deal_title
         FROM integration_publications p
         LEFT JOIN deals d ON d.id = p.deal_id
         WHERE p.id = ? AND p.company_id = ?`,
      )
      .get(pubId, auth.companyId) as Record<string, unknown> | undefined;
    if (!pub) return c.json({ error: "Publicação não encontrada" }, 404);

    if (String(pub.status) === "published") {
      return c.json({
        publication: mapPublicationRow(pub),
        alreadyPublished: true,
      });
    }

    await executePublicationAttempt(pubId);
    const updated = db
      .prepare(
        `SELECT p.*, d.title AS deal_title
         FROM integration_publications p
         LEFT JOIN deals d ON d.id = p.deal_id
         WHERE p.id = ?`,
      )
      .get(pubId) as Record<string, unknown>;
    return c.json({
      publication: mapPublicationRow(updated),
      alreadyPublished: false,
    });
  });

  // ---- Module API Keys (for external unified shell) ----
  app.get("/api/module-keys", (c) => {
    const denied = requireRole(c, ["admin", "supervisor"]);
    if (denied) return denied;
    const auth = c.get("auth");
    const rows = db
      .prepare(
        `SELECT id, company_id, name, environment, key_last4, scope, revoked_at, last_used_at, created_at
         FROM module_api_keys
         WHERE company_id = ?
         ORDER BY created_at DESC`,
      )
      .all(auth.companyId) as Array<Record<string, unknown>>;
    return c.json({ keys: rows.map(mapModuleKeyRow) });
  });

  app.post("/api/module-keys", async (c) => {
    const denied = requireRole(c, ["admin"]);
    if (denied) return denied;
    const auth = c.get("auth");
    const body = (await c.req.json().catch(() => ({}))) as {
      name?: string;
      environment?: string;
    };
    const name = (body.name || "").trim();
    if (!name || name.length > 80) {
      return c.json({ error: "Nome da chave obrigatório (até 80 caracteres)" }, 400);
    }
    if (body.environment !== "sandbox" && body.environment !== "production") {
      return c.json({ error: "Ambiente deve ser sandbox ou production" }, 400);
    }
    const environment = body.environment;
    const rawKey = generateModuleApiKey();
    const keyHash = hashModuleApiKey(rawKey);
    const keyLast4 = extractLast4(rawKey);
    const id = newId("mky");
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO module_api_keys (
         id, company_id, name, environment, key_hash, key_last4, scope, revoked_at, last_used_at, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?)`,
    ).run(id, auth.companyId, name, environment, keyHash, keyLast4, MODULE_API_SCOPE, now);

    const row = db
      .prepare(
        `SELECT id, company_id, name, environment, key_last4, scope, revoked_at, last_used_at, created_at
         FROM module_api_keys
         WHERE id = ?`,
      )
      .get(id) as Record<string, unknown>;

    return c.json({ key: mapModuleKeyRow(row), apiKey: rawKey }, 201);
  });

  app.post("/api/module-keys/:id/revoke", (c) => {
    const denied = requireRole(c, ["admin"]);
    if (denied) return denied;
    const auth = c.get("auth");
    const id = c.req.param("id");
    const existing = db
      .prepare(
        `SELECT id, company_id, name, environment, key_last4, scope, revoked_at, last_used_at, created_at
         FROM module_api_keys
         WHERE id = ? AND company_id = ?`,
      )
      .get(id, auth.companyId) as Record<string, unknown> | undefined;
    if (!existing) return c.json({ error: "Chave de módulo não encontrada" }, 404);

    if (!existing.revoked_at) {
      const now = new Date().toISOString();
      db.prepare(`UPDATE module_api_keys SET revoked_at = ? WHERE id = ? AND company_id = ?`).run(
        now,
        id,
        auth.companyId,
      );
    }

    const updated = db
      .prepare(
        `SELECT id, company_id, name, environment, key_last4, scope, revoked_at, last_used_at, created_at
         FROM module_api_keys
         WHERE id = ?`,
      )
      .get(id) as Record<string, unknown>;
    return c.json({ key: mapModuleKeyRow(updated) });
  });

  // ---- Tasks ----
  app.get("/api/tasks", (c) => {
    const auth = c.get("auth");
    const status = c.req.query("status") || "";
    const assignedUserId = c.req.query("assignedUserId") || "";
    const bucket = c.req.query("bucket") || "all";

    const rows = db
      .prepare(
        `SELECT t.*, ct.name AS contact_name, u.name AS assigned_user_name
         FROM tasks t
         LEFT JOIN contacts ct ON ct.id = t.contact_id
         LEFT JOIN users u ON u.id = t.assigned_user_id
         WHERE t.company_id = ?
         ORDER BY t.due_at ASC`,
      )
      .all(auth.companyId) as Array<Record<string, unknown>>;

    const todayStr = new Date().toISOString().slice(0, 10);
    const mapped = rows.map(mapTaskRow).filter((t) => {
      if (status && t.status !== status) return false;
      if (assignedUserId && t.assignedUserId !== assignedUserId) return false;
      const dueDay = t.dueAt.slice(0, 10);
      if (bucket === "today") return dueDay === todayStr && t.status === "open";
      if (bucket === "overdue") return dueDay < todayStr && t.status === "open";
      if (bucket === "upcoming") return dueDay > todayStr && t.status === "open";
      return true;
    });

    return c.json({ tasks: mapped });
  });

  app.post("/api/tasks", async (c) => {
    const auth = c.get("auth");
    const body = (await c.req.json().catch(() => ({}))) as {
      title?: string;
      notes?: string;
      dueAt?: string;
      conversationId?: string | null;
      contactId?: string | null;
      assignedUserId?: string | null;
    };
    const title = (body.title || "").trim();
    const dueAt = (body.dueAt || "").trim();
    if (!title || !dueAt) {
      return c.json({ error: "Título e prazo da tarefa são obrigatórios" }, 400);
    }

    let contactId = body.contactId || null;
    if (body.conversationId) {
      const conv = db
        .prepare(`SELECT contact_id FROM conversations WHERE id = ? AND company_id = ?`)
        .get(body.conversationId, auth.companyId) as { contact_id: string } | undefined;
      if (!conv) return c.json({ error: "Conversa não encontrada" }, 404);
      if (!contactId) contactId = conv.contact_id;
    }

    const id = newId("tsk");
    const now = new Date().toISOString();
    const assignee = body.assignedUserId || auth.userId;

    db.prepare(
      `INSERT INTO tasks (
         id, company_id, conversation_id, contact_id, assigned_user_id,
         title, notes, due_at, status, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'open', ?, ?)`,
    ).run(
      id,
      auth.companyId,
      body.conversationId || null,
      contactId,
      assignee,
      title,
      body.notes || "",
      dueAt,
      now,
      now,
    );

    const row = db
      .prepare(
        `SELECT t.*, ct.name AS contact_name, u.name AS assigned_user_name
         FROM tasks t
         LEFT JOIN contacts ct ON ct.id = t.contact_id
         LEFT JOIN users u ON u.id = t.assigned_user_id
         WHERE t.id = ?`,
      )
      .get(id) as Record<string, unknown>;
    return c.json({ task: mapTaskRow(row) }, 201);
  });

  app.patch("/api/tasks/:id", async (c) => {
    const auth = c.get("auth");
    const id = c.req.param("id");
    const existing = db
      .prepare(`SELECT * FROM tasks WHERE id = ? AND company_id = ?`)
      .get(id, auth.companyId) as Record<string, unknown> | undefined;
    if (!existing) return c.json({ error: "Tarefa não encontrada" }, 404);

    const body = (await c.req.json().catch(() => ({}))) as {
      title?: string;
      notes?: string;
      dueAt?: string;
      status?: "open" | "done" | "canceled";
      assignedUserId?: string | null;
    };

    const nextTitle = body.title?.trim() || String(existing.title);
    const nextNotes = body.notes !== undefined ? body.notes : String(existing.notes);
    const nextDue = body.dueAt?.trim() || String(existing.due_at);
    const nextStatus =
      body.status === "open" || body.status === "done" || body.status === "canceled"
        ? body.status
        : String(existing.status);
    const nextAssignee =
      body.assignedUserId !== undefined
        ? body.assignedUserId
        : (existing.assigned_user_id as string | null);
    const now = new Date().toISOString();
    const nextCompleted =
      nextStatus === "done" ? (existing.completed_at as string | null) || now : null;

    db.prepare(
      `UPDATE tasks
       SET title = ?, notes = ?, due_at = ?, status = ?, assigned_user_id = ?, completed_at = ?, updated_at = ?
       WHERE id = ? AND company_id = ?`,
    ).run(
      nextTitle,
      nextNotes,
      nextDue,
      nextStatus,
      nextAssignee,
      nextCompleted,
      now,
      id,
      auth.companyId,
    );

    const row = db
      .prepare(
        `SELECT t.*, ct.name AS contact_name, u.name AS assigned_user_name
         FROM tasks t
         LEFT JOIN contacts ct ON ct.id = t.contact_id
         LEFT JOIN users u ON u.id = t.assigned_user_id
         WHERE t.id = ?`,
      )
      .get(id) as Record<string, unknown>;
    return c.json({ task: mapTaskRow(row) });
  });

  // ---- Reports & Exports ----
  app.get("/api/reports/summary", (c) => {
    const denied = requireRole(c, ["admin", "supervisor"]);
    if (denied) return denied;
    const auth = c.get("auth");
    const to = c.req.query("to") || new Date(Date.now() + 86400_000).toISOString();
    const from = c.req.query("from") || new Date(Date.now() - 30 * 86400_000).toISOString();
    return c.json(buildReportSummary(db, auth.companyId, from, to));
  });

  app.get("/api/reports/export.csv", (c) => {
    const denied = requireRole(c, ["admin", "supervisor"]);
    if (denied) return denied;
    const auth = c.get("auth");
    const to = c.req.query("to") || new Date(Date.now() + 86400_000).toISOString();
    const from = c.req.query("from") || new Date(Date.now() - 30 * 86400_000).toISOString();
    const csv = buildReportCsv(db, auth.companyId, from, to);
    return new Response(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="ostiva-relatorio.csv"',
      },
    });
  });

  app.get("/api/backup.json", (c) => {
    const denied = requireRole(c, ["admin"]);
    if (denied) return denied;
    const auth = c.get("auth");
    const backup = buildCompanyBackup(db, auth.companyId);
    return new Response(JSON.stringify(backup, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": 'attachment; filename="ostiva-backup.json"',
      },
    });
  });

  // ---- Static frontend (production / E2E) ----
  if (staticDir && fs.existsSync(staticDir)) {
    app.get("*", (c) => {
      const reqPath = c.req.path === "/" ? "/index.html" : c.req.path;
      const safeRel = reqPath.replace(/^\/+/, "");
      const target = path.resolve(staticDir, safeRel);
      if (target.startsWith(staticDir) && fs.existsSync(target) && fs.statSync(target).isFile()) {
        const ext = path.extname(target).toLowerCase();
        const mimeMap: Record<string, string> = {
          ".html": "text/html; charset=utf-8",
          ".js": "application/javascript; charset=utf-8",
          ".css": "text/css; charset=utf-8",
          ".svg": "image/svg+xml",
          ".png": "image/png",
          ".jpg": "image/jpeg",
          ".woff2": "font/woff2",
          ".woff": "font/woff",
          ".json": "application/json; charset=utf-8",
        };
        return new Response(fs.readFileSync(target), {
          status: 200,
          headers: { "Content-Type": mimeMap[ext] || "application/octet-stream" },
        });
      }
      const indexFile = path.join(staticDir, "index.html");
      if (fs.existsSync(indexFile)) {
        return new Response(fs.readFileSync(indexFile), {
          status: 200,
          headers: { "Content-Type": "text/html; charset=utf-8" },
        });
      }
      return c.text("Not found", 404);
    });
  }

  return { app, db };
}

async function maybeRunAiForInbound(
  db: DatabaseSync,
  aiProvider: AiProvider,
  outboundProvider: OutboundProvider,
  companyId: string,
  conversationId: string,
  inboundText: string,
): Promise<void> {
  if (!aiProvider.isConfigured()) return;
  const company = db
    .prepare(`SELECT name, ai_enabled, ai_handoff_keywords FROM companies WHERE id = ?`)
    .get(companyId) as
    | { name: string; ai_enabled: number; ai_handoff_keywords: string }
    | undefined;
  if (!company || !company.ai_enabled) return;

  const conv = db
    .prepare(
      `SELECT c.id, c.ai_paused, c.contact_id, c.channel_type, ch.external_id AS channel_external_id,
              ct.name AS contact_name
       FROM conversations c
       JOIN channels ch ON ch.id = c.channel_id
       JOIN contacts ct ON ct.id = c.contact_id
       WHERE c.id = ? AND c.company_id = ?`,
    )
    .get(conversationId, companyId) as Record<string, unknown> | undefined;
  if (!conv || Number(conv.ai_paused) === 1) return;

  const keywords = parseJsonArray<string>(company.ai_handoff_keywords);
  const lower = inboundText.toLowerCase();
  const matched = keywords.find((kw) => kw && lower.includes(kw.toLowerCase()));
  const now = new Date().toISOString();

  if (matched) {
    db.prepare(`UPDATE conversations SET ai_paused = 1 WHERE id = ?`).run(conversationId);
    db.prepare(
      `INSERT INTO messages (id, company_id, conversation_id, direction, sender_type, body, delivery_status, created_at)
       VALUES (?, ?, ?, 'system', 'system', ?, 'sent', ?)`,
    ).run(
      newId("msg"),
      companyId,
      conversationId,
      `Handoff para atendimento humano acionado por palavra-chave ("${matched}"). IA pausada nesta conversa.`,
      now,
    );
    return;
  }

  const recent = db
    .prepare(
      `SELECT direction, body FROM messages
       WHERE conversation_id = ? AND direction IN ('inbound','outbound')
       ORDER BY created_at DESC LIMIT 8`,
    )
    .all(conversationId) as Array<{ direction: string; body: string }>;

  const suggestion = await aiProvider.suggestReply({
    companyName: company.name,
    contactName: String(conv.contact_name),
    messages: recent.reverse().map((m) => ({
      role: m.direction === "inbound" ? "user" : "assistant",
      content: m.body,
    })),
  });
  if (!suggestion.ok || !suggestion.reply) return;

  const identity = db
    .prepare(
      `SELECT external_id FROM contact_identities
       WHERE company_id = ? AND contact_id = ? AND channel_type = ?
       LIMIT 1`,
    )
    .get(companyId, conv.contact_id as string, conv.channel_type as string) as
    | { external_id: string }
    | undefined;

  const sent = await outboundProvider.send({
    channelType: conv.channel_type as ChannelType,
    channelExternalId: String(conv.channel_external_id),
    recipientExternalId: identity?.external_id || String(conv.contact_id),
    body: suggestion.reply,
  });

  db.prepare(
    `INSERT INTO messages (
       id, company_id, conversation_id, direction, sender_type,
       body, external_id, delivery_status, delivery_error, created_at
     ) VALUES (?, ?, ?, 'outbound', 'ai', ?, ?, ?, ?, ?)`,
  ).run(
    newId("msg"),
    companyId,
    conversationId,
    suggestion.reply,
    sent.externalId || null,
    sent.status,
    sent.error || null,
    now,
  );
}

function mapCompanyRow(r: Record<string, unknown>) {
  return {
    id: String(r.id),
    name: String(r.name),
    slug: String(r.slug),
    avatarUrl: r.avatar_url ? String(r.avatar_url) : null,
    planName: String(r.plan_name),
    maxUsers: Number(r.max_users),
    maxChannels: Number(r.max_channels),
    maxConversationsMonth: Number(r.max_conversations_month),
    aiEnabled: Boolean(r.ai_enabled),
    aiHandoffKeywords: parseJsonArray<string>(r.ai_handoff_keywords),
    createdAt: String(r.created_at),
  };
}

function mapUserRow(r: Record<string, unknown>) {
  return {
    id: String(r.id),
    companyId: String(r.company_id),
    name: String(r.name),
    email: String(r.email),
    role: r.role as UserRole,
    active: Boolean(r.active),
    avatarUrl: r.avatar_url ? String(r.avatar_url) : null,
    createdAt: String(r.created_at),
  };
}

function mapContactRow(r: Record<string, unknown>, identities: Array<Record<string, unknown>>) {
  return {
    id: String(r.id),
    companyId: String(r.company_id),
    name: String(r.name),
    phone: r.phone ? String(r.phone) : null,
    email: r.email ? String(r.email) : null,
    avatarUrl: r.avatar_url ? String(r.avatar_url) : null,
    tags: parseJsonArray<string>(r.tags_json),
    notes: String(r.notes || ""),
    identities: identities.map((ci) => ({
      id: String(ci.id),
      channelType: ci.channel_type as ChannelType,
      externalId: String(ci.external_id),
      handle: ci.handle ? String(ci.handle) : null,
    })),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

function mapConversationRow(r: Record<string, unknown>) {
  return {
    id: String(r.id),
    companyId: String(r.company_id),
    contactId: String(r.contact_id),
    contactName: String(r.contact_name),
    contactAvatarUrl: r.contact_avatar_url ? String(r.contact_avatar_url) : null,
    channelId: String(r.channel_id),
    channelName: String(r.channel_name),
    channelType: r.channel_type as ChannelType,
    departmentId: r.department_id ? String(r.department_id) : null,
    departmentName: r.department_name ? String(r.department_name) : null,
    assignedUserId: r.assigned_user_id ? String(r.assigned_user_id) : null,
    assignedUserName: r.assigned_user_name ? String(r.assigned_user_name) : null,
    status: r.status as "open" | "pending" | "resolved",
    priority: r.priority as "low" | "normal" | "high" | "urgent",
    tags: parseJsonArray<string>(r.tags_json),
    aiPaused: Boolean(r.ai_paused),
    firstResponseAt: r.first_response_at ? String(r.first_response_at) : null,
    resolvedAt: r.resolved_at ? String(r.resolved_at) : null,
    slaDueAt: r.sla_due_at ? String(r.sla_due_at) : null,
    lastMessageAt: String(r.last_message_at),
    lastMessagePreview: String(r.last_message_preview || ""),
    createdAt: String(r.created_at),
  };
}

function mapMessageRow(r: Record<string, unknown>) {
  let metadata: Record<string, unknown> | null = null;
  if (typeof r.metadata_json === "string") {
    try {
      metadata = JSON.parse(r.metadata_json) as Record<string, unknown>;
    } catch {
      metadata = null;
    }
  }
  return {
    id: String(r.id),
    conversationId: String(r.conversation_id),
    direction: r.direction,
    senderType: r.sender_type,
    senderUserId: r.sender_user_id ? String(r.sender_user_id) : null,
    senderName: r.sender_name ? String(r.sender_name) : null,
    body: String(r.body),
    externalId: r.external_id ? String(r.external_id) : null,
    deliveryStatus: r.delivery_status,
    deliveryError: r.delivery_error ? String(r.delivery_error) : null,
    metadata,
    createdAt: String(r.created_at),
  };
}

function mapDealRow(r: Record<string, unknown>) {
  return {
    id: String(r.id),
    conversationId: r.conversation_id ? String(r.conversation_id) : null,
    contactId: String(r.contact_id),
    contactName: String(r.contact_name),
    stageId: String(r.stage_id),
    stageName: String(r.stage_name),
    title: String(r.title),
    valueCents: Number(r.value_cents),
    probability: Number(r.probability),
    status: r.status,
    lossReason: r.loss_reason ? String(r.loss_reason) : null,
    closedAt: r.closed_at ? String(r.closed_at) : null,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

function mapTaskRow(r: Record<string, unknown>) {
  return {
    id: String(r.id),
    conversationId: r.conversation_id ? String(r.conversation_id) : null,
    contactId: r.contact_id ? String(r.contact_id) : null,
    contactName: r.contact_name ? String(r.contact_name) : null,
    assignedUserId: r.assigned_user_id ? String(r.assigned_user_id) : null,
    assignedUserName: r.assigned_user_name ? String(r.assigned_user_name) : null,
    title: String(r.title),
    notes: String(r.notes || ""),
    dueAt: String(r.due_at),
    status: r.status,
    completedAt: r.completed_at ? String(r.completed_at) : null,
    createdAt: String(r.created_at),
  };
}
