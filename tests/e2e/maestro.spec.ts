import { test, expect } from "@playwright/test";
import { makeApp } from "../../apps/api/src/app";
import { personal } from "../../apps/api/src/personal";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { testAccount } from "../support/account";

test("RF-11 configuração, contas distintas, perfis e histórico no modo simulado", async ({
  page,
}) => {
  test.setTimeout(45000);
  const folder = await mkdtemp(join(tmpdir(), "arturo-ui-maestro-"));
  const url = "http://127.0.0.1:3493";
  const first = makeApp(true);
  let app = first;
  try {
    await personal(first, 3493, join(folder, "db"));
    const credentials = testAccount("visitante");
    const reg = await first.inject({
      url: "/v1/register",
      method: "POST",
      headers: { host: "127.0.0.1:3493", origin: url, "x-arturo": "local" },
      payload: credentials,
    });
    expect(reg.statusCode).toBe(200);
    await first.close();
    app = makeApp(true);
    await personal(app, 3493, join(folder, "db"), undefined, {
      username: "visitante",
      enabled: ["Claude", "ChatGPT"],
      check: async (link) => link.provider === "Claude",
    });
    await app.listen({ port: 3493, host: "127.0.0.1" });
    page.on("request", (r) => expect(new URL(r.url()).origin).toBe(url));
    page.on("pageerror", (e) => {
      throw e;
    });
    const button = (name: string) => page.getByRole("button", { name, exact: true });
    await page.goto(url);
    await page.getByLabel("Usuário").fill(credentials.username);
    await page.getByLabel("Senha", { exact: true }).fill(credentials.password);
    await button("Entrar").click();
    await button("Maestro").click();
    await expect(button("Salvar perfil")).toBeDisabled();
    await expect(page.getByRole("heading", { name: "Configuração do Maestro" })).toBeVisible();
    await expect(page.locator(".profileGrid button")).toHaveCount(9);
    await expect(page.locator(".models select")).toHaveCount(8);
    for (const label of ["Pessoal", "Trabalho"]) {
      await button("Adicionar conta").click();
      await page.getByLabel("Apelido da conta").fill(label);
      await button("Cadastrar").click();
      await expect(button(`Verificar ${label}`)).toBeVisible();
    }
    await expect(button("Salvar perfil")).toBeDisabled();
    await page.getByRole("button", { name: "Criação e manutenção de branding" }).click();
    await expect(page.locator(".recommend b").first()).toHaveText("Claude");
    const model = page.getByLabel("Modelo de Claude");
    await model.selectOption("Sonnet 5.5");
    await page.evaluate(() => document.fonts.ready);
    for (const width of [1366, 390, 768, 1920]) {
      await page.setViewportSize({ width, height: width < 500 ? 844 : 910 });
      for (const theme of ["claro", "escuro"]) {
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
          width,
        );
        await page.screenshot({
          path: `test-results/maestro-${width}-${theme}.png`,
          fullPage: true,
          animations: "disabled",
        });
        await page.getByLabel("Alternar tema").click();
      }
    }
    await button("Verificar Trabalho").click();
    await expect(button("Salvar perfil")).toBeEnabled();
    await button("Salvar perfil").click();
    await expect(page.getByRole("status")).toContainText("Perfil salvo");
    await button("Verificar Pessoal").click();
    await expect(page.getByRole("status")).toContainText("Login confirmado");
    await page
      .getByLabel("IA principal", { exact: true })
      .selectOption({ label: "Claude · Pessoal" });
    await button("Consultoria jurídica").click();
    await expect(page.locator(".recommend")).toContainText("advogado");
    await button("Salvar perfil").click();
    await expect(page.getByRole("status")).toContainText("Perfil salvo");
    await page.reload();
    await button("Maestro").click();
    await expect(model).toHaveValue("Sonnet 5.5");
    await expect(button("Consultoria jurídica")).toHaveAttribute("aria-pressed", "true");
    await expect(button("Salvar perfil")).toBeDisabled();
    await button("Visão geral").click();
    await button("Equipe de agentes").click();
    await page.getByRole("button", { name: /Automático/ }).click();
    await expect(page.locator(".flow .Claude")).toHaveCount(3);
    await page.getByLabel("Descrição da tarefa").fill("Preparar checklist");
    await button("Executar").click();
    await button("Pausar").click();
    await button("Histórico").click();
    await page.getByRole("button", { name: /Preparar checklist/ }).click();
    await expect(page.getByRole("dialog")).toContainText("Consultoria jurídica · Sonnet 5.5");
  } finally {
    await app.close();
    await rm(folder, { recursive: true, force: true });
  }
});
