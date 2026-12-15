import { test, expect } from "@playwright/test";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { makeApp } from "../../apps/api/src/app";
import { personal } from "../../apps/api/src/personal";
import { localEngine, type Engine } from "../../apps/api/src/local";
import { testAccount } from "../support/account";

test.use({ locale: "pt-BR" });
test("RF-17 salva o caderno, revisa o resultado, exporta e recupera o histórico", async ({
  page,
}) => {
  test.setTimeout(95000);
  const dir = await mkdtemp(join(tmpdir(), "arturo-estudio-"));
  const url = "http://127.0.0.1:3494";
  let app = makeApp(true);
  const { username, password } = testAccount("visitante");
  try {
    await personal(app, 3494, join(dir, "db"));
    const created = await app.inject({
      method: "POST",
      url: "/v1/register",
      headers: { host: "127.0.0.1:3494", origin: url, "x-arturo": "local" },
      payload: { username, password },
    });
    expect(created.statusCode).toBe(200);
    await app.close();
    app = makeApp(true);
    const fixture: Engine = {
      name: "Modelo de teste",
      async generate(_, emit) {
        emit("13 + 8 = 21");
      },
    };
    const engine = process.env.ARTURO_TEST_ENGINE
      ? await localEngine(process.env.ARTURO_TEST_ENGINE)
      : fixture;
    if (!engine) throw Error("Modelo solicitado não instalado.");
    await personal(app, 3494, join(dir, "db"), undefined, undefined, { engine, username });
    await app.listen({ host: "127.0.0.1", port: 3494 });
    page.on("request", (r) => expect(new URL(r.url()).origin).toBe(url));
    page.on("pageerror", (e) => {
      throw e;
    });
    const click = (name: string) => page.getByRole("button", { name, exact: true }).click();
    await page.goto(url);
    await page.getByLabel("Usuário").fill(username);
    await page.getByLabel("Senha", { exact: true }).fill(password);
    await click("Entrar");
    await click("Selecionar projeto");
    await click("Novo projeto");
    await page.getByLabel("Nome do projeto").fill("Exercícios");
    await click("Criar projeto");
    await click("Estúdio local");
    const notebook = page.getByLabel("Caderno do Maestro", { exact: true });
    await notebook.fill("Conferir os cálculos em português e incluir um exemplo curto.");
    await click("Salvar caderno");
    await expect(page.getByRole("status")).toHaveText("Caderno salvo.");
    await page.getByLabel("Pedido local").fill("Quanto é 13 + 8? Mostre a conta em uma linha.");
    await click("Executar localmente");
    await expect(page.locator(".phase")).toHaveText("Aprovação pendente", { timeout: 65000 });
    await expect(page.locator(".result article")).toContainText("21");
    await click("Aprovar resultado");
    await expect(page.locator(".phase")).toHaveText("Concluída");
    await click("Equipe local");
    await page
      .getByLabel("Pedido local")
      .fill("Crie três exercícios de soma com resultados até 30.");
    await page.evaluate(() => document.fonts.ready);
    for (const width of [1366, 1920, 390, 768]) {
      await page.setViewportSize({ width, height: width < 500 ? 844 : 920 });
      for (const theme of ["claro", "escuro"]) {
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
          width,
        );
        await page.screenshot({
          path: `test-results/estudio-${width}-${theme}.png`,
          animations: "disabled",
          fullPage: true,
        });
        await page.getByLabel("Alternar tema").click();
      }
    }
    const dl = page.waitForEvent("download");
    await click("Exportar contexto");
    expect((await dl).suggestedFilename()).toMatch(/^arturo-.*\.txt$/);
    const exported = await readFile(await (await dl).path(), "utf8");
    expect(exported).toContain("Arturo · Exercícios");
    expect(exported).toContain("Conferir os cálculos");
    expect(exported).toContain("21");
    expect(exported).not.toContain("Meu projeto");
    await page.locator(".runRow").first().click();
    await expect(page.locator(".result h2")).toBeFocused();
    page.once("dialog", (d) => d.dismiss());
    await page.getByLabel("Projeto do Estúdio").selectOption("Meu projeto");
    await expect(page.getByLabel("Projeto do Estúdio")).toHaveValue("Exercícios");
    await expect(page.getByLabel("Pedido local")).toHaveValue(/três exercícios/);
    await page.setViewportSize({ width: 1366, height: 900 });
    await page.reload();
    await click("Estúdio local");
    await expect(notebook).toHaveValue(/Conferir os cálculos/);
    await expect(page.locator(".phase")).toHaveText("Concluída");
  } finally {
    await app.close();
    await rm(dir, { recursive: true, force: true });
  }
});
