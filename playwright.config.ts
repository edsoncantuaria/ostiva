import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  timeout: 45000,
  retries: 0,
  use: {
    baseURL: "http://127.0.0.1:4173",
    trace: "retain-on-failure",
  },
  webServer: {
    command:
      "PORT=4173 DATABASE_PATH=./data/e2e.db UPLOADS_DIR=./data/e2e-uploads NODE_ENV=test node dist/server/index.js",
    url: "http://127.0.0.1:4173/api/health",
    reuseExistingServer: false,
    timeout: 20000,
  },
});
