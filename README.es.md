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
