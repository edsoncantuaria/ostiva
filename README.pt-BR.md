<p align="center"><img src="docs/assets/logo.svg" alt="Ostiva" width="64" /></p>

# Ostiva

CRM omnichannel que conecta WhatsApp, Instagram, Messenger e chat web por webhooks Meta assinados, roteia cada conversa para departamentos configuráveis e liga cada conversa a um negócio no pipeline, tarefas e relatórios de SLA — com dados multiempresa isolados.

[English](README.md) · [Español](README.es.md)

![Inbox com conversas omnichannel unificadas, filtros e contexto do contato](docs/screenshots/inbox-1440.png)

## O que é

Ostiva é um CRM de operação: o inbox é a tela principal, não um painel de KPIs. Toda mensagem de entrada cai em uma fila, é roteada para um departamento (Comercial, Venda, Suporte...) com distribuição round-robin ou menor carga, e permanece ligada ao negócio no pipeline, às tarefas e aos relatórios do primeiro contato ao fechamento.

![Landing com o diagrama de roteamento ao vivo: canais, nó Ostiva e departamentos](docs/screenshots/landing-1440.png)

## Funcionalidades

- **Contas multiempresa** com isolamento total de dados (401 sem sessão, 404 cruzado), senha com scrypt e cookie de sessão httpOnly `SameSite=Lax`, que vira `Secure` atrás de HTTPS (`x-forwarded-proto`) ou com `COOKIE_SECURE=1`.
- **Usuários e papéis** — admin, supervisor, atendente com permissões reais (atendente não gerencia equipe, canais nem plano; supervisor vê relatórios e transfere conversas; admin faz tudo), convite de usuário com senha inicial, ativar/desativar e upload de avatar com prévia.
- **Departamentos** com membros, estratégia de distribuição (round-robin ou menor carga), capacidade máxima por atendente, horário e SLA de primeira resposta.
- **Quatro canais**: WhatsApp, Instagram e Messenger pela integração oficial da Meta, além de chat web público. Cada canal tem identificador externo e departamento padrão de roteamento.
- **Webhook Meta assinado**: `GET /webhooks/meta` responde à verificação do `hub.verify_token`; `POST /webhooks/meta` valida `X-Hub-Signature-256` com `META_APP_SECRET` e recusa assinatura inválida; eventos de entrada são normalizados (WhatsApp messages, Instagram e Messenger messaging) e idempotentes por id externo da mensagem — replay não duplica dado.
- **Saída vinculada ao provedor**: respostas saem pelas credenciais Meta configuradas; sem provedor, a mensagem fica registrada com falha explícita e motivo — nunca sucesso fingido.
- **Contato unificado entre canais**: identidades por canal ligadas ao mesmo contato, merge por telefone/e-mail compartilhados e merge manual com histórico preservado.
- **Conversas**: atribuição a departamento + atendente, transferência com histórico no fio (quem, de onde, para onde, motivo), assumir/devolver à fila, resolver/reabrir, prioridade, notas internas com menções @ (notificação na interface), respostas rápidas com CRUD, tags na conversa.
- **Assistente de IA opcional** (`AI_API_URL`/`AI_API_KEY`/`AI_MODEL`, compatível com chat-completions), desligado por padrão; ligado, as sugestões mantêm handoff humano; sem env, o recurso aparece como não configurado.
- **Pipeline** com etapas configuráveis, card ligado à conversa real e ao contato (abrir card abre a conversa), valor, probabilidade, fechamento ganho/perdido com motivo, mover por arrastar ou menu acessível.
- **Tarefas** criadas a partir da conversa ou do contato, com responsável, prazo, concluir/cancelar/remarcar, listas do dia e atrasadas.
- **Relatórios**: conversão do pipeline, tempo de primeira resposta e resolução, SLA cumprido/estourado por canal, departamento e atendente, período filtrável, exportação CSV (fórmulas `= + - @` neutralizadas) e backup JSON completo da empresa sem segredos.
- **Limites de plano** sem preço inventado: limites e uso aparecem na tela, e estourar um limite bloqueia a ação com mensagem clara. Preço é decisão do dono.
- **Onboarding guiado**: conectar canal, montar equipe, primeira conversa — checklist com estado real.
- **Interface em pt-BR, inglês e espanhol**, dicionários tipados, bandeiras SVG embutidas, zero controle nativo de navegador/sistema visível.

## Stack

React + Vite (TypeScript) no front, Hono no back, `node:sqlite` no banco, ícones `lucide-react`, `flag-icons`, fontes `@fontsource` embutidas (Schibsted Grotesk, Source Sans 3, Source Code Pro — sem CDN). Vitest para testes de unidade/integração/jornada de API e Playwright para e2e. Nenhum serviço externo é obrigatório: Meta e assistente de IA são configurados por ambiente e, sem configuração, a operação falha com erro claro em vez de simular sucesso.

## Como rodar

Requer Node.js 24 ou mais novo.

```bash
npm ci
npm run build
npm start          # http://127.0.0.1:3100
```

Desenvolvimento:

```bash
npm run dev        # API + Vite com hot reload
npm test           # Vitest (unidade, integração, jornada de API)
npm run test:e2e   # Playwright e2e (requer build antes)
npm run screenshots
```

## Configuração

Copie `.env.example` e defina no ambiente do processo:

| Variável | Para quê |
| --- | --- |
| `PORT`, `HOST`, `NODE_ENV` | Porta HTTP, endereço de escuta e ambiente |
| `DATABASE_PATH`, `UPLOADS_DIR` | Arquivo SQLite e diretório de upload de avatares |
| `COOKIE_SECURE` | `1` força o flag `Secure` do cookie atrás de terminação TLS |
| `PUBLIC_BASE_URL` | URL pública base para links absolutos |
| `META_VERIFY_TOKEN` | Token de verificação do webhook (ou token por canal gravado em cada canal) |
| `META_APP_SECRET` | Segredo do app para validar `X-Hub-Signature-256` |
| `META_ACCESS_TOKEN` | Token de envio oficial WhatsApp Cloud API / Instagram / Messenger |
| `META_GRAPH_API_VERSION` | Versão da Graph API (padrão `v22.0`) |
| `AI_API_URL`, `AI_API_KEY`, `AI_MODEL` | Assistente de IA opcional (compatível com chat-completions), desligado quando vazio |

## Webhook Meta

1. **Verificação** — `GET /webhooks/meta?hub.mode=subscribe&hub.verify_token=...&hub.challenge=...`: o token precisa bater com `META_VERIFY_TOKEN` ou com o token por canal de um canal ativo; o challenge é devolvido, o resto recebe `403`.
2. **Assinatura** — `POST /webhooks/meta` recalcula HMAC-SHA256 do corpo bruto com `META_APP_SECRET` e compara com `X-Hub-Signature-256`; assinatura ausente ou inválida recebe `401`.
3. **Idempotência** — cada evento de entrada carrega o id externo da mensagem; replay é detectado e reportado como `duplicate` sem criar segundo contato, conversa ou mensagem.
4. **Saída** — respostas são enviadas com `META_ACCESS_TOKEN` usando o id externo do canal. Sem credenciais configuradas, a resposta fica registrada com status de falha explícita e motivo, visível no fio.

## Chat web

Cada empresa tem uma página pública de chat em `/chat/<slug-da-empresa>`. O visitante escreve sem conta; a mensagem cai no inbox roteada para o departamento do canal de chat web, e a resposta do atendente aparece por polling curto (tempo real por polling; nenhum servidor de socket é necessário).

Incorporação por iframe:

```html
<iframe
  src="https://SEU-DOMINIO/chat/SLUG-DA-EMPRESA"
  style="position:fixed;right:20px;bottom:20px;width:380px;height:600px;border:0;border-radius:12px;box-shadow:0 12px 40px rgba(24,33,38,.28)"
  title="Chat"
></iframe>
```

## Integrações do ecossistema (Nuncia)

O Ostiva publica negócios fechados como ganhos (`lead.ganho`) no barramento Nuncia e recebe retornos assinados (`followup.criado`, `proposta.aceita`, `cobranca.paga`, `pedido.criado`, `tarefa.concluida`) diretamente no negócio e no fio da conversa vinculada.

### Descoberta

`GET /.well-known/ecossistema.json` (público, sem autenticação) expõe o manifesto do contrato v1 (`emits`, `consumes`, `environments`, `endpoints` e `auth`). Nesta entrega apenas `lead.ganho` é publicado de fato; os demais eventos são declarados no manifesto conforme o mapa do ecossistema.

### Cofre cifrado de credenciais e variáveis de ambiente

- **`INTEGRATIONS_ENCRYPTION_KEY`** — chave mestra de 32 bytes em base64 (`openssl rand -base64 32`). Tanto a API key do Nuncia (escopo `events:publish`) quanto o segredo de assinatura do callback (`whsec_...`) são gravados cifrados em repouso com AES-256-GCM (IV aleatório de 12 bytes + auth tag por segredo). Sem essa variável (ou com valor inválido), salvar integração é recusado — segredos nunca são gravados em texto puro, nunca voltam em respostas GET, logs ou `GET /api/backup.json` (integrações ficam fora do backup JSON).
- **`PUBLIC_BASE_URL`** — monta `links.status_callback` (`/api/integrations/callback/<integrationId>`). Sem ela, o sistema usa a origem da requisição que fechou o negócio. Em produção, `PUBLIC_BASE_URL` pública em HTTPS é obrigatória.
- **Validação de URL** — URLs com credenciais embutidas são recusadas; o ambiente `production` exige `https://` (`http://` é aceito apenas em `sandbox`).

### Conexão, rotação, teste, pausa e reenvio

1. Abra **Integrações** (admin gerencia; supervisor consulta o log em modo leitura; atendente recebe `403`) e conecte o Nuncia em **Sandbox** e/ou **Produção**.
2. Os campos de API key e segredo de callback são somente escrita (deixe vazio ao editar para manter o valor atual; preencha para rotacionar). Se nenhum segredo de callback for informado na criação, o servidor gera `whsec_<32 bytes base64>` e exibe uma única vez.
3. **Testar descoberta** consulta `GET {baseUrl}/.well-known/ecossistema.json` com timeout de 8 segundos para validar alcance e formato; a interface deixa explícito que a validade da API key só é confirmada na publicação real.
4. **Pausar / Retomar** — enquanto pausada, ganhos ficam registrados como `paused` sem chamar o Nuncia; ao retomar, o Ostiva tenta publicar os itens pendentes com o mesmo envelope e `idempotency_key`.
5. **Log e Reenvio** — falhas de rede/HTTP nunca impedem o fechamento do negócio e ficam visíveis em Integrações e no fio do negócio no Pipeline. Reenviar reutiliza os mesmos `event_id` e `idempotency_key`; eventos já publicados não são reenviados.

### Envelope `lead.ganho` e compatibilidade com o Nuncia

O Ostiva envia `POST {baseUrl}/v1/events` com `Authorization: Bearer <api-key>` e corpo JSON enxuto (< 2 kB) contendo o envelope v1 completo e o alias de compatibilidade `idempotencyKey` (igual a `idempotency_key`) lido pelo Nuncia atual. Os dados de contato seguem o mínimo necessário para follow-up (`id`, `name`, `phone`, `email`).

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
      "title": "Atlas — 3 filas",
      "value_cents": 450000,
      "currency": "BRL",
      "probability": 100,
      "closed_at": "2026-12-21T12:00:00.000Z"
    },
    "contact": {
      "id": "cnt_123456",
      "name": "Contato Exemplo",
      "phone": "+5511999990000",
      "email": "contato@exemplo.com"
    },
    "conversation_id": "cnv_123456"
  },
  "links": {
    "status_callback": "https://ostiva.exemplo.com.br/api/integrations/callback/int_123456"
  }
}
```

### Callback de status assinado (Standard Webhooks)

O destino envia `POST /api/integrations/callback/:integrationId` assinado no padrão Standard Webhooks (`webhook-id`, `webhook-timestamp`, `webhook-signature: v1,<base64 HMAC-SHA256 de "<id>.<timestamp>.<corpo cru>">`) com tolerância de relógio de 5 minutos. Replay com o mesmo `webhook-id` retorna `200 { ok: true, duplicate: true }` sem duplicar mensagens de sistema; assinatura inválida ou expirada retorna `401`; callbacks sem negócio resolvido são gravados no log da integração e retornam `202`.

```js
// Verificação de assinatura Standard Webhooks (Node.js)
const key = secret.startsWith("whsec_")
  ? Buffer.from(secret.slice(6), "base64")
  : Buffer.from(secret, "utf8");
const sig = crypto
  .createHmac("sha256", key)
  .update(`${webhookId}.${webhookTimestamp}.${rawBody}`, "utf8")
  .digest("base64");
// Comparar `v1,${sig}` com `webhook-signature` usando timingSafeEqual
```

### API de módulo para a casca de visão única (`module:read`)

A visão única é um sistema novo acoplado; o Ostiva segue completo sozinho e expõe uma API de módulo escopada, somente leitura, para essa casca. Integração nunca é muleta: sem nenhuma integração ou chave de módulo configurada, a jornada completa do CRM (contatos, conversas, negócios ganhos, tarefas, relatórios) funciona sem dor, e a tela Integrações mostra estado vazio guiado.

- **Chaves** — admin cria chaves de módulo em **Integrações** (nome + sandbox/produção). A chave (`ostmod_...`) aparece **uma vez** na criação e fica guardada só com hash SHA-256 e os últimos 4 caracteres para identificação; pode ser revogada a qualquer momento. Listagens nunca devolvem a chave nem o hash. Escopo único: `module:read`.
- **Autenticação** — `Authorization: Bearer <chave-de-módulo>` (sem sessão). Chave inválida ou revogada retorna `401`; toda resposta é isolada à empresa da chave.
- **Endpoints** — `GET /api/modulo/negocios-ganhos?since=<ISO>&limit=<n>` (negócios ganhos com contato, status de integração e último retorno), `GET /api/modulo/negocios/:id` (detalhe com publicações e retornos, sem segredo), `GET /api/modulo/leads?limit=<n>` (leads recentes com negócio mais recente, para a busca da casca) e `GET /api/modulo/integracoes/status` (integrações configuradas, contadores de publicação, falhas e retornos recentes). `limit` tem teto de 100; `since` inválido retorna `400` claro.
- **Descoberta** — `GET /.well-known/ecossistema.json` declara `module_api` com escopo, autenticação e endpoints.

```bash
curl -H "Authorization: Bearer $OSTIVA_MODULE_KEY" \
  "https://ostiva.example.com/api/modulo/negocios-ganhos?limit=20"
```

## Dados de demonstração

```bash
npm run seed:demo
```

Cria a empresa de exemplo Atlas Operações (login admin `marina@atlas.example`, senha `ostiva123`, chat público em `/chat/atlas-operacoes`) com conversas, negócios, tarefas e relatórios de exemplo rotulados como dados de exemplo. O seed recusa `NODE_ENV=production` e recusa quando credenciais Meta estão configuradas — dado de demonstração nunca se mistura com espaço de trabalho real.

## Limites de plano

A tela de plano mostra os limites configurados (usuários, canais, conversas por mês) contra o uso atual e bloqueia a ação com mensagem clara quando um limite é atingido. Nenhum valor monetário é exibido ou inventado no produto.

## Licenças

- Ícones: [Lucide](https://lucide.dev) — licença ISC.
- Fontes: Schibsted Grotesk, Source Sans 3, Source Code Pro — SIL Open Font License, empacotadas via Fontsource.
- Bandeiras: [flag-icons](https://flagicons.lipis.dev) — licença MIT.
- Código do produto: proprietário, todos os direitos reservados.

## Notas

- O domínio `ostiva.com.br` retornou HTTP 404 na consulta [RDAP do Registro.br](https://rdap.registro.br/domain/ostiva.com.br) em 21/12/2026 — nenhum registro ativo encontrado no momento da consulta. Nenhum domínio foi registrado.
- Disponibilidade de marca no INPI não verificada.
