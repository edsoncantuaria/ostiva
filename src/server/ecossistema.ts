import crypto from "node:crypto";
import type { IntegrationEnvironment } from "../shared/types.js";

const AES_ALGO = "aes-256-gcm";
const IV_BYTES = 12;
const KEY_BYTES = 32;
const DEFAULT_TIMEOUT_MS = 8000;
const DEFAULT_WEBHOOK_TOLERANCE_SECONDS = 300;

export const ECOSSISTEMA_SCOPE = "events:publish" as const;
export const MODULE_API_SCOPE = "module:read" as const;
export const MODULE_KEY_PREFIX = "ostmod_" as const;

export interface LeadGanhoEnvelope {
  id: string;
  type: "lead.ganho";
  version: 1;
  occurred_at: string;
  source: "ostiva";
  environment: IntegrationEnvironment;
  tenant_ref: string;
  correlation_id: string;
  causation_id: null;
  idempotency_key: string;
  data: {
    deal: {
      id: string;
      title: string;
      value_cents: number;
      currency: "BRL";
      probability: number;
      closed_at: string;
    };
    contact: {
      id: string;
      name: string;
      phone: string | null;
      email: string | null;
    };
    conversation_id: string | null;
  };
  links: {
    status_callback: string;
  };
}

export interface WellKnownPayload {
  name: "ostiva";
  contract_version: 1;
  version: 1;
  emits: string[];
  consumes: string[];
  contract_roadmap: {
    emits: string[];
    consumes: string[];
    note: string;
  };
  environments: IntegrationEnvironment[];
  endpoints: {
    status_callback: string;
    discovery: string;
  };
  auth: {
    publish: string;
    callback: string;
  };
  module_api: {
    scope: "module:read";
    auth: string;
    endpoints: string[];
  };
}

export class EncryptionKeyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EncryptionKeyError";
  }
}

export function resolveEncryptionKey(env: NodeJS.ProcessEnv): Buffer {
  const raw = env.INTEGRATIONS_ENCRYPTION_KEY?.trim();
  if (!raw) {
    throw new EncryptionKeyError(
      "INTEGRATIONS_ENCRYPTION_KEY não configurada (exige 32 bytes em base64; gere com: openssl rand -base64 32)",
    );
  }
  const key = Buffer.from(raw, "base64");
  if (key.length !== KEY_BYTES) {
    throw new EncryptionKeyError(
      "INTEGRATIONS_ENCRYPTION_KEY inválida (deve decodificar exatamente 32 bytes em base64)",
    );
  }
  return key;
}

export function encryptSecret(plaintext: string, key: Buffer): string {
  if (key.length !== KEY_BYTES) {
    throw new EncryptionKeyError("Chave de cifragem deve ter 32 bytes");
  }
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv(AES_ALGO, key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString("base64")}:${tag.toString("base64")}:${encrypted.toString("base64")}`;
}

export function decryptSecret(encoded: string, key: Buffer): string {
  if (key.length !== KEY_BYTES) {
    throw new EncryptionKeyError("Chave de cifragem deve ter 32 bytes");
  }
  const parts = encoded.split(":");
  if (parts.length !== 4 || parts[0] !== "v1") {
    throw new Error("Formato de segredo cifrado inválido");
  }
  const iv = Buffer.from(parts[1], "base64");
  const tag = Buffer.from(parts[2], "base64");
  const ciphertext = Buffer.from(parts[3], "base64");
  const decipher = crypto.createDecipheriv(AES_ALGO, key, iv);
  decipher.setAuthTag(tag);
  const plain = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return plain.toString("utf8");
}

export function generateCallbackSecret(): string {
  return `whsec_${crypto.randomBytes(32).toString("base64")}`;
}

export function generateModuleApiKey(): string {
  return `${MODULE_KEY_PREFIX}${crypto.randomBytes(24).toString("hex")}`;
}

export function hashModuleApiKey(rawKey: string): string {
  return crypto.createHash("sha256").update(rawKey, "utf8").digest("hex");
}

export function extractLast4(secret: string): string {
  const clean = secret.trim();
  if (clean.length <= 4) return clean;
  return clean.slice(-4);
}

export function validateIntegrationBaseUrl(
  rawUrl: string,
  environment: IntegrationEnvironment,
): { ok: true; normalized: string } | { ok: false; error: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { ok: false, error: "URL base obrigatória" };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: "URL base inválida" };
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return { ok: false, error: "URL base deve usar protocolo http ou https" };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: "URL base não pode conter credenciais embutidas" };
  }
  if (environment === "production" && parsed.protocol !== "https:") {
    return { ok: false, error: "Ambiente de produção exige URL base com https" };
  }
  const normalizedPath = parsed.pathname.replace(/\/+$/, "");
  return { ok: true, normalized: `${parsed.origin}${normalizedPath}` };
}

export function deriveTenantRef(companyId: string): string {
  const hash = crypto.createHash("sha256").update(`ostiva:tenant:${companyId}`).digest("hex");
  return `emp_${hash.slice(0, 24)}`;
}

export function deriveEventId(dealId: string, eventType: string): string {
  const hash = crypto
    .createHash("sha256")
    .update(`ostiva:event:${dealId}:${eventType}`)
    .digest("hex");
  return `evt_${hash.slice(0, 24)}`;
}

export function deriveCorrelationId(dealId: string): string {
  const hash = crypto.createHash("sha256").update(`ostiva:correlation:${dealId}`).digest("hex");
  return `cor_${hash.slice(0, 24)}`;
}

export function buildIdempotencyKey(dealId: string): string {
  return `ostiva:deal:${dealId}:ganho`;
}

export function buildStatusCallbackUrl(publicBaseUrl: string, integrationId: string): string {
  const cleanBase = publicBaseUrl.replace(/\/+$/, "");
  return `${cleanBase}/api/integrations/callback/${integrationId}`;
}

export function buildLeadGanhoEnvelope(params: {
  companyId: string;
  integrationId: string;
  environment: IntegrationEnvironment;
  publicBaseUrl: string;
  deal: {
    id: string;
    title: string;
    valueCents: number;
    probability: number;
    closedAt: string;
    conversationId: string | null;
  };
  contact: {
    id: string;
    name: string;
    phone: string | null;
    email: string | null;
  };
}): LeadGanhoEnvelope {
  const eventType = "lead.ganho";
  return {
    id: deriveEventId(params.deal.id, eventType),
    type: eventType,
    version: 1,
    occurred_at: params.deal.closedAt,
    source: "ostiva",
    environment: params.environment,
    tenant_ref: deriveTenantRef(params.companyId),
    correlation_id: deriveCorrelationId(params.deal.id),
    causation_id: null,
    idempotency_key: buildIdempotencyKey(params.deal.id),
    data: {
      deal: {
        id: params.deal.id,
        title: params.deal.title,
        value_cents: params.deal.valueCents,
        currency: "BRL",
        probability: params.deal.probability,
        closed_at: params.deal.closedAt,
      },
      contact: {
        id: params.contact.id,
        name: params.contact.name,
        phone: params.contact.phone,
        email: params.contact.email,
      },
      conversation_id: params.deal.conversationId,
    },
    links: {
      status_callback: buildStatusCallbackUrl(params.publicBaseUrl, params.integrationId),
    },
  };
}

export function buildWellKnownPayload(): WellKnownPayload {
  return {
    name: "ostiva",
    contract_version: 1,
    version: 1,
    emits: ["lead.ganho"],
    consumes: ["followup.criado"],
    contract_roadmap: {
      emits: ["lead.criado", "lead.perdido", "conversa.transferida", "conversa.resolvida"],
      consumes: ["proposta.aceita", "cobranca.paga", "pedido.criado", "tarefa.concluida"],
      note: "Publicação ativa nesta frente é somente lead.ganho (com retorno assinado em status_callback); demais eventos são declaração de contrato/roteiro.",
    },
    environments: ["sandbox", "production"],
    endpoints: {
      status_callback: "/api/integrations/callback/:integrationId",
      discovery: "/.well-known/ecossistema.json",
    },
    auth: {
      publish: "api-key escopada events:publish no barramento",
      callback: "assinatura Standard Webhooks",
    },
    module_api: {
      scope: MODULE_API_SCOPE,
      auth: "bearer api key mostrada uma vez, guardada com hash",
      endpoints: [
        "/api/modulo/negocios-ganhos",
        "/api/modulo/negocios/:id",
        "/api/modulo/leads",
        "/api/modulo/integracoes/status",
      ],
    },
  };
}

function decodeWebhookSecret(secret: string): Buffer {
  const trimmed = secret.trim();
  if (trimmed.startsWith("whsec_")) {
    return Buffer.from(trimmed.slice("whsec_".length), "base64");
  }
  return Buffer.from(trimmed, "utf8");
}

export function signStandardWebhook(params: {
  rawBody: string;
  webhookId: string;
  webhookTimestamp: string | number;
  secret: string;
}): string {
  const keyBytes = decodeWebhookSecret(params.secret);
  const signedContent = `${params.webhookId}.${String(params.webhookTimestamp)}.${params.rawBody}`;
  const sig = crypto.createHmac("sha256", keyBytes).update(signedContent, "utf8").digest("base64");
  return `v1,${sig}`;
}

export function verifyStandardWebhookSignature(params: {
  rawBody: string;
  webhookId: string | undefined;
  webhookTimestamp: string | undefined;
  webhookSignature: string | undefined;
  secret: string;
  nowMs?: number;
  toleranceSeconds?: number;
}): { ok: true } | { ok: false; reason: string } {
  const webhookId = params.webhookId?.trim();
  const webhookTimestamp = params.webhookTimestamp?.trim();
  const webhookSignature = params.webhookSignature?.trim();

  if (!webhookId || !webhookTimestamp || !webhookSignature) {
    return { ok: false, reason: "Cabeçalhos de assinatura Standard Webhooks ausentes" };
  }

  if (!/^\d+$/.test(webhookTimestamp)) {
    return { ok: false, reason: "Timestamp de webhook inválido" };
  }
  const tsSeconds = Number.parseInt(webhookTimestamp, 10);
  const nowSeconds = Math.floor((params.nowMs ?? Date.now()) / 1000);
  const tolerance = params.toleranceSeconds ?? DEFAULT_WEBHOOK_TOLERANCE_SECONDS;
  if (Math.abs(nowSeconds - tsSeconds) > tolerance) {
    return { ok: false, reason: "Timestamp de webhook fora da tolerância de 5 minutos" };
  }

  const keyBytes = decodeWebhookSecret(params.secret);
  if (keyBytes.length === 0) {
    return { ok: false, reason: "Segredo de callback inválido" };
  }

  const signedContent = `${webhookId}.${webhookTimestamp}.${params.rawBody}`;
  const expectedB64 = crypto
    .createHmac("sha256", keyBytes)
    .update(signedContent, "utf8")
    .digest("base64");
  const expectedBuf = Buffer.from(expectedB64, "utf8");

  const candidates = webhookSignature.split(/\s+/).filter(Boolean);
  for (const token of candidates) {
    if (!token.startsWith("v1,")) continue;
    const providedB64 = token.slice(3);
    const providedBuf = Buffer.from(providedB64, "utf8");
    if (
      providedBuf.length === expectedBuf.length &&
      crypto.timingSafeEqual(providedBuf, expectedBuf)
    ) {
      return { ok: true };
    }
  }

  return { ok: false, reason: "Assinatura HMAC inválida" };
}

function sanitizeNetworkError(err: unknown, secrets: string[]): string {
  const raw =
    err instanceof Error
      ? err.name === "AbortError"
        ? "Tempo limite excedido (8s)"
        : err.message
      : "Erro de rede desconhecido";
  let cleaned = raw;
  for (const s of secrets) {
    if (s && s.length >= 4) {
      cleaned = cleaned.split(s).join("[redacted]");
    }
  }
  return cleaned.slice(0, 240);
}

export async function publishEnvelopeToNuncia(params: {
  baseUrl: string;
  apiKey: string;
  envelope: LeadGanhoEnvelope;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}): Promise<{ ok: true; remoteRef: string | null } | { ok: false; error: string }> {
  const fetchFn = params.fetchImpl || fetch;
  const timeoutMs = params.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const endpoint = `${params.baseUrl.replace(/\/+$/, "")}/v1/events`;

  // Compatibilidade com Nuncia atual: envia envelope v1 completo + alias idempotencyKey
  const bodyPayload = {
    ...params.envelope,
    idempotencyKey: params.envelope.idempotency_key,
  };

  try {
    const res = await fetchFn(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${params.apiKey}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(bodyPayload),
      signal: controller.signal,
    });
    const text = await res.text().catch(() => "");
    let parsed: Record<string, unknown> | null = null;
    if (text) {
      try {
        parsed = JSON.parse(text) as Record<string, unknown>;
      } catch {
        parsed = null;
      }
    }
    if (!res.ok) {
      const msg =
        (parsed && typeof parsed.error === "string" && parsed.error) ||
        (parsed && typeof parsed.message === "string" && parsed.message) ||
        `HTTP ${res.status}`;
      return {
        ok: false,
        error: sanitizeNetworkError(new Error(`Falha HTTP ${res.status}: ${msg}`), [params.apiKey]),
      };
    }
    const remoteRef =
      (parsed && typeof parsed.id === "string" && parsed.id) ||
      (parsed && typeof parsed.eventId === "string" && parsed.eventId) ||
      (parsed && typeof parsed.event_id === "string" && parsed.event_id) ||
      null;
    return { ok: true, remoteRef };
  } catch (err) {
    return {
      ok: false,
      error: sanitizeNetworkError(err, [params.apiKey]),
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function testNunciaDiscovery(params: {
  baseUrl: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}): Promise<{ ok: true; discoveredName: string | null } | { ok: false; error: string }> {
  const fetchFn = params.fetchImpl || fetch;
  const timeoutMs = params.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const endpoint = `${params.baseUrl.replace(/\/+$/, "")}/.well-known/ecossistema.json`;

  try {
    const res = await fetchFn(endpoint, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    if (!res.ok) {
      return { ok: false, error: `Descoberta retornou HTTP ${res.status}` };
    }
    const text = await res.text().catch(() => "");
    let parsed: Record<string, unknown> | null = null;
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      parsed = null;
    }
    if (
      !parsed ||
      typeof parsed !== "object" ||
      Array.isArray(parsed) ||
      (!parsed.name && !parsed.contract_version && !parsed.version)
    ) {
      return { ok: false, error: "Resposta não corresponde ao JSON de descoberta do ecossistema" };
    }
    const discoveredName = typeof parsed.name === "string" ? parsed.name : null;
    return { ok: true, discoveredName };
  } catch (err) {
    return { ok: false, error: sanitizeNetworkError(err, []) };
  } finally {
    clearTimeout(timer);
  }
}

export function extractCallbackSummary(payload: Record<string, unknown>): string | null {
  const data =
    payload.data && typeof payload.data === "object" && !Array.isArray(payload.data)
      ? (payload.data as Record<string, unknown>)
      : null;
  const candidates = [
    data?.summary,
    data?.message,
    data?.detail,
    data?.title,
    data?.status,
    payload.summary,
    payload.message,
  ];
  for (const c of candidates) {
    if (typeof c === "string" && c.trim()) {
      return c.trim().slice(0, 180);
    }
  }
  return null;
}
