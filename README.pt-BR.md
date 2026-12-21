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

## Dados de demonstração

```bash
npm run seed:demo
```

Cria a empresa de exemplo Atlas Operacoes (login admin `marina@atlas.example`, senha `ostiva123`, chat público em `/chat/atlas-operacoes`) com conversas, negócios, tarefas e relatórios de exemplo rotulados como dados de exemplo. O seed recusa `NODE_ENV=production` e recusa quando credenciais Meta estão configuradas — dado de demonstração nunca se mistura com espaço de trabalho real.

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
