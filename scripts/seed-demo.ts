import fs from "node:fs";
import path from "node:path";
import { openDatabase } from "../src/server/db.js";
import { hashPassword, newId } from "../src/server/security.js";
import { ingestInboundEvent } from "../src/server/routing.js";

if (process.env.NODE_ENV === "production") {
  console.error("Recusado: seed:demo nao pode ser executado com NODE_ENV=production.");
  process.exit(1);
}

if (
  process.env.META_ACCESS_TOKEN?.trim() ||
  process.env.META_APP_SECRET?.trim() ||
  process.env.META_VERIFY_TOKEN?.trim()
) {
  console.error("Recusado: seed:demo nao pode ser executado com credenciais Meta configuradas.");
  process.exit(1);
}

const dbPath = process.env.DATABASE_PATH || "./data/ostiva.db";
if (process.argv.includes("--reset") && fs.existsSync(dbPath)) {
  fs.unlinkSync(dbPath);
}

const db = openDatabase(dbPath);
const existing = db.prepare(`SELECT id FROM companies WHERE slug = 'atlas-operacoes'`).get();
if (existing) {
  console.log("Seed demo ja presente em", path.resolve(dbPath));
  process.exit(0);
}

const now = new Date();
const isoAgo = (minutes: number) => new Date(now.getTime() - minutes * 60_000).toISOString();

const companyId = newId("cmp");
db.prepare(
  `INSERT INTO companies (id, name, slug, plan_name, max_users, max_channels, max_conversations_month, created_at)
   VALUES (?, 'Atlas Operacoes', 'atlas-operacoes', 'Operacao', 25, 8, 2000, ?)`,
).run(companyId, isoAgo(600));

const adminId = newId("usr");
const supId = newId("usr");
const agent1Id = newId("usr");
const agent2Id = newId("usr");

const insertUser = db.prepare(
  `INSERT INTO users (id, company_id, name, email, password_hash, role, active, created_at)
   VALUES (?, ?, ?, ?, ?, ?, 1, ?)`,
);
insertUser.run(
  adminId,
  companyId,
  "Marina Duarte",
  "marina@atlas.example",
  hashPassword("ostiva123"),
  "admin",
  isoAgo(590),
);
insertUser.run(
  supId,
  companyId,
  "Rafael Nogueira",
  "rafael@atlas.example",
  hashPassword("ostiva123"),
  "supervisor",
  isoAgo(580),
);
insertUser.run(
  agent1Id,
  companyId,
  "Camila Rocha",
  "camila@atlas.example",
  hashPassword("ostiva123"),
  "agent",
  isoAgo(570),
);
insertUser.run(
  agent2Id,
  companyId,
  "Bruno Tavares",
  "bruno@atlas.example",
  hashPassword("ostiva123"),
  "agent",
  isoAgo(560),
);

const depComercial = newId("dep");
const depVenda = newId("dep");
const depSuporte = newId("dep");
const insertDept = db.prepare(
  `INSERT INTO departments (id, company_id, name, routing_strategy, max_capacity_per_agent, sla_first_response_minutes, business_hours, archived, created_at)
   VALUES (?, ?, ?, ?, 8, ?, '08:00-18:00', 0, ?)`,
);
insertDept.run(depComercial, companyId, "Comercial", "round_robin", 15, isoAgo(550));
insertDept.run(depVenda, companyId, "Venda", "least_load", 10, isoAgo(545));
insertDept.run(depSuporte, companyId, "Suporte", "round_robin", 20, isoAgo(540));

const addMember = db.prepare(
  `INSERT INTO department_members (department_id, user_id, created_at) VALUES (?, ?, ?)`,
);
addMember.run(depComercial, agent1Id, isoAgo(530));
addMember.run(depComercial, supId, isoAgo(530));
addMember.run(depVenda, agent2Id, isoAgo(530));
addMember.run(depVenda, adminId, isoAgo(530));
addMember.run(depSuporte, agent1Id, isoAgo(530));

const chWa = newId("chn");
const chIg = newId("chn");
const chMs = newId("chn");
const chWeb = newId("chn");
const insertCh = db.prepare(
  `INSERT INTO channels (id, company_id, type, name, external_id, default_department_id, active, created_at)
   VALUES (?, ?, ?, ?, ?, ?, 1, ?)`,
);
insertCh.run(
  chWa,
  companyId,
  "whatsapp",
  "WhatsApp Principal",
  "demo-wa-1001",
  depComercial,
  isoAgo(520),
);
insertCh.run(
  chIg,
  companyId,
  "instagram",
  "Instagram @atlas.op",
  "demo-ig-2001",
  depVenda,
  isoAgo(518),
);
insertCh.run(
  chMs,
  companyId,
  "messenger",
  "Messenger Pagina",
  "demo-ms-3001",
  depComercial,
  isoAgo(516),
);
insertCh.run(
  chWeb,
  companyId,
  "webchat",
  "Chat do Site",
  "atlas-operacoes",
  depSuporte,
  isoAgo(514),
);

const stages = ["Novo contato", "Qualificacao", "Proposta", "Negociacao"];
const stageIds: string[] = [];
stages.forEach((st, idx) => {
  const sid = newId("stg");
  stageIds.push(sid);
  db.prepare(
    `INSERT INTO pipeline_stages (id, company_id, name, position, archived, created_at)
     VALUES (?, ?, ?, ?, 0, ?)`,
  ).run(sid, companyId, st, idx, isoAgo(510));
});

const c1 = ingestInboundEvent(
  db,
  companyId,
  { id: chWa, type: "whatsapp", default_department_id: depComercial },
  {
    channelType: "whatsapp",
    channelExternalId: "demo-wa-1001",
    senderExternalId: "5511991112233",
    senderName: "Henrique Almeida",
    senderPhone: "5511991112233",
    senderEmail: "henrique@almeida.example",
    messageExternalId: "demo-wamid-01",
    body: "Ola, precisamos conectar 3 linhas de atendimento para a equipe comercial.",
  },
);

if (c1.conversationId) {
  db.prepare(
    `INSERT INTO messages (id, company_id, conversation_id, direction, sender_type, sender_user_id, body, delivery_status, created_at)
     VALUES (?, ?, ?, 'outbound', 'agent', ?, 'Bom dia, Henrique. A integracao leva poucos minutos; qual o volume diario estimado?', 'sent', ?)`,
  ).run(newId("msg"), companyId, c1.conversationId, agent1Id, isoAgo(22));
  db.prepare(
    `UPDATE conversations SET
       created_at = ?, first_response_at = ?, sla_due_at = ?,
       last_message_at = ?, last_message_preview = ?,
       tags_json = '["empresa","prioritario"]'
     WHERE id = ?`,
  ).run(
    isoAgo(30),
    isoAgo(22),
    isoAgo(15),
    isoAgo(22),
    "Bom dia, Henrique. A integracao leva poucos minutos; qual o volume diario estimado?",
    c1.conversationId,
  );
  db.prepare(
    `UPDATE messages SET created_at = ? WHERE conversation_id = ? AND direction = 'inbound'`,
  ).run(isoAgo(30), c1.conversationId);
  db.prepare(
    `INSERT INTO deals (id, company_id, conversation_id, contact_id, stage_id, title, value_cents, probability, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'Implantacao Atlas — 3 filas', 1480000, 70, 'open', ?, ?)`,
  ).run(
    newId("dl"),
    companyId,
    c1.conversationId,
    c1.contactId!,
    stageIds[2],
    isoAgo(20),
    isoAgo(10),
  );
  db.prepare(
    `INSERT INTO tasks (id, company_id, conversation_id, contact_id, assigned_user_id, title, notes, due_at, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'Enviar proposta tecnica atualizada', 'Incluir SLA de 15 min para Comercial', ?, 'open', ?, ?)`,
  ).run(
    newId("tsk"),
    companyId,
    c1.conversationId,
    c1.contactId!,
    agent1Id,
    new Date(now.getTime() + 4 * 3600_000).toISOString(),
    isoAgo(15),
    isoAgo(15),
  );
}

const c2 = ingestInboundEvent(
  db,
  companyId,
  { id: chIg, type: "instagram", default_department_id: depVenda },
  {
    channelType: "instagram",
    channelExternalId: "demo-ig-2001",
    senderExternalId: "ig_user_774",
    senderName: "Leticia Bastos",
    senderHandle: "@leticia.bastos",
    messageExternalId: "demo-igmid-02",
    body: "Vi o anuncio sobre roteamento por departamento. Como funciona para 2 times de venda?",
  },
);

if (c2.conversationId) {
  db.prepare(
    `INSERT INTO messages (id, company_id, conversation_id, direction, sender_type, sender_user_id, body, delivery_status, created_at)
     VALUES (?, ?, ?, 'outbound', 'agent', ?, 'Funciona assim: cada departamento recebe com capacidade propria e o card nasce no funil.', 'sent', ?)`,
  ).run(newId("msg"), companyId, c2.conversationId, agent2Id, isoAgo(29));
  db.prepare(
    `UPDATE conversations SET created_at = ?, first_response_at = ?, sla_due_at = ?,
       last_message_at = ?, last_message_preview = ?
     WHERE id = ?`,
  ).run(
    isoAgo(35),
    isoAgo(29),
    isoAgo(25),
    isoAgo(29),
    "Funciona assim: cada departamento recebe com capacidade propria e o card nasce no funil.",
    c2.conversationId,
  );
  db.prepare(
    `UPDATE messages SET created_at = ? WHERE conversation_id = ? AND direction = 'inbound'`,
  ).run(isoAgo(35), c2.conversationId);
  db.prepare(
    `INSERT INTO deals (id, company_id, conversation_id, contact_id, stage_id, title, value_cents, probability, status, closed_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'Expansao 2 departamentos de venda', 890000, 100, 'won', ?, ?, ?)`,
  ).run(
    newId("dl"),
    companyId,
    c2.conversationId,
    c2.contactId!,
    stageIds[3],
    isoAgo(5),
    isoAgo(40),
    isoAgo(5),
  );
}

const c3 = ingestInboundEvent(
  db,
  companyId,
  { id: chMs, type: "messenger", default_department_id: depComercial },
  {
    channelType: "messenger",
    channelExternalId: "demo-ms-3001",
    senderExternalId: "ms_user_881",
    senderName: "Diego Vasconcelos",
    messageExternalId: "demo-msmid-03",
    body: "Consigo exportar o historico mensal em CSV e JSON?",
  },
);

if (c3.conversationId) {
  db.prepare(
    `INSERT INTO messages (id, company_id, conversation_id, direction, sender_type, sender_user_id, body, delivery_status, created_at)
     VALUES (?, ?, ?, 'outbound', 'agent', ?, 'Sim: relatorios exportam CSV com formulas neutralizadas e backup JSON completo.', 'sent', ?)`,
  ).run(newId("msg"), companyId, c3.conversationId, supId, isoAgo(15));
  db.prepare(
    `UPDATE conversations SET created_at = ?, first_response_at = ?, sla_due_at = ?,
       last_message_at = ?, last_message_preview = ?
     WHERE id = ?`,
  ).run(
    isoAgo(40),
    isoAgo(15),
    isoAgo(25),
    isoAgo(15),
    "Sim: relatorios exportam CSV com formulas neutralizadas e backup JSON completo.",
    c3.conversationId,
  );
  db.prepare(
    `UPDATE messages SET created_at = ? WHERE conversation_id = ? AND direction = 'inbound'`,
  ).run(isoAgo(40), c3.conversationId);
}

const c4 = ingestInboundEvent(
  db,
  companyId,
  { id: chWeb, type: "webchat", default_department_id: depSuporte },
  {
    channelType: "webchat",
    channelExternalId: "atlas-operacoes",
    senderExternalId: "vis_9910",
    senderName: "Fernanda Melo",
    senderEmail: "fernanda@melo.example",
    messageExternalId: null,
    body: "Preciso ajustar o horario de SLA do departamento de suporte.",
  },
);

if (c4.conversationId) {
  db.prepare(
    `INSERT INTO messages (id, company_id, conversation_id, direction, sender_type, sender_user_id, body, delivery_status, created_at)
     VALUES (?, ?, ?, 'outbound', 'agent', ?, 'Claro. O ajuste fica em Canais > departamento de suporte; aplicamos a partir da proxima conversa.', 'sent', ?)`,
  ).run(newId("msg"), companyId, c4.conversationId, agent1Id, isoAgo(8));
  db.prepare(
    `UPDATE conversations SET created_at = ?, first_response_at = ?, sla_due_at = ?,
       last_message_at = ?, last_message_preview = ?
     WHERE id = ?`,
  ).run(
    isoAgo(12),
    isoAgo(8),
    new Date(now.getTime() + 8 * 60_000).toISOString(),
    isoAgo(8),
    "Claro. O ajuste fica em Canais > departamento de suporte; aplicamos a partir da proxima conversa.",
    c4.conversationId,
  );
  db.prepare(
    `UPDATE messages SET created_at = ? WHERE conversation_id = ? AND direction = 'inbound'`,
  ).run(isoAgo(12), c4.conversationId);
}

db.prepare(
  `INSERT INTO canned_responses (id, company_id, shortcut, title, body, department_id, created_at)
   VALUES (?, ?, 'boasvindas', 'Boas-vindas padrao', 'Ola! Atendimento recebido. Em instantes um especialista dara sequencia.', ?, ?)`,
).run(newId("can"), companyId, depComercial, isoAgo(300));
db.prepare(
  `INSERT INTO canned_responses (id, company_id, shortcut, title, body, department_id, created_at)
   VALUES (?, ?, 'proposta', 'Envio de proposta', 'A proposta foi preparada com os detalhes de departamentos e canais. Pode confirmar o melhor e-mail?', ?, ?)`,
).run(newId("can"), companyId, depVenda, isoAgo(290));

console.log("Seed demo criado com sucesso.");
console.log("Login admin: marina@atlas.example / ostiva123");
console.log("Chat web publico: /chat/atlas-operacoes");
