<p align="center"><img src="docs/assets/logo.svg" alt="Ostiva" width="64" /></p>

# Ostiva

Omnichannel CRM that connects WhatsApp, Instagram, Messenger and web chat through signed Meta webhooks, routes every conversation to configurable departments, and ties each conversation to a deal, tasks and SLA reports — with isolated multi-tenant data.

[Português](README.pt-BR.md) · [Español](README.es.md)

![Inbox with unified omnichannel conversations, filters and contact context](docs/screenshots/inbox-1440.png)

## What it is

Ostiva is an operation-first CRM: the inbox is the main screen, not a KPI dashboard. Every inbound message lands in one queue, gets routed to a department (Comercial, Venda, Suporte...) with round-robin or least-load distribution, and stays connected to the pipeline deal, tasks and reports from the first contact to the closed deal.

![Landing with the live routing diagram: channels, Ostiva node and departments](docs/screenshots/landing-1440.png)

## Features

- **Multi-tenant accounts** with full data isolation (401 without a session, 404 across tenants), scrypt password hashing and an httpOnly `SameSite=Lax` session cookie that becomes `Secure` behind HTTPS (`x-forwarded-proto`) or with `COOKIE_SECURE=1`.
- **Users and roles** — admin, supervisor, agent with real permissions (agents cannot manage the team, channels or the plan; supervisors see reports and transfer conversations; admins do everything), user invites with an initial password, activate/deactivate and avatar upload with preview.
- **Departments** with members, routing strategy (round-robin or least load), per-agent capacity, business hours and a first-response SLA.
- **Four channels**: WhatsApp, Instagram and Messenger through the official Meta integration, plus a public web chat. Each channel has an external identifier and a default routing department.
- **Signed Meta webhook**: `GET /webhooks/meta` answers the `hub.verify_token` check; `POST /webhooks/meta` validates `X-Hub-Signature-256` with `META_APP_SECRET` and rejects invalid signatures; inbound events are normalized (WhatsApp messages, Instagram and Messenger messaging) and idempotent by external message id — a replay never duplicates data.
- **Provider-bound outbound**: replies go out through the configured Meta credentials; without a provider, the message is stored with an explicit failure and reason — never fake success.
- **Unified contact across channels**: channel identities attach to the same contact, merge by shared phone/email and manual merge with preserved history.
- **Conversations**: department + agent assignment, transfer with a history entry (who, from, to, reason), claim/return to queue, resolve/reopen, priority, internal notes with @mentions (interface notifications), canned responses with CRUD, tags on the conversation.
- **Optional AI assistant** (`AI_API_URL`/`AI_API_KEY`/`AI_MODEL`, chat-completions compatible), off by default; when on, suggestions keep a human handoff; without env vars the feature shows as not configured.
- **Pipeline** with configurable stages, deal cards linked to the real conversation and contact (opening a card opens the conversation), value, probability, won/lost close with reason, move by drag or accessible menu.
- **Tasks** created from a conversation or contact, with assignee, due date, complete/cancel/reschedule, today and overdue lists.
- **Reports**: pipeline conversion, first response and resolution time, SLA met/breached by channel, department and agent, filterable period, CSV export (formulas `= + - @` neutralized) and a full company JSON backup without secrets.
- **Plan limits** without an invented price: usage and limits are shown, exceeding a limit blocks the action with a clear message. Prices stay a business decision.
- **Guided onboarding**: connect a channel, build the team, first conversation — a checklist with real state.
- **Interface in pt-BR, English and Spanish**, typed dictionaries, embedded SVG flags, no visible native browser/SO controls anywhere.

## Stack

React + Vite (TypeScript) on the front, Hono on the back, `node:sqlite` storage, `lucide-react` icons, `flag-icons`, locally bundled `@fontsource` fonts (Schibsted Grotesk, Source Sans 3, Source Code Pro — no CDN). Vitest for unit/integration/API-journey tests, Playwright for e2e. No external service is mandatory: Meta and the AI assistant are configured per environment and, without configuration, the operation fails with a clear message instead of simulating success.

## Getting started

Requires Node.js 24 or newer.

```bash
npm ci
npm run build
npm start          # http://127.0.0.1:3100
```

Development:

```bash
npm run dev        # API + Vite with hot reload
npm test           # Vitest (unit, integration, API journey)
npm run test:e2e   # Playwright e2e (build required first)
npm run screenshots
```

## Configuration

Copy `.env.example` and set it in the process environment:

| Variable | Purpose |
| --- | --- |
| `PORT`, `HOST`, `NODE_ENV` | HTTP port, bind address and environment |
| `DATABASE_PATH`, `UPLOADS_DIR` | SQLite file and avatar upload directory |
| `COOKIE_SECURE` | `1` forces the `Secure` cookie flag behind TLS termination |
| `PUBLIC_BASE_URL` | Public base URL used for absolute links |
| `META_VERIFY_TOKEN` | Webhook verification token (or a per-channel token stored on each channel) |
| `META_APP_SECRET` | App secret used to validate `X-Hub-Signature-256` |
| `META_ACCESS_TOKEN` | Token for outbound WhatsApp Cloud API / Instagram / Messenger sends |
| `META_GRAPH_API_VERSION` | Graph API version (default `v22.0`) |
| `AI_API_URL`, `AI_API_KEY`, `AI_MODEL` | Optional AI assistant (chat-completions compatible), off when empty |

## Meta webhook

1. **Verification** — `GET /webhooks/meta?hub.mode=subscribe&hub.verify_token=...&hub.challenge=...`: the token matches `META_VERIFY_TOKEN` or the per-channel token stored on an active channel; the challenge is echoed back, anything else gets `403`.
2. **Signature** — `POST /webhooks/meta` recomputes HMAC-SHA256 over the raw body with `META_APP_SECRET` and compares it to `X-Hub-Signature-256`; an invalid or missing signature gets `401`.
3. **Idempotency** — each inbound event carries an external message id; a replay is detected and reported as `duplicate` without creating a second contact, conversation or message.
4. **Outbound** — replies are sent with `META_ACCESS_TOKEN` using the channel's external id. Without configured credentials the reply is recorded with an explicit failure status and reason, visible in the thread.

## Web chat

Each company gets a public chat page at `/chat/<company-slug>`. Visitors write without an account; messages land in the inbox routed to the web chat channel's department, and agent replies appear by short polling (real-time by polling; no socket server is required).

Embed it with an iframe:

```html
<iframe
  src="https://YOUR-DOMAIN/chat/YOUR-COMPANY-SLUG"
  style="position:fixed;right:20px;bottom:20px;width:380px;height:600px;border:0;border-radius:12px;box-shadow:0 12px 40px rgba(24,33,38,.28)"
  title="Chat"
></iframe>
```

## Ecosystem integrations (Nuncia)

Ostiva publishes closed-won deals (`lead.ganho`) to the Nuncia event bus and receives signed status callbacks (`followup.criado`, `proposta.aceita`, `cobranca.paga`, `pedido.criado`, `tarefa.concluida`) directly on the deal and linked conversation thread.

### Discovery

`GET /.well-known/ecossistema.json` (public, no auth) publishes the contract v1 capabilities (`emits`, `consumes`, `environments`, `endpoints`, and `auth`). In this release only `lead.ganho` is actively emitted; the remaining events are declared in the discovery manifest according to the ecosystem map.

### Encrypted credential vault & environment variables

- **`INTEGRATIONS_ENCRYPTION_KEY`** — 32-byte base64 master key (`openssl rand -base64 32`). Both the Nuncia API key (`events:publish` scope) and the callback signing secret (`whsec_...`) are stored encrypted at rest with AES-256-GCM (random 12-byte IV + auth tag per secret). If the key is missing or invalid, saving an integration is refused — secrets are never stored in plaintext, never returned in GET responses, logs, or `GET /api/backup.json` (integrations are excluded from JSON backups).
- **`PUBLIC_BASE_URL`** — used to build `links.status_callback` (`/api/integrations/callback/<integrationId>`). When unset, Ostiva falls back to the request origin. Production deployments require a public HTTPS `PUBLIC_BASE_URL`.
- **URL rules** — embedded credentials in URLs are rejected; `production` requires `https://` (`http://` is only accepted in `sandbox`).

### Connecting, rotating, testing, pausing and resending

1. Open **Integrations** (admin manages; supervisor has read-only log access; agents receive `403`) and connect Nuncia for **Sandbox** and/or **Production**.
2. API key and callback secret fields are write-only (leave blank on edit to keep current values; fill to rotate). If no callback secret is provided on create, the server generates `whsec_<32-byte base64>` and displays it once.
3. **Test discovery** calls `GET {baseUrl}/.well-known/ecossistema.json` with an 8-second timeout to verify reachability and manifest shape; it explicitly notes that API key validity is only confirmed on an actual publication.
4. **Pause / Resume** — while paused, won deals are recorded as `paused` without calling Nuncia; resuming attempts to publish queued/paused items using the exact same envelope and `idempotency_key`.
5. **Log & Resend** — failures never block closing a deal and are visible in both Integrations and the Pipeline deal thread. Resending reuses the original `event_id` and `idempotency_key`; already-published events are never sent twice.

### `lead.ganho` envelope & Nuncia compatibility

Ostiva sends `POST {baseUrl}/v1/events` with `Authorization: Bearer <api-key>` and a compact JSON body (< 2 kB) containing the full v1 envelope plus the compatibility alias `idempotencyKey` (equal to `idempotency_key`) for the current Nuncia `/v1/events` handler. Contact data is kept minimal for follow-up (`id`, `name`, `phone`, `email`).

```json
{
  "id": "evt_7f4c9a2b1d8e03f1a6b4c2d9",
  "type": "lead.ganho",
  "version": 1,
  "occurred_at": "2026-12-21T12:00:00.000Z",
  "source": "ostiva",
  "environment": "sandbox",
  "tenant_ref": "emp_9a1b2c3d4e5f60718293a4b5",
  "correlation_id": "cor_3b4c5d6e7f8091a2b3c4d5e6",
  "causation_id": null,
  "idempotency_key": "ostiva:deal:dl_123456:ganho",
  "idempotencyKey": "ostiva:deal:dl_123456:ganho",
  "data": {
    "deal": {
      "id": "dl_123456",
      "title": "Atlas — 3 queues",
      "value_cents": 450000,
      "currency": "BRL",
      "probability": 100,
      "closed_at": "2026-12-21T12:00:00.000Z"
    },
    "contact": {
      "id": "cnt_123456",
      "name": "Example Contact",
      "phone": "+5511999990000",
      "email": "contact@example.com"
    },
    "conversation_id": "cnv_123456"
  },
  "links": {
    "status_callback": "https://ostiva.example.com/api/integrations/callback/int_123456"
  }
}
```

### Signed status callback (Standard Webhooks)

Targets send `POST /api/integrations/callback/:integrationId` signed with Standard Webhooks headers (`webhook-id`, `webhook-timestamp`, `webhook-signature: v1,<base64 HMAC-SHA256 of "<id>.<timestamp>.<rawBody>">`) within a 5-minute clock tolerance. Replays with the same `webhook-id` return `200 { ok: true, duplicate: true }` without duplicating system messages; invalid or expired signatures return `401`; unlinked callbacks are stored in the integration log and return `202`.

```js
// Standard Webhooks signature verification (Node.js)
const key = secret.startsWith("whsec_")
  ? Buffer.from(secret.slice(6), "base64")
  : Buffer.from(secret, "utf8");
const sig = crypto
  .createHmac("sha256", key)
  .update(`${webhookId}.${webhookTimestamp}.${rawBody}`, "utf8")
  .digest("base64");
// Compare `v1,${sig}` with `webhook-signature` using timingSafeEqual
```

### Module API for the unified shell (`module:read`)

The unified view is a separate coupled system; Ostiva stays complete on its own and exposes a scoped read-only module API for that shell. Integration is never a crutch: without any integration or module key configured, the full CRM journey (contacts, conversations, won deals, tasks, reports) works without friction, and the Integrations screen shows a guided empty state.

- **Keys** — an admin creates module keys in **Integrations** (name + sandbox/production). The key (`ostmod_...`) is shown **once** at creation and stored only as a SHA-256 hash with its last 4 characters for identification; it can be revoked at any time. Listings never return the key or its hash. Scope is `module:read` only.
- **Auth** — `Authorization: Bearer <module-key>` (no session). Invalid or revoked keys return `401`; every response is isolated to the key's company.
- **Endpoints** — `GET /api/modulo/negocios-ganhos?since=<ISO>&limit=<n>` (won deals with contact, integration status and latest callback), `GET /api/modulo/negocios/:id` (detail with publications and callbacks, no secrets), `GET /api/modulo/leads?limit=<n>` (recent leads with their latest deal, for shell search) and `GET /api/modulo/integracoes/status` (configured integrations, publication counters, recent failures and callbacks). `limit` is capped at 100; an invalid `since` returns a clear `400`.
- **Discovery** — `GET /.well-known/ecossistema.json` declares `module_api` with scope, auth and endpoints.

```bash
curl -H "Authorization: Bearer $OSTIVA_MODULE_KEY" \
  "https://ostiva.example.com/api/modulo/negocios-ganhos?limit=20"
```

## Demo data

```bash
npm run seed:demo
```

Creates the example company Atlas Operações (admin login `marina@atlas.example`, password `ostiva123`, public chat at `/chat/atlas-operacoes`) with sample conversations, deals, tasks and reports labeled as examples. The seed refuses to run with `NODE_ENV=production` and refuses when Meta credentials are present — demo data never mixes with a real workspace.

## Plan limits

The plan screen shows configured limits (users, channels, conversations per month) against current usage and blocks actions with a clear message when a limit is reached. No monetary price is displayed or invented anywhere in the product.

## Licenses

- Icons: [Lucide](https://lucide.dev) — ISC license.
- Fonts: Schibsted Grotesk, Source Sans 3, Source Code Pro — SIL Open Font License, bundled via Fontsource.
- Flags: [flag-icons](https://flagicons.lipis.dev) — MIT license.
- Product code: proprietary, all rights reserved.

## Notes

- The domain `ostiva.com.br` returned HTTP 404 on the [Registro.br RDAP](https://rdap.registro.br/domain/ostiva.com.br) query on 2026-12-21 — no active registration found at query time. No domain was registered.
- Trademark availability at INPI was not verified.
