import { defineConfig } from "@playwright/test";

// Porta incomum dedicada a este projeto para evitar conflito com outras
// sessões/execuções que usam as portas padrão (4173/4179/3000).
const PORT = 43173;

export default defineConfig({
  testDir: "./e2e",
  timeout: 45000,
  // Teto absoluto para a suíte inteira: se algo pendurar, falha em vez de rodar para sempre.
  globalTimeout: 300000,
  workers: 1,
  retries: 0,
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: "retain-on-failure",
  },
  webServer: {
    // Chave AES-256-GCM exclusiva para execução local do E2E (não é credencial real).
    command: `PORT=${PORT} DATABASE_PATH=./data/e2e.db UPLOADS_DIR=./data/e2e-uploads NODE_ENV=test INTEGRATIONS_ENCRYPTION_KEY=b3N0aXZhLWUyZS10ZXN0LWtleS0zMi1ieXRlcy0wMDE= node dist/server/index.js`,
    url: `http://127.0.0.1:${PORT}/api/health`,
    reuseExistingServer: false,
    timeout: 30000,
    stdout: "pipe",
    stderr: "pipe",
  },
});
