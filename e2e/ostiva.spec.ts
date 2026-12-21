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

/** Largura de cada pontuação do texto, em fração do corpo da fonte (pega tabular-nums/mono em ponto e vírgula). */
async function maxPunctuationRatio(page: Page, selector: string) {
  return page.evaluate((sel) => {
    const roots = Array.from(document.querySelectorAll(sel));
    if (roots.length === 0) return Number.POSITIVE_INFINITY;
    let widest = 0;
    for (const root of roots) {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const text = node.textContent ?? "";
        const size = parseFloat(getComputedStyle(node.parentElement as Element).fontSize);
        for (let i = 0; i < text.length; i += 1) {
          if (!/[.,]/.test(text[i])) continue;
          const range = document.createRange();
          range.setStart(node, i);
          range.setEnd(node, i + 1);
          widest = Math.max(widest, range.getBoundingClientRect().width / size);
        }
      }
    }
    return widest;
  }, selector);
}

test.describe("Ostiva E2E", () => {
  test("landing 1440/390, i18n pt-BR/EN/ES, and prefers-reduced-motion", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    await expect(page.locator("h1")).toContainText("Todos os canais entram em uma fila");
    await assertNoHorizontalOverflow(page);
    await assertNoNativeControls(page);

    // Ortografia e tipografia: acento visível, pontuação colada, números sem espaçamento interno.
    const headline = (await page.locator("h1").innerText()).replace(/\s+/g, " ");
    expect(headline).not.toMatch(/\s[.,;:!?]/);
    await expect(page.locator(".landing-eyebrow")).toContainText("OPERAÇÃO");
    await expect(page.locator("main")).toContainText("Dados de exemplo");
    await expect(page.locator("main")).toContainText("Cotação para 3 filas comerciais");
    await expect(page.locator("main")).toContainText("Núcleo Ostiva");
    expect(await maxPunctuationRatio(page, "h1")).toBeLessThan(0.4);
    expect(await maxPunctuationRatio(page, ".sample-metrics")).toBeLessThan(0.4);
    expect(await maxPunctuationRatio(page, ".sample-pipeline")).toBeLessThan(0.4);

    // Switch to EN
    await page.getByTestId("lang-en").click();
    await expect(page.locator("h1")).toContainText("Every channel enters one queue");
    const mainEn = page.locator("main");
    await expect(mainEn).toContainText("Inbound channels");
    await expect(mainEn).toContainText("Quote for 3 sales queues");
    await expect(mainEn).toContainText("Qualification");
    await expect(mainEn).toContainText("Least load");
    await expect(mainEn).toContainText("Web chat");
    for (const ptLabel of [
      "Canais de entrada",
      "Atribuído",
      "Cotação para",
      "Qualificação",
      "Menor carga",
      "Dados de exemplo",
      "Comercial",
      "Suporte",
      "Ganho",
    ]) {
      await expect(mainEn).not.toContainText(ptLabel);
    }

    // Switch to ES
    await page.getByTestId("lang-es").click();
    await expect(page.locator("h1")).toContainText("Todos los canales entran en una cola");
    const mainEs = page.locator("main");
    await expect(mainEs).toContainText("Cotización para 3 colas comerciales");
    await expect(mainEs).toContainText("Calificación");
    await expect(mainEs).toContainText("Soporte");
    for (const ptLabel of ["Cotação para", "Qualificação", "Atribuído", "Fechamento", "Ganho"]) {
      await expect(mainEs).not.toContainText(ptLabel);
    }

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

    // Rail colapsado: tooltip próprio (sem title= nativo), abre em hover e fecha com Esc
    await page.getByTestId("rail-toggle").click();
    const navInbox = page.getByTestId("nav-inbox");
    await expect(navInbox).not.toHaveAttribute("title");
    await navInbox.hover();
    await expect(page.locator(".tooltip-bubble")).toContainText("Inbox");
    await page.keyboard.press("Escape");
    await expect(page.locator(".tooltip-bubble")).toHaveCount(0);
    await page.getByTestId("rail-toggle").click();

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

    await page.getByTestId("inbox-composer").fill("Olá Cliente, proposta em andamento.");
    await page.getByTestId("inbox-send-btn").click();
    await expect(page.getByText("Olá Cliente, proposta em andamento.").first()).toBeVisible();

    // Visitor webchat receives agent reply via polling
    await expect(webchatPage.getByText("Olá Cliente, proposta em andamento.")).toBeVisible({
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
    await page.getByTestId("deal-title-input").fill("Negócio E2E 2 equipes");
    await page.getByTestId("deal-save-btn").click();
    await expect(page.getByText("Negócio E2E 2 equipes")).toBeVisible();

    // Tasks: create task
    await page.getByTestId("nav-tasks").click();
    await page.getByTestId("tasks-new-btn").click();
    await page.getByTestId("task-title-input").fill("Ligar para confirmar proposta");
    await page.getByTestId("task-save-btn").click();
    await expect(page.getByText("Ligar para confirmar proposta")).toBeVisible();

    // Reports: verify metrics render
    await expect(page.getByTestId("nav-reports")).toContainText("Relatórios");
    await page.getByTestId("nav-reports").click();
    await expect(page.getByText("Relatórios de operação")).toBeVisible();
    expect(await maxPunctuationRatio(page, ".metric-val")).toBeLessThan(0.4);
    await assertNoNativeControls(page);

    // Mobile 390 check on authenticated app
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: "Inbox" }).click();
    await assertNoHorizontalOverflow(page);

    // Navegação (mobile bottom nav) sem contador numérico: número vive na tela do domínio
    const mobileNavText = await page.locator(".mobile-nav").innerText();
    expect(mobileNavText).not.toMatch(/\d/);
  });

  test("ecosystem integrations: well-known, configure Nuncia sandbox, honest failed test, pause/resume, guided empty log, mobile 390", async ({
    page,
    request,
  }) => {
    // 1. Public discovery manifest without auth
    const wkRes = await request.get("/.well-known/ecossistema.json");
    expect(wkRes.status()).toBe(200);
    const wkJson = (await wkRes.json()) as Record<string, unknown>;
    expect(wkJson.name).toBe("ostiva");
    expect(wkJson.contract_version).toBe(1);
    expect(wkJson.emits).toContain("lead.ganho");

    // 2. Register fresh admin
    const suffix = Date.now().toString().slice(-6);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/register");
    await page.getByTestId("auth-company").fill(`Empresa Eco ${suffix}`);
    await page.getByTestId("auth-name").fill("Admin Eco");
    await page.getByTestId("auth-email").fill(`eco.${suffix}@e2e.example`);
    await page.getByTestId("auth-password").fill("Password123!");
    await page.getByTestId("auth-submit").click();
    await expect(page.getByTestId("nav-integrations")).toBeVisible();

    // 3. Navigate to Integrations & verify zero native controls
    await page.getByTestId("nav-integrations").click();
    await expect(page.getByRole("heading", { name: "Integrações do ecossistema" })).toBeVisible();
    await assertNoNativeControls(page);

    // 4. Configure Nuncia sandbox via custom modal
    const fakeKey = "nun_e2e_local_key_4321";
    await page.getByTestId("integration-connect-sandbox").click();
    await assertNoNativeControls(page);
    await page.getByTestId("integration-baseurl-input").fill("http://127.0.0.1:49999");
    await page.getByTestId("integration-apikey-input").fill(fakeKey);
    await page.getByTestId("integration-save-btn").click();

    // One-time callback secret modal
    await expect(page.getByTestId("integration-generated-secret")).toContainText("whsec_");
    await page.getByTestId("integration-secret-close-btn").click();

    // Mask shows only last4, never raw key
    await expect(page.getByTestId("integration-key-mask-sandbox")).toContainText("••••4321");
    await expect(page.locator("main")).not.toContainText(fakeKey);

    // 5. Honest failed connection test (port 49999 is closed)
    await page.getByTestId("integration-test-btn-sandbox").click();
    await expect(page.getByTestId("integration-test-result-sandbox")).toContainText(
      "Falha no teste",
      { timeout: 15000 },
    );

    // 6. Pause and resume via inline confirmation control
    await page.getByRole("button", { name: "Pausar" }).click();
    await page.getByRole("button", { name: "Confirmar pausa" }).click();
    await expect(page.getByTestId("integration-status-sandbox")).toContainText("Pausada");

    await page.getByRole("button", { name: "Retomar" }).click();
    await page.getByRole("button", { name: "Confirmar retomada" }).click();
    await expect(page.getByTestId("integration-status-sandbox")).toContainText("Ativa");

    // 7. Guided empty log & empty module keys state
    await expect(page.getByTestId("integrations-publications-log")).toContainText(
      "Nenhuma publicação registrada",
    );
    await expect(page.getByTestId("module-keys-empty")).toContainText(
      "Nenhuma chave de módulo criada",
    );

    // 8. Create module API key via custom modal & verify one-time display modal + revoke
    await page.getByTestId("module-key-create-btn").click();
    await assertNoNativeControls(page);
    await page.getByTestId("module-key-name-input").fill("Casca E2E Sandbox");
    await page.getByTestId("module-key-save-btn").click();

    await expect(page.getByTestId("module-key-generated-value")).toContainText("ostmod_");
    const generatedKey = (await page.getByTestId("module-key-generated-value").innerText()).trim();
    const keyLast4 = generatedKey.slice(-4);
    await page.getByTestId("module-key-once-close-btn").click();

    // Table shows only masked suffix, never the full key
    await expect(page.getByTestId("module-keys-table")).toContainText("Casca E2E Sandbox");
    await expect(page.getByTestId("module-keys-table")).toContainText(`ostmod_••••${keyLast4}`);
    await expect(page.locator("main")).not.toContainText(generatedKey);

    // Revoke via inline confirmation (no native confirm)
    await page.getByRole("button", { name: "Revogar" }).click();
    await page.getByRole("button", { name: "Confirmar revogação" }).click();
    await expect(page.getByTestId("module-keys-table")).toContainText("Revogada");

    // 9. Mobile 390 without horizontal overflow or native controls
    await page.setViewportSize({ width: 390, height: 844 });
    await assertNoHorizontalOverflow(page);
    await assertNoNativeControls(page);
  });
});
