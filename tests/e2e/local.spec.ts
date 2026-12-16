import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { makeApp } from "../../apps/api/src/app";
import { personal } from "../../apps/api/src/personal";
import { testAccount } from "../support/account";

const url = "http://127.0.0.1:3492";
const api = makeApp(true);
let folder: string;
let preparation: Promise<void>;

async function fillAccount(page: Page, account: ReturnType<typeof testAccount>) {
  await page.getByLabel("Usuário").fill(account.username);
  await page.getByLabel("Senha", { exact: true }).fill(account.password);
}

async function startApi() {
  folder = await mkdtemp(join(tmpdir(), "arturo-ui-"));
  await personal(api, 3492, join(folder, "postgres"));
  await api.listen({ host: "127.0.0.1", port: 3492 });
}

test.beforeAll(async () => {
  test.setTimeout(45000);
  preparation = startApi();
  await preparation;
});
test.afterAll(async () => {
  // O beforeAll informa a falha. Não feche o Fastify enquanto o banco ainda abre.
  await Promise.allSettled([preparation]);
  try {
    await api.close();
  } finally {
    if (folder) await rm(folder, { recursive: true, force: true });
  }
});
test("RF-06 sessão local, tarefa, pausa e retomada depois de sair", async ({ page }) => {
  test.setTimeout(30000);
  page.on("pageerror", (err) => {
    throw err;
  });
  page.on("request", (request) => expect(new URL(request.url()).origin).toBe(url));
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const account = testAccount("visitante");
  await page.setViewportSize({ width: 1366, height: 820 });
  await page.goto(url);
  await expect(button("Entrar")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: "test-results/conta.png", fullPage: true });
  await button("Criar conta local").click();
  await fillAccount(page, account);
  await button("Criar conta").click();
  await expect(button("IA simulada")).toBeVisible();
  await button("Selecionar projeto").click();
  await button("Novo projeto").click();
  await page.getByLabel("Nome do projeto").fill("Projeto pessoal");
  await button("Criar projeto").click();
  await page.getByLabel("Descrição da tarefa").fill("Revisar o orçamento do projeto");
  await button("Executar").click();
  await expect(page.locator("progress")).not.toHaveAttribute("value", "0");
  await button("Pausar").click();
  await expect(button("Continuar")).toBeVisible();
  const progress = await page.locator("progress").getAttribute("value");
  await page.reload();
  await expect(button("Continuar")).toBeVisible();
  expect(await page.locator("progress").getAttribute("value")).toBe(progress);
  await page.screenshot({ path: "test-results/pessoal.png", fullPage: true });
  await page.getByRole("button", { name: /Minha conta/ }).click();
  await button("Sair da conta").click();
  await expect(button("Entrar")).toBeVisible();
  await page.reload();
  await fillAccount(page, account);
  await button("Entrar").click();
  const selected = button("Selecionar projeto");
  await selected.click();
  await button("Meu projeto").click();
  await expect(selected).toHaveText("Meu projeto");
  await button("Ver histórico").click();
  await expect(page.locator(".item")).toHaveCount(1);
  await expect(button("Salvar ou reabrir")).toHaveCount(0);
  await page.getByRole("button", { name: /Revisar o orçamento/ }).click();
  await button("Continuar simulação").click();
  await expect(button("Pausar")).toBeVisible();
  await expect(page.locator(".taskname")).toContainText("Projeto pessoal");
  await expect(selected).toHaveText("Projeto pessoal");
});
test("RF-21 outra conta na mesma aba começa sem filtros ou tarefas anteriores", async ({
  page,
}) => {
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const query = page.getByRole("searchbox", { name: "Buscar tarefa" });
  const project = page.getByRole("combobox", { name: "Projeto" });
  const register = async (username: string, prompt: string) => {
    await button("Criar conta local").click();
    await fillAccount(page, testAccount(username));
    await button("Criar conta").click();
    await page.getByLabel("Descrição da tarefa").fill(prompt);
    await button("Executar").click();
    await button("Pausar").click();
    await expect(button("Continuar")).toBeVisible();
    await button("Ver histórico").click();
  };
  await page.goto(url);
  await register("historico-a", "Orçamento mensal");
  await query.fill("orcamento");
  await project.selectOption({ label: "Meu projeto" });
  await expect(page.locator("main .item b")).toHaveText(["Orçamento mensal"]);
  await page.getByRole("button", { name: /Minha conta/ }).click();
  await button("Sair da conta").click();
  await register("historico-b", "Programar agenda");
  await expect(query).toHaveValue("");
  await expect(project).toHaveValue("");
  await expect(page.locator("main .item b")).toHaveText(["Programar agenda"]);
});
test("conta local em celular, foco e erro de autenticação", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(url);
  await expect(page.getByRole("heading", { name: "Acesse seu espaço" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.screenshot({ path: "test-results/conta-mobile.png", fullPage: true });
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Usuário")).toBeFocused();
  await fillAccount(page, testAccount("outra-conta"));
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert")).toHaveText("Usuário ou senha inválidos.");
});

test("RF-09 conexões locais em claro, escuro e celular, sem verificação automática", async ({
  page,
}) => {
  test.setTimeout(30000);
  let probes = 0;
  page.on("request", (req) => {
    expect(new URL(req.url()).origin).toBe(url);
    if (req.url().endsWith("/connections/codex")) probes++;
  });
  await page.goto(url);
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await button("Criar conta local").click();
  await fillAccount(page, testAccount("convidado"));
  await button("Criar conta").click();
  await button("Agentes").click();
  await expect(button("Verificar login")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  for (const width of [1366, 1920, 768, 390, 360]) {
    await page.setViewportSize({ width, height: width < 500 ? 844 : 900 });
    for (const theme of ["claro", "escuro"]) {
      await expect(page.locator(".connections")).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      );
      await page.screenshot({
        path: `test-results/conexoes-${width}-${theme}.png`,
        animations: "disabled",
        fullPage: true,
      });
      await page.getByLabel("Alternar tema").click();
    }
  }
  expect(probes).toBe(0);
  await button("Verificar login").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status")).toContainText("Diagnóstico desativado");
  expect(probes).toBe(1);
  await expect(page.locator(".probe details")).toHaveAttribute("open", "");
  await button("Simular com ChatGPT").click();
  await expect(page.locator(".flow .ChatGPT")).toHaveCount(3);
});
