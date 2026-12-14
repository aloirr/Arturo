import { expect, test } from "@playwright/test";
const url = "http://127.0.0.1:3491/";
test.beforeEach(async ({ page }) => {
  page.on("pageerror", (e) => {
    throw e;
  });
  page.on("request", (r) => expect(r.url().startsWith(url)).toBeTruthy());
  await page.goto(url);
  await page.evaluate(() => document.fonts.ready);
});
for (const width of [360, 390, 768, 1024, 1366, 1920]) {
  test(`layout ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: width <= 390 ? 844 : 900 });
    await expect(page.getByRole("heading", { name: "Visão geral" })).toBeVisible();
    await expect(page.locator(".quota")).toHaveCount(3);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
    await page.screenshot({ path: `test-results/arturo-${width}.png`, fullPage: true });
    await page.getByLabel("Alternar tema").click();
    await expect(page.locator(".dark")).toBeVisible();
    await expect(page.locator(".quota").first()).toHaveCSS("background-color", "rgb(22, 31, 48)");
    if (width === 1366)
      await page.screenshot({
        path: "test-results/noite.png",
        fullPage: true,
        animations: "disabled",
      });
  });
}
test("equipe, nome do anexo, pausa, retomada e histórico", async ({ page }) => {
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await button("Executar").click();
  await expect(page.getByRole("alert")).toBeVisible();
  await button("Editar fluxo").click();
  await page.getByRole("combobox", { name: "Planejamento", exact: true }).selectOption("Gemini");
  await button("Salvar equipe").click();
  await expect(page.locator(".flow li").first()).toContainText("Gemini");
  await page.getByLabel("Descrição da tarefa").fill("Analisar relatório");
  await page.locator("input[type=file]").setInputFiles({
    name: "teste.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("NÃO EXIBIR"),
  });
  await button("Executar").click();
  await button("Pausar").click();
  await expect(page.locator(".badge")).toHaveText("Em pausa");
  await button("Continuar").click();
  await expect(page.locator("progress")).not.toHaveAttribute("value", "0");
  await button("Pausar").click();
  await button("Ver histórico").click();
  await expect(page.locator(".item")).toHaveCount(2);
  await button("Arquivos").click();
  await expect(page.locator("main")).toContainText("teste.txt");
  await expect(page.locator("body")).not.toContainText("NÃO EXIBIR");
  await page.reload();
  await expect(page.locator(".taskname")).toContainText("Dashboard financeiro");
});
test("projeto, escolha manual, custo e navegação móvel", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const click = (name: string) => page.getByRole("button", { name, exact: true }).click();
  await click("Selecionar projeto");
  await click("Novo projeto");
  await page.getByLabel("Nome do projeto").fill("Arturo Testes");
  await click("Criar projeto");
  await click("Equipe de agentes");
  await page.getByRole("button", { name: /Manual/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Claude" }).click();
  await expect(page.locator(".flow .Claude")).toHaveCount(3);
  await page.getByLabel("Descrição da tarefa").fill("Tarefa local");
  await click("Executar");
  await expect(page.locator(".taskname")).toContainText("Arturo Testes");
  await click("Abrir menu");
  await click("Configurações");
  await click("Somente assinaturas existentes");
  await expect(page.getByRole("dialog")).toContainText("R$ 0,00");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
test("navegação, preferências e finalização", async ({ page }) => {
  for (const title of [
    "Agentes",
    "Equipes",
    "Projetos",
    "Histórico",
    "Arquivos",
    "Memória",
    "Automações",
    "Visão geral",
  ]) {
    await page.getByRole("button", { name: title, exact: true }).click();
    await expect(page.locator("h1")).toHaveText(title);
  }
  await page.getByRole("switch", { name: "Troca automática" }).click();
  await expect(page.getByRole("switch", { name: "Troca automática" })).not.toBeChecked();
  await page.clock.install();
  await page.getByLabel("Continuar").click();
  await page.clock.runFor(10000);
  await expect(page.locator("progress")).toHaveAttribute("value", "100");
  await expect(page.locator(".finished")).toHaveCount(3);
});
