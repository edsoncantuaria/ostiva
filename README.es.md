<p align="center"><img src="docs/assets/logo.svg" alt="Ostiva" width="64" /></p>

# Ostiva

CRM omnicanal que conecta WhatsApp, Instagram, Messenger y chat web mediante webhooks Meta firmados, enruta cada conversación a departamentos configurables y vincula cada conversación a un negocio del pipeline, tareas e informes de SLA — con datos multiempresa aislados.

[English](README.md) · [Português](README.pt-BR.md)

![Bandeja de entrada con conversaciones omnicanal unificadas, filtros y contexto del contacto](docs/screenshots/inbox-1440.png)

## Qué es

Ostiva es un CRM de operación: la bandeja de entrada es la pantalla principal, no un panel de KPIs. Cada mensaje entrante cae en una cola, se enruta a un departamento (Comercial, Venta, Soporte...) con distribución round-robin o de menor carga, y queda vinculado al negocio del pipeline, a las tareas y a los informes desde el primer contacto hasta el cierre.

![Landing con el diagrama de enrutamiento en vivo: canales, nodo Ostiva y departamentos](docs/screenshots/landing-1440.png)

## Funcionalidades

- **Cuentas multiempresa** con aislamiento total de datos (401 sin sesión, 404 cruzado), contraseña con scrypt y cookie de sesión httpOnly `SameSite=Lax`, que pasa a `Secure` detrás de HTTPS (`x-forwarded-proto`) o con `COOKIE_SECURE=1`.
- **Usuarios y roles** — admin, supervisor, agente con permisos reales (el agente no gestiona equipo, canales ni plan; el supervisor ve informes y transfiere conversaciones; el admin hace todo), invitación de usuario con contraseña inicial, activar/desactivar y subida de avatar con vista previa.
- **Departamentos** con miembros, estrategia de distribución (round-robin o menor carga), capacidad máxima por agente, horario y SLA de primera respuesta.
- **Cuatro canales**: WhatsApp, Instagram y Messenger por la integración oficial de Meta, además de chat web público. Cada canal tiene identificador externo y departamento predeterminado de enrutamiento.
- **Webhook Meta firmado**: `GET /webhooks/meta` responde a la verificación del `hub.verify_token`; `POST /webhooks/meta` valida `X-Hub-Signature-256` con `META_APP_SECRET` y rechaza firmas inválidas; los eventos entrantes se normalizan (WhatsApp messages, Instagram y Messenger messaging) y son idempotentes por id externo del mensaje — la repetición no duplica datos.
- **Salida vinculada al proveedor**: las respuestas salen por las credenciales Meta configuradas; sin proveedor, el mensaje queda registrado con fallo explícito y motivo — nunca éxito fingido.
- **Contacto unificado entre canales**: identidades por canal vinculadas al mismo contacto, fusión por teléfono/correo compartidos y fusión manual con historial conservado.
- **Conversaciones**: asignación a departamento + agente, transferencia con historial en el hilo (quién, de dónde, a dónde, motivo), asumir/devolver a la cola, resolver/reabrir, prioridad, notas internas con menciones @ (notificación en la interfaz), respuestas rápidas con CRUD, etiquetas en la conversación.
- **Asistente de IA opcional** (`AI_API_URL`/`AI_API_KEY`/`AI_MODEL`, compatible con chat-completions), apagado por defecto; encendido, las sugerencias mantienen el traspaso humano; sin variables de entorno, la función aparece como no configurada.
- **Pipeline** con etapas configurables, tarjetas vinculadas a la conversación real y al contacto (abrir tarjeta abre la conversación), valor, probabilidad, cierre ganado/perdido con motivo, mover arrastrando o por menú accesible.
- **Tareas** creadas desde la conversación o el contacto, con responsable, plazo, completar/cancelar/reprogramar, listas del día y atrasadas.
- **Informes**: conversión del pipeline, tiempo de primera respuesta y resolución, SLA cumplido/incumplido por canal, departamento y agente, período filtrable, exportación CSV (fórmulas `= + - @` neutralizadas) y copia de seguridad JSON completa de la empresa sin secretos.
- **Límites del plan** sin precio inventado: límites y uso se muestran en pantalla, y superar un límite bloquea la acción con un mensaje claro. El precio es decisión del propietario.
- **Onboarding guiado**: conectar canal, armar el equipo, primera conversación — lista de verificación con estado real.
- **Interfaz en pt-BR, inglés y español**, diccionarios tipados, banderas SVG incorporadas, cero controles nativos de navegador/sistema visibles.

## Stack

React + Vite (TypeScript) en el front, Hono en el back, `node:sqlite` en la base, iconos `lucide-react`, `flag-icons`, fuentes `@fontsource` incorporadas (Schibsted Grotesk, Source Sans 3, Source Code Pro — sin CDN). Vitest para pruebas de unidad/integración/recorrido de API y Playwright para e2e. Ningún servicio externo es obligatorio: Meta y el asistente de IA se configuran por entorno y, sin configuración, la operación falla con un error claro en lugar de simular éxito.

## Cómo ejecutar

Requiere Node.js 24 o más nuevo.

```bash
npm ci
npm run build
npm start          # http://127.0.0.1:3100
```

Desarrollo:

```bash
npm run dev        # API + Vite con hot reload
npm test           # Vitest (unidad, integración, recorrido de API)
npm run test:e2e   # Playwright e2e (requiere build previo)
npm run screenshots
```

## Configuración

Copie `.env.example` y defínalo en el entorno del proceso:

| Variable | Para qué |
| --- | --- |
| `PORT`, `HOST`, `NODE_ENV` | Puerto HTTP, dirección de escucha y entorno |
| `DATABASE_PATH`, `UPLOADS_DIR` | Archivo SQLite y directorio de subida de avatares |
| `COOKIE_SECURE` | `1` fuerza el flag `Secure` de la cookie detrás de terminación TLS |
| `PUBLIC_BASE_URL` | URL pública base para enlaces absolutos |
| `META_VERIFY_TOKEN` | Token de verificación del webhook (o token por canal guardado en cada canal) |
| `META_APP_SECRET` | Secreto del app para validar `X-Hub-Signature-256` |
| `META_ACCESS_TOKEN` | Token de envío oficial WhatsApp Cloud API / Instagram / Messenger |
| `META_GRAPH_API_VERSION` | Versión de la Graph API (predeterminado `v22.0`) |
| `AI_API_URL`, `AI_API_KEY`, `AI_MODEL` | Asistente de IA opcional (compatible con chat-completions), apagado cuando está vacío |

## Webhook Meta

1. **Verificación** — `GET /webhooks/meta?hub.mode=subscribe&hub.verify_token=...&hub.challenge=...`: el token debe coincidir con `META_VERIFY_TOKEN` o con el token por canal de un canal activo; el challenge se devuelve, todo lo demás recibe `403`.
2. **Firma** — `POST /webhooks/meta` recalcula HMAC-SHA256 del cuerpo bruto con `META_APP_SECRET` y lo compara con `X-Hub-Signature-256`; firma ausente o inválida recibe `401`.
3. **Idempotencia** — cada evento entrante lleva el id externo del mensaje; la repetición se detecta y se reporta como `duplicate` sin crear un segundo contacto, conversación o mensaje.
4. **Salida** — las respuestas se envían con `META_ACCESS_TOKEN` usando el id externo del canal. Sin credenciales configuradas, la respuesta queda registrada con estado de fallo explícito y motivo, visible en el hilo.

## Chat web

Cada empresa tiene una página pública de chat en `/chat/<slug-de-la-empresa>`. El visitante escribe sin cuenta; el mensaje cae en la bandeja enrutada al departamento del canal de chat web, y la respuesta del agente aparece por sondeo corto (tiempo real por sondeo; no se necesita servidor de sockets).

Incrustación por iframe:

```html
<iframe
  src="https://TU-DOMINIO/chat/SLUG-DE-LA-EMPRESA"
  style="position:fixed;right:20px;bottom:20px;width:380px;height:600px;border:0;border-radius:12px;box-shadow:0 12px 40px rgba(24,33,38,.28)"
  title="Chat"
></iframe>
```

## Integraciones del ecosistema (Nuncia)

Ostiva publica negocios cerrados como ganados (`lead.ganho`) en el bus de eventos Nuncia y recibe retornos firmados (`followup.criado`, `proposta.aceita`, `cobranca.paga`, `pedido.criado`, `tarefa.concluida`) directamente en el negocio y en el hilo de la conversación vinculada.

### Descubrimiento

`GET /.well-known/ecossistema.json` (público, sin autenticación) expone el manifiesto del contrato v1 (`emits`, `consumes`, `environments`, `endpoints` y `auth`). En esta entrega solo `lead.ganho` se emite activamente; los demás eventos figuran declarados en el manifiesto según el mapa del ecosistema.

### Bóveda cifrada de credenciales y variables de entorno

- **`INTEGRATIONS_ENCRYPTION_KEY`** — clave maestra de 32 bytes en base64 (`openssl rand -base64 32`). Tanto la API key de Nuncia (alcance `events:publish`) como el secreto de firma del callback (`whsec_...`) se guardan cifrados en reposo con AES-256-GCM (IV aleatorio de 12 bytes + auth tag por secreto). Sin esta variable (o si es inválida), guardar una integración se rechaza — los secretos nunca se almacenan en texto plano ni aparecen en respuestas GET, registros o `GET /api/backup.json` (las integraciones se excluyen de la copia JSON).
- **`PUBLIC_BASE_URL`** — construye `links.status_callback` (`/api/integrations/callback/<integrationId>`). Si falta, Ostiva usa el origen de la solicitud. Producción requiere una URL pública HTTPS.
- **Reglas de URL** — se rechazan URLs con credenciales incrustadas; el entorno `production` exige `https://` (`http://` solo se acepta en `sandbox`).

### Conexión, rotación, prueba, pausa y reenvío

1. Abra **Integraciones** (el administrador gestiona; el supervisor consulta el registro en modo lectura; el agente recibe `403`) y conecte Nuncia en **Sandbox** y/o **Producción**.
2. Los campos de API key y secreto de callback son de solo escritura (deje vacío al editar para mantener el valor actual; complete para rotar). Si no se indica secreto de callback al crear, el servidor genera `whsec_<32 bytes base64>` y lo muestra una única vez.
3. **Probar descubrimiento** consulta `GET {baseUrl}/.well-known/ecossistema.json` con tiempo límite de 8 segundos para validar alcance y formato; la interfaz deja claro que la validez de la API key solo se confirma en la publicación real.
4. **Pausar / Reanudar** — mientras está en pausa, los negocios ganados se registran como `paused` sin llamar a Nuncia; al reanudar, Ostiva intenta publicar los pendientes con el mismo sobre e `idempotency_key`.
5. **Registro y Reenvío** — los fallos de red/HTTP nunca bloquean el cierre del negocio y quedan visibles en Integraciones y en el hilo del negocio en el Embudo. El reenvío reutiliza `event_id` e `idempotency_key`; los eventos ya publicados no se reenvían.

### Sobre `lead.ganho` y compatibilidad con Nuncia

Ostiva envía `POST {baseUrl}/v1/events` con `Authorization: Bearer <api-key>` y cuerpo JSON compacto (< 2 kB) que incluye el sobre v1 completo y el alias de compatibilidad `idempotencyKey` (igual a `idempotency_key`) leído por el Nuncia actual. Los datos de contacto se limitan al mínimo necesario para seguimiento (`id`, `name`, `phone`, `email`).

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
      "title": "Atlas — 3 colas",
      "value_cents": 450000,
      "currency": "BRL",
      "probability": 100,
      "closed_at": "2026-12-21T12:00:00.000Z"
    },
    "contact": {
      "id": "cnt_123456",
      "name": "Contacto Ejemplo",
      "phone": "+5511999990000",
      "email": "contacto@ejemplo.com"
    },
    "conversation_id": "cnv_123456"
  },
  "links": {
    "status_callback": "https://ostiva.ejemplo.com/api/integrations/callback/int_123456"
  }
}
```

### Callback de estado firmado (Standard Webhooks)

El destino envía `POST /api/integrations/callback/:integrationId` firmado con cabeceras Standard Webhooks (`webhook-id`, `webhook-timestamp`, `webhook-signature: v1,<base64 HMAC-SHA256 de "<id>.<timestamp>.<cuerpo crudo>">`) con tolerancia de reloj de 5 minutos. La repetición con el mismo `webhook-id` devuelve `200 { ok: true, duplicate: true }` sin duplicar mensajes de sistema; firma inválida o expirada devuelve `401`; callbacks sin negocio resuelto se guardan en el registro de la integración y devuelven `202`.

```js
// Verificación de firma Standard Webhooks (Node.js)
const key = secret.startsWith("whsec_")
  ? Buffer.from(secret.slice(6), "base64")
  : Buffer.from(secret, "utf8");
const sig = crypto
  .createHmac("sha256", key)
  .update(`${webhookId}.${webhookTimestamp}.${rawBody}`, "utf8")
  .digest("base64");
// Comparar `v1,${sig}` con `webhook-signature` usando timingSafeEqual
```

### API de módulo para la carcasa de visión única (`module:read`)

La visión única es un sistema nuevo acoplado; Ostiva sigue completo por sí solo y expone una API de módulo con alcance, de solo lectura, para esa carcasa. La integración nunca es una muleta: sin ninguna integración ni clave de módulo configurada, el recorrido completo del CRM (contactos, conversaciones, negocios ganados, tareas, informes) funciona sin fricción, y la pantalla Integraciones muestra un estado vacío guiado.

- **Claves** — un admin crea claves de módulo en **Integraciones** (nombre + sandbox/producción). La clave (`ostmod_...`) se muestra **una vez** al crearla y se guarda solo con hash SHA-256 y los últimos 4 caracteres para identificación; puede revocarse en cualquier momento. Los listados nunca devuelven la clave ni su hash. Alcance único: `module:read`.
- **Autenticación** — `Authorization: Bearer <clave-de-módulo>` (sin sesión). Una clave inválida o revocada devuelve `401`; cada respuesta está aislada a la empresa de la clave.
- **Endpoints** — `GET /api/modulo/negocios-ganhos?since=<ISO>&limit=<n>` (negocios ganados con contacto, estado de integración y último retorno), `GET /api/modulo/negocios/:id` (detalle con publicaciones y retornos, sin secretos), `GET /api/modulo/leads?limit=<n>` (leads recientes con su negocio más reciente, para la búsqueda de la carcasa) y `GET /api/modulo/integracoes/status` (integraciones configuradas, contadores de publicación, fallos y retornos recientes). `limit` tiene un máximo de 100; un `since` inválido devuelve un `400` claro.
- **Descubrimiento** — `GET /.well-known/ecossistema.json` declara `module_api` con alcance, autenticación y endpoints.

```bash
curl -H "Authorization: Bearer $OSTIVA_MODULE_KEY" \
  "https://ostiva.example.com/api/modulo/negocios-ganhos?limit=20"
```

## Datos de demostración

```bash
npm run seed:demo
```

Crea la empresa de ejemplo Atlas Operações (login admin `marina@atlas.example`, contraseña `ostiva123`, chat público en `/chat/atlas-operacoes`) con conversaciones, negocios, tareas e informes de ejemplo etiquetados como datos de ejemplo. El seed rechaza `NODE_ENV=production` y rechaza cuando hay credenciales Meta configuradas — el dato de demostración nunca se mezcla con un espacio de trabajo real.

## Límites del plan

La pantalla del plan muestra los límites configurados (usuarios, canales, conversaciones por mes) frente al uso actual y bloquea la acción con un mensaje claro cuando se alcanza un límite. Ningún valor monetario se muestra ni se inventa en el producto.

## Licencias

- Iconos: [Lucide](https://lucide.dev) — licencia ISC.
- Fuentes: Schibsted Grotesk, Source Sans 3, Source Code Pro — SIL Open Font License, empaquetadas vía Fontsource.
- Banderas: [flag-icons](https://flagicons.lipis.dev) — licencia MIT.
- Código del producto: propietario, todos los derechos reservados.

## Notas

- El dominio `ostiva.com.br` devolvió HTTP 404 en la consulta [RDAP de Registro.br](https://rdap.registro.br/domain/ostiva.com.br) el 21/12/2026 — ningún registro activo encontrado al momento de la consulta. No se registró ningún dominio.
- Disponibilidad de marca en el INPI no verificada.
