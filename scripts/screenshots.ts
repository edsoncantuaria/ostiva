import fs from "node:fs";
import path from "node:path";
import { execSync, spawn } from "node:child_process";
import { chromium } from "@playwright/test";

// Porta incomum dedicada (evita conflito com outras sessões nas portas padrão).
const PORT = 43179;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const DB_PATH = "./data/screenshots.db";
const CAPTURAS_DIR = path.resolve("capturas");
const DOCS_SHOTS_DIR = path.resolve("docs/screenshots");

async function waitForHealth(url: string, timeoutMs = 15000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error("Servidor de capturas não respondeu no tempo limite");
}

async function main() {
  fs.mkdirSync(CAPTURAS_DIR, { recursive: true });
  fs.mkdirSync(DOCS_SHOTS_DIR, { recursive: true });

  // Seed fresh demo DB (non-production, no Meta env)
  execSync(`DATABASE_PATH=${DB_PATH} npx tsx scripts/seed-demo.ts --reset`, {
    stdio: "inherit",
    env: {
      ...process.env,
      NODE_ENV: "development",
      META_ACCESS_TOKEN: "",
      META_APP_SECRET: "",
      META_VERIFY_TOKEN: "",
    },
  });

  const server = spawn("node", ["dist/server/index.js"], {
    env: {
      ...process.env,
      PORT: String(PORT),
      DATABASE_PATH: DB_PATH,
      UPLOADS_DIR: "./data/screenshots-uploads",
      NODE_ENV: "development",
      // Chave local exclusiva para renderização limpa das capturas de demonstração
      INTEGRATIONS_ENCRYPTION_KEY: "b3N0aXZhLWRlbW8tc2hvdHMta2V5LTMyLWJ5dGVzMDA=",
    },
    stdio: "pipe",
  });

  try {
    await waitForHealth(`${BASE_URL}/api/health`);
    const browser = await chromium.launch();

    // 1. Landing 1440
    const ctx1440 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx1440.newPage();
    await page.goto(`${BASE_URL}/`, { waitUntil: "networkidle" });
    await page.waitForTimeout(450);
    await page.screenshot({
      path: path.join(CAPTURAS_DIR, "landing-inicial-1440.png"),
      fullPage: true,
    });
    await page.screenshot({ path: path.join(DOCS_SHOTS_DIR, "landing-1440.png"), fullPage: false });

    // OG image (1200x630) from landing hero
    await page.setViewportSize({ width: 1200, height: 630 });
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.resolve("public/og.png"), fullPage: false });

    // 2. Landing 390
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(CAPTURAS_DIR, "landing-390.png"), fullPage: true });

    // 3. Login into seeded demo workspace (1440)
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${BASE_URL}/login`, { waitUntil: "networkidle" });
    await page.getByTestId("auth-email").fill("marina@atlas.example");
    await page.getByTestId("auth-password").fill("ostiva123");
    await page.getByTestId("auth-submit").click();
    await page.waitForSelector('[data-testid^="conv-item-"]', { timeout: 10000 });
    await page.locator('[data-testid^="conv-item-"]').first().click();
    await page.waitForTimeout(350);

    await page.screenshot({ path: path.join(CAPTURAS_DIR, "sistema-1440.png"), fullPage: false });
    await page.screenshot({ path: path.join(DOCS_SHOTS_DIR, "inbox-1440.png"), fullPage: false });

    // 4. Pipeline 1440
    await page.getByTestId("nav-pipeline").click();
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(CAPTURAS_DIR, "pipeline-1440.png"), fullPage: false });
    await page.screenshot({
      path: path.join(DOCS_SHOTS_DIR, "pipeline-1440.png"),
      fullPage: false,
    });

    // 5. Reports 1440
    await page.getByTestId("nav-reports").click();
    await page.waitForTimeout(300);
    await page.screenshot({
      path: path.join(CAPTURAS_DIR, "relatorios-1440.png"),
      fullPage: false,
    });
    await page.screenshot({
      path: path.join(DOCS_SHOTS_DIR, "relatorios-1440.png"),
      fullPage: false,
    });

    // 6. Integrations 1440 & 390
    await page.getByTestId("nav-integrations").click();
    await page.waitForTimeout(300);
    await page.screenshot({
      path: path.join(CAPTURAS_DIR, "integracoes-1440.png"),
      fullPage: false,
    });
    await page.screenshot({
      path: path.join(DOCS_SHOTS_DIR, "integracoes-1440.png"),
      fullPage: false,
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(250);
    await page.screenshot({
      path: path.join(CAPTURAS_DIR, "integracoes-390.png"),
      fullPage: false,
    });

    // 7. System Mobile 390
    await page.getByRole("button", { name: "Inbox" }).click();
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(CAPTURAS_DIR, "sistema-390.png"), fullPage: false });
    await page.screenshot({ path: path.join(DOCS_SHOTS_DIR, "mobile-390.png"), fullPage: false });

    await browser.close();
    console.log("Capturas geradas em capturas/, docs/screenshots/ e public/og.png");
  } finally {
    server.kill("SIGTERM");
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
