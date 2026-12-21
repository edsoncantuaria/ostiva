import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

export function openDatabase(dbPath: string): DatabaseSync {
  if (dbPath !== ":memory:") {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");
  migrate(db);
  return db;
}

function migrate(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS companies (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      avatar_url TEXT,
      plan_name TEXT NOT NULL DEFAULT 'Operação',
      max_users INTEGER NOT NULL DEFAULT 25,
      max_channels INTEGER NOT NULL DEFAULT 8,
      max_conversations_month INTEGER NOT NULL DEFAULT 2000,
      ai_enabled INTEGER NOT NULL DEFAULT 0,
      ai_handoff_keywords TEXT NOT NULL DEFAULT '["humano","atendente","falar com pessoa","human","agent"]',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('admin','supervisor','agent')),
      active INTEGER NOT NULL DEFAULT 1,
      avatar_url TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS departments (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      routing_strategy TEXT NOT NULL DEFAULT 'round_robin' CHECK (routing_strategy IN ('round_robin','least_load')),
      max_capacity_per_agent INTEGER NOT NULL DEFAULT 10,
      sla_first_response_minutes INTEGER NOT NULL DEFAULT 15,
      business_hours TEXT NOT NULL DEFAULT '08:00-18:00',
      last_assigned_user_id TEXT,
      archived INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS department_members (
      department_id TEXT NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL,
      PRIMARY KEY (department_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS channels (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      type TEXT NOT NULL CHECK (type IN ('whatsapp','instagram','messenger','webchat')),
      name TEXT NOT NULL,
      external_id TEXT NOT NULL,
      default_department_id TEXT REFERENCES departments(id) ON DELETE SET NULL,
      verify_token TEXT,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      UNIQUE (company_id, type, external_id)
    );

    CREATE TABLE IF NOT EXISTS contacts (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      phone TEXT,
      email TEXT,
      avatar_url TEXT,
      tags_json TEXT NOT NULL DEFAULT '[]',
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS contact_identities (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      contact_id TEXT NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
      channel_type TEXT NOT NULL CHECK (channel_type IN ('whatsapp','instagram','messenger','webchat')),
      external_id TEXT NOT NULL,
      handle TEXT,
      created_at TEXT NOT NULL,
      UNIQUE (company_id, channel_type, external_id)
    );

    CREATE TABLE IF NOT EXISTS conversations (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      contact_id TEXT NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
      channel_id TEXT NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
      channel_type TEXT NOT NULL CHECK (channel_type IN ('whatsapp','instagram','messenger','webchat')),
      department_id TEXT REFERENCES departments(id) ON DELETE SET NULL,
      assigned_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','pending','resolved')),
      priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low','normal','high','urgent')),
      tags_json TEXT NOT NULL DEFAULT '[]',
      ai_paused INTEGER NOT NULL DEFAULT 0,
      first_response_at TEXT,
      resolved_at TEXT,
      sla_due_at TEXT,
      last_message_at TEXT NOT NULL,
      last_message_preview TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
      direction TEXT NOT NULL CHECK (direction IN ('inbound','outbound','internal','system')),
      sender_type TEXT NOT NULL CHECK (sender_type IN ('contact','agent','system','ai')),
      sender_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      body TEXT NOT NULL,
      external_id TEXT,
      delivery_status TEXT NOT NULL DEFAULT 'received' CHECK (delivery_status IN ('received','sent','failed','queued')),
      delivery_error TEXT,
      metadata_json TEXT,
      created_at TEXT NOT NULL
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_messages_company_external
      ON messages(company_id, external_id)
      WHERE external_id IS NOT NULL;

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      type TEXT NOT NULL CHECK (type IN ('mention','assignment','transfer')),
      conversation_id TEXT REFERENCES conversations(id) ON DELETE CASCADE,
      message TEXT NOT NULL,
      read_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS canned_responses (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      shortcut TEXT NOT NULL,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      department_id TEXT REFERENCES departments(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS pipeline_stages (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      position INTEGER NOT NULL,
      archived INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS deals (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      conversation_id TEXT REFERENCES conversations(id) ON DELETE SET NULL,
      contact_id TEXT NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
      stage_id TEXT NOT NULL REFERENCES pipeline_stages(id) ON DELETE RESTRICT,
      title TEXT NOT NULL,
      value_cents INTEGER NOT NULL DEFAULT 0,
      probability INTEGER NOT NULL DEFAULT 50,
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','won','lost')),
      loss_reason TEXT,
      closed_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tasks (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      conversation_id TEXT REFERENCES conversations(id) ON DELETE SET NULL,
      contact_id TEXT REFERENCES contacts(id) ON DELETE SET NULL,
      assigned_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      due_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','done','canceled')),
      completed_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS integrations (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      provider TEXT NOT NULL CHECK (provider IN ('nuncia')),
      base_url TEXT NOT NULL,
      environment TEXT NOT NULL CHECK (environment IN ('sandbox','production')),
      api_key_ciphertext TEXT NOT NULL,
      api_key_last4 TEXT NOT NULL,
      callback_secret_ciphertext TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused')),
      last_test_at TEXT,
      last_test_status TEXT,
      last_test_error TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE (company_id, provider, environment)
    );

    CREATE TABLE IF NOT EXISTS integration_publications (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      integration_id TEXT NOT NULL REFERENCES integrations(id) ON DELETE CASCADE,
      deal_id TEXT NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
      contact_id TEXT NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
      conversation_id TEXT REFERENCES conversations(id) ON DELETE SET NULL,
      event_type TEXT NOT NULL,
      event_id TEXT NOT NULL,
      idempotency_key TEXT NOT NULL,
      correlation_id TEXT NOT NULL,
      environment TEXT NOT NULL CHECK (environment IN ('sandbox','production')),
      payload_json TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('queued','published','failed','paused')),
      attempts INTEGER NOT NULL DEFAULT 0,
      last_error TEXT,
      remote_ref TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      published_at TEXT,
      UNIQUE (integration_id, idempotency_key)
    );

    CREATE TABLE IF NOT EXISTS integration_callbacks (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      integration_id TEXT NOT NULL REFERENCES integrations(id) ON DELETE CASCADE,
      publication_id TEXT REFERENCES integration_publications(id) ON DELETE SET NULL,
      deal_id TEXT REFERENCES deals(id) ON DELETE SET NULL,
      contact_id TEXT REFERENCES contacts(id) ON DELETE SET NULL,
      conversation_id TEXT REFERENCES conversations(id) ON DELETE SET NULL,
      webhook_id TEXT NOT NULL,
      event_type TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      received_at TEXT NOT NULL,
      UNIQUE (integration_id, webhook_id)
    );

    CREATE TABLE IF NOT EXISTS module_api_keys (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      environment TEXT NOT NULL CHECK (environment IN ('sandbox','production')),
      key_hash TEXT NOT NULL UNIQUE,
      key_last4 TEXT NOT NULL,
      scope TEXT NOT NULL DEFAULT 'module:read' CHECK (scope IN ('module:read')),
      revoked_at TEXT,
      last_used_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_conversations_company_last ON conversations(company_id, last_message_at DESC);
    CREATE INDEX IF NOT EXISTS idx_messages_conversation ON messages(conversation_id, created_at ASC);
    CREATE INDEX IF NOT EXISTS idx_contacts_company_phone ON contacts(company_id, phone);
    CREATE INDEX IF NOT EXISTS idx_contacts_company_email ON contacts(company_id, email);
    CREATE INDEX IF NOT EXISTS idx_tasks_company_due ON tasks(company_id, due_at ASC);
    CREATE INDEX IF NOT EXISTS idx_deals_company_stage ON deals(company_id, stage_id);
    CREATE INDEX IF NOT EXISTS idx_integrations_company ON integrations(company_id);
    CREATE INDEX IF NOT EXISTS idx_int_pubs_company_created ON integration_publications(company_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_int_pubs_deal ON integration_publications(company_id, deal_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_int_pubs_integration ON integration_publications(integration_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_int_cbs_company_received ON integration_callbacks(company_id, received_at DESC);
    CREATE INDEX IF NOT EXISTS idx_int_cbs_deal ON integration_callbacks(company_id, deal_id, received_at DESC);
    CREATE INDEX IF NOT EXISTS idx_int_cbs_integration ON integration_callbacks(integration_id, received_at DESC);
    CREATE INDEX IF NOT EXISTS idx_module_api_keys_company ON module_api_keys(company_id, created_at DESC);
  `);
}
