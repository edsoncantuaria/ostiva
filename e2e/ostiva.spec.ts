import { test, expect, type Page } from "@playwright/test";

async function assertNoNativeControls(page: Page) {
  const count = await page.evaluate(() => {
    const selectors = [
      "select",
      'input[type="date"]',
      'input[type="datetime-local"]',
      'input[type="checkbox"]',
      'input[type="radio"]',
    ];
    let bad = 0;
    for (const sel of selectors) {
      document.querySelectorAll(sel).forEach((el) => {
        const style = window.getComputedStyle(el);
        if (style.display !== "none" && style.visibility !== "hidden") bad += 1;
      });
    }
    document.querySelectorAll('input[type="file"]').forEach((el) => {
      const style = window.getComputedStyle(el);
      if (style.display !== "none" && style.visibility !== "hidden") bad += 1;
    });
    return bad;
  });
  expect(count).toBe(0);
}

async function assertNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(2);
}

test.describe("Ostiva E2E", () => {
  test("landing 1440/390, i18n pt-BR/EN/ES, and prefers-reduced-motion", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    await expect(page.locator("h1")).toContainText("Todos os canais entram em uma fila");
    await assertNoHorizontalOverflow(page);
    await assertNoNativeControls(page);

    // Switch to EN
    await page.getByTestId("lang-en").click();
    await expect(page.locator("h1")).toContainText("Every channel enters one queue");

    // Switch to ES
    await page.getByTestId("lang-es").click();
    await expect(page.locator("h1")).toContainText("Todos los canales entran en una cola");

    // Back to pt-BR
    await page.getByTestId("lang-pt-BR").click();
    await expect(page.locator("h1")).toContainText("Todos os canais entram em uma fila");

    // Reduced motion
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(page.locator(".routing-board")).toBeVisible();

    // Mobile 390
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.locator("h1")).toBeVisible();
    await assertNoHorizontalOverflow(page);
  });

  test("full operational flow: register -> onboarding -> webchat -> inbox reply/transfer -> pipeline -> task -> report -> mobile 390", async ({
    page,
    context,
  }) => {
    const suffix = Date.now().toString().slice(-6);
    const email = `admin.${suffix}@e2e.example`;

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/register");
    await page.getByTestId("auth-company").fill(`Empresa E2E ${suffix}`);
    await page.getByTestId("auth-name").fill("Admin E2E");
    await page.getByTestId("auth-email").fill(email);
    await page.getByTestId("auth-password").fill("Password123!");
    await page.getByTestId("auth-submit").click();

    // Lands in Inbox with onboarding checklist
    await expect(page.getByTestId("onboarding-banner")).toBeVisible();
    await assertNoNativeControls(page);

    // Create 2 departments in Team
    await page.getByTestId("nav-team").click();
    await page.getByTestId("team-new-dept-btn").click();
    await page.getByTestId("dept-name-input").fill("Comercial");
    await page.getByTestId("dept-save-btn").click();
    await expect(page.getByText("Comercial")).toBeVisible();

    await page.getByTestId("team-new-dept-btn").click();
    await page.getByTestId("dept-name-input").fill("Venda");
    await page.getByTestId("dept-save-btn").click();
    await expect(page.getByText("Venda")).toBeVisible();

    // Connect Webchat channel in Channels
    await page.getByTestId("nav-channels").click();
    await page.getByTestId("channels-new-btn").click();
    await page.getByTestId("channel-name-input").fill("Chat Site");
    await page.getByTestId("channel-save-btn").click();
    await expect(page.getByText("Chat Site")).toBeVisible();

    // Read company slug from Settings
    await page.getByTestId("nav-settings").click();
    const slug = await page.locator("input[readonly]").inputValue();
    expect(slug).toContain("empresa-e2e");

    // Open public Webchat in second tab and send visitor message
    const webchatPage = await context.newPage();
    await webchatPage.goto(`/chat/${slug}`);
    await webchatPage.getByTestId("webchat-name").fill("Cliente Web E2E");
    await webchatPage.getByTestId("webchat-email").fill("cliente@web.example");
    await webchatPage.getByTestId("webchat-message").fill("Preciso de proposta para 2 equipes.");
    await webchatPage.getByTestId("webchat-send").click();
    await expect(webchatPage.getByText("Preciso de proposta para 2 equipes.")).toBeVisible();

    // Back to Inbox: see conversation, open it, reply
    await page.getByTestId("nav-inbox").click();
    await expect(page.getByText("Cliente Web E2E").first()).toBeVisible({ timeout: 10000 });
    await page.locator('[data-testid^="conv-item-"]').first().click();

    await page.getByTestId("inbox-composer").fill("Ola Cliente, proposta em andamento.");
    await page.getByTestId("inbox-send-btn").click();
    await expect(page.getByText("Ola Cliente, proposta em andamento.").first()).toBeVisible();

    // Visitor webchat receives agent reply via polling
    await expect(webchatPage.getByText("Ola Cliente, proposta em andamento.")).toBeVisible({
      timeout: 10000,
    });
    await webchatPage.close();

    // Transfer conversation to Venda
    await page.getByTestId("inbox-transfer-btn").click();
    await page.getByTestId("transfer-dept-select").click();
    await page.getByRole("option", { name: "Venda" }).click();
    await page.getByTestId("transfer-reason-input").fill("Proposta final");
    await page.getByTestId("transfer-confirm-btn").click();
    await expect(page.getByText(/Proposta final/)).toBeVisible();

    // Pipeline: create deal
    await page.getByTestId("nav-pipeline").click();
    await page.getByTestId("pipeline-new-deal-btn").click();
    await page.getByTestId("deal-title-input").fill("Negocio E2E 2 equipes");
    await page.getByTestId("deal-save-btn").click();
    await expect(page.getByText("Negocio E2E 2 equipes")).toBeVisible();

    // Tasks: create task
    await page.getByTestId("nav-tasks").click();
    await page.getByTestId("tasks-new-btn").click();
    await page.getByTestId("task-title-input").fill("Ligar para confirmar proposta");
    await page.getByTestId("task-save-btn").click();
    await expect(page.getByText("Ligar para confirmar proposta")).toBeVisible();

    // Reports: verify metrics render
    await page.getByTestId("nav-reports").click();
    await expect(page.getByText("Relatorios de operacao")).toBeVisible();
    await assertNoNativeControls(page);

    // Mobile 390 check on authenticated app
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: "Inbox" }).click();
    await assertNoHorizontalOverflow(page);
  });
});
