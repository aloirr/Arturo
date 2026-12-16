import { readFile } from "node:fs/promises";
import { expect, type Locator, type Page, test } from "@playwright/test";

const url = "http://127.0.0.1:3491/";
async function openSimulator(page: Page) {
  page.on("pageerror", (e) => {
    throw e;
  });
  page.on("request", (r) => expect(r.url().startsWith(url)).toBeTruthy());
  await page.goto(url);
  await page.evaluate(() => document.fonts.ready);
}
test.beforeEach(async ({ page }) => openSimulator(page));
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
async function pausedTask(page: Page, prompt: string, newProject?: string) {
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  if (newProject) {
    await button("Selecionar projeto").click();
    await button("Novo projeto").click();
    await page.getByLabel("Nome do projeto").fill(newProject);
    await button("Criar projeto").click();
  }
  await page.getByLabel("Descrição da tarefa").fill(prompt);
  await button("Executar").click();
  await button("Pausar").click();
}

async function expectFilterFocus(field: Locator) {
  await expect(field).toBeFocused();
  const [background, border, outline, hint] = await field.evaluate((el) => {
    const css = getComputedStyle(el);
    const hint = el instanceof HTMLInputElement ? getComputedStyle(el, "::placeholder") : null;
    return [css.backgroundColor, css.borderTopColor, css.outlineColor, hint?.color ?? ""];
  });
  await expect(field).not.toHaveCSS("border-top-width", "0px");
  await expect(field).not.toHaveCSS("outline-width", "0px");
  function luminance(rgb: string) {
    const channels = rgb.match(/\d+/g)?.map((n) => Number(n) / 255) ?? [];
    expect(channels).toHaveLength(3);
    const [r, g, b] = channels.map((c) =>
      c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
    );
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  const bg = luminance(background);
  const contrast = (color: string) => {
    const fg = luminance(color);
    return (Math.max(bg, fg) + 0.05) / (Math.min(bg, fg) + 0.05);
  };
  expect(contrast(border)).toBeGreaterThanOrEqual(3);
  expect(contrast(outline)).toBeGreaterThanOrEqual(3);
  if (hint) expect(contrast(hint)).toBeGreaterThanOrEqual(4.5);
}

test("RF-21 busca no Histórico com projeto exato e limpeza pelo teclado", async ({ page }) => {
  test.setTimeout(30000);
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await pausedTask(page, "Revisão de despesas");
  await pausedTask(page, "Revisão de metas", "Gestão financeira anual");
  await button("Ver histórico").click();

  const rows = page.locator("main .item b");
  const order = ["Revisão de metas", "Revisão de despesas", "Dashboard financeiro"];
  const query = page.getByRole("searchbox", { name: "Buscar tarefa" });
  const project = page.getByRole("combobox", { name: "Projeto" });
  const clear = button("Limpar filtros");
  const count = page.getByRole("status");
  await expect(rows).toHaveText(order);
  await expect(clear).toBeDisabled();
  await expect(project.locator('option[value=""]')).toHaveText("Todos os projetos");
  await expect(query).toHaveAttribute("placeholder", "Pedido ou projeto");
  await query.fill("gestao");
  await expect(rows).toHaveText(order);
  await query.fill("financeira ANUAL");
  await expect(rows).toHaveText([order[0]]);
  await project.selectOption({ label: "Gestão financeira" });
  await expect(rows).toHaveCount(0);
  await project.selectOption("");
  await query.fill("  REVISAO  ");
  await expect(rows).toHaveText(order.slice(0, 2));
  await project.selectOption({ label: "Gestão financeira" });
  await expect(rows).toHaveText([order[1]]);
  await expect(count).toHaveText("1 tarefa");
  await page.getByRole("button", { name: /Revisão de despesas/ }).click();
  await expect(page.getByRole("dialog")).toContainText(order[1]);
  await page.keyboard.press("Escape");
  await expect(query).toHaveValue("  REVISAO  ");
  await query.fill("  ");
  await expect(rows).toHaveText(order.slice(1));
  for (const width of [1366, 1920, 768, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await project.selectOption({ label: "Gestão financeira" });
    await query.fill("metas");
    await expect(count).toHaveText("Nenhuma tarefa encontrada.");
    await expect(rows).toHaveCount(0);
    for (const theme of ["claro", "escuro"]) {
      await query.focus();
      await expectFilterFocus(query);
      await page.keyboard.press("Tab");
      await expectFilterFocus(project);
      await expect(clear).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      );
      await page.screenshot({
        path: `test-results/historico-${width}-${theme}.png`,
        animations: "disabled",
        fullPage: true,
      });
      if (theme === "claro") await page.getByLabel("Alternar tema").click();
    }
    await page.keyboard.press("Tab");
    await expect(clear).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(query).toBeFocused();
    await expect(query).toHaveValue("");
    await expect(project).toHaveValue("");
    await expect(count).toHaveText("3 tarefas");
    await expect(rows).toHaveText(order);
    await page.getByLabel("Alternar tema").click();
  }
});
test("RF-21 retoma o resultado filtrado no projeto chamado Todos os projetos", async ({ page }) => {
  const name = "Todos os projetos";
  const fallback = "Todos os projetos (sem filtro)";
  const prefixed = "Projeto · Pesquisa";
  const selected = page.getByRole("button", { name: "Selecionar projeto" });
  await pausedTask(page, "Conferir estoque", name);
  await pausedTask(page, "Auditar catálogo", fallback);
  await pausedTask(page, "Conferir vendas", prefixed);
  await expect(selected).toHaveText(prefixed);
  await page.getByRole("button", { name: "Ver histórico" }).click();
  const project = page.getByRole("combobox", { name: "Projeto" });
  const rows = page.locator("main .item b");
  for (const literal of [name, fallback, prefixed])
    await expect(project.getByRole("option", { name: literal, exact: true })).toHaveAttribute(
      "value",
      literal,
    );
  await expect(project.locator('option[value=""]')).toHaveText("Todos os projetos (sem filtro 2)");
  await page.getByRole("searchbox", { name: "Buscar tarefa" }).fill("Conferir");
  await project.selectOption({ label: prefixed });
  await expect(project).toHaveValue(prefixed);
  await expect(rows).toHaveText(["Conferir vendas"]);
  await project.selectOption({ value: "" });
  await expect(project).toHaveValue("");
  await expect(rows).toHaveText(["Conferir vendas", "Conferir estoque"]);
  await project.selectOption({ label: name });
  await expect(project).toHaveValue(name);
  await expect(rows).toHaveText(["Conferir estoque"]);
  for (const width of [1366, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.screenshot({
      path: `test-results/historico-resultado-${width}.png`,
      animations: "disabled",
      fullPage: true,
    });
    await page.getByLabel("Alternar tema").click();
  }
  await page.getByRole("button", { name: /Conferir estoque/ }).click();
  await page.getByRole("button", { name: "Continuar simulação" }).click();
  await expect(page.getByRole("button", { name: "Pausar" })).toBeVisible();
  await expect(page.locator(".taskname")).toContainText("Conferir estoque");
  await expect(page.locator(".taskname small")).toHaveText(name);
  await expect(selected).toHaveText(name);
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

function copyControls(page: Page) {
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const entry = button("Salvar ou reabrir");
  const dialog = page.getByRole("dialog", { name: "Arquivo de simulações" });
  const file = dialog.locator('input[type="file"]');
  const query = page.getByRole("searchbox", { name: "Buscar tarefa" });
  const rows = page.locator("main .item b");
  return { button, entry, dialog, file, query, rows };
}

async function downloadCopy(page: Page) {
  const receipt = page.waitForEvent("download");
  await copyControls(page).button("Salvar simulações").click();
  const download = await receipt;
  expect(download.suggestedFilename()).toBe("arturo-simulacoes.json");
  const path = await download.path();
  return { path, text: await readFile(path, "utf8") };
}

test("RF-24 reabre a cópia em outra aba sem alterar a original e devolve o foco", async ({
  page: first,
  context,
}) => {
  test.setTimeout(45000);
  const original = copyControls(first);
  const title = "Conferir saldo das contas";
  const project = "Financeiro anual";
  const draft = first.getByLabel("Descrição da tarefa");
  await first.setViewportSize({ width: 1366, height: 880 });
  await first.locator('input[type="file"]').setInputFiles({
    name: "exemplo-privado.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Apontamento privado"),
  });
  await pausedTask(first, title);
  await pausedTask(first, "Planejar metas", project);
  await draft.fill("Rascunho da primeira aba");
  await original.button("Ver histórico").click();
  await original.query.fill("saldo");
  await expect(original.rows).toHaveText([title]);
  await original.entry.click();
  await expect(original.button("Reabrir arquivo")).toBeDisabled();
  await expect(original.dialog).toContainText("outra aba");
  await expect(original.dialog).toContainText("mesmo as ocultas pelos filtros");
  const { path, text } = await downloadCopy(first);
  expect(text).not.toMatch(/exemplo-privado|Apontamento privado|Dashboard financeiro|Rascunho/);
  expect(JSON.parse(text).jobs).toHaveLength(2);
  await first.keyboard.press("Escape");
  await expect(original.entry).toBeFocused();

  const page = await context.newPage();
  await openSimulator(page);
  const { button, entry, dialog, file, query, rows } = copyControls(page);
  await button("Ver histórico").click();
  await expect(rows).toHaveText(["Dashboard financeiro"]);
  await query.fill("inexistente");
  await entry.focus();
  await page.keyboard.press("Enter");
  await file.setInputFiles(path);
  await expect(button("Cancelar")).toBeFocused();
  await expect(dialog).toContainText("2 tarefas");
  await button("Cancelar").click();
  await expect(entry).toBeFocused();
  await expect(query).toHaveValue("inexistente");
  await expect(rows).toHaveCount(0);
  await entry.click();
  await file.setInputFiles(path);
  await expect(button("Cancelar")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(button("Confirmar reabertura")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(entry).toBeFocused();
  await expect(query).toHaveValue("");
  await expect(rows).toHaveText(["Planejar metas", title]);
  await page.getByRole("button", { name: /Planejar metas/ }).click();
  await button("Continuar simulação").click();
  await button("Pausar").click();
  await expect(button("Selecionar projeto")).toHaveText(project);
  await expect(page.locator(".taskname")).toContainText("Planejar metas");

  await first.bringToFront();
  await expect(original.query).toHaveValue("saldo");
  await expect(original.rows).toHaveText([title]);
  await original.entry.click();
  expect((await downloadCopy(first)).text).toBe(text);
  await first.keyboard.press("Escape");
  await original.button("Visão geral").click();
  await expect(draft).toHaveValue("Rascunho da primeira aba");
});

test("RN-SEG-04 arquivo inválido preserva o histórico e o filtro em ambos os temas", async ({
  page,
}) => {
  test.setTimeout(45000);
  const { button, dialog, file, entry, query } = copyControls(page);
  const alert = dialog.getByRole("alert");
  await button("Ver histórico").click();
  await query.fill("financeiro");
  for (const dark of [false, true]) {
    if (dark) await page.getByLabel("Alternar tema").click();
    await entry.click();
    for (const width of [390, 768, 1366, 1920]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 920 });
      await expect(button("Reabrir arquivo")).toBeEnabled();
      expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
      await page.screenshot({
        path: `test-results/copia-${width}-${dark ? "escuro" : "claro"}.png`,
        animations: "disabled",
      });
    }
    const load = async (buffer: Buffer) =>
      file.setInputFiles({ name: "exemplo.json", mimeType: "application/json", buffer });
    await load(Buffer.alloc(1024 * 1024 + 1, 32));
    await expect(alert).toContainText("1 MiB");
    await load(Buffer.from([0xc0, 0xaf]));
    await expect(alert).toContainText("ler o arquivo");
    await load(Buffer.from('{"senha":"texto particular"}'));
    await expect(alert).toContainText("inválida");
    await expect(dialog).not.toContainText("texto particular");
    await expect(button("Confirmar reabertura")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(entry).toBeFocused();
    await expect(query).toHaveValue("financeiro");
    await expect(page.locator("main .item b")).toHaveText(["Dashboard financeiro"]);
  }
});

test("RN-SEG-04 protege o rascunho e o projeto vazio após a correção da tabulação no nome", async ({
  page,
}) => {
  const { button, entry } = copyControls(page);
  const input = page.getByLabel("Descrição da tarefa");
  async function assertProtected() {
    await button("Ver histórico").click();
    await entry.click();
    await expect(button("Reabrir arquivo")).toBeDisabled();
    await page.keyboard.press("Escape");
    await button("Visão geral").click();
  }
  await input.fill("Rascunho pendente");
  await assertProtected();
  await expect(input).toHaveValue("Rascunho pendente");
  await input.fill("");
  await button("Selecionar projeto").click();
  await button("Novo projeto").click();
  const field = page.getByLabel("Nome do projeto");
  await field.fill("Inventário\tSul");
  await button("Criar projeto").click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("tabulações");
  await expect(field).toBeFocused();
  await expect(field).toHaveValue("Inventário\tSul");
  await field.fill("Inventário");
  await button("Criar projeto").click();
  await assertProtected();
  await expect(button("Selecionar projeto")).toHaveText("Inventário");
});

async function openCopy(page: Page, projects: string[], jobs: unknown[] = []) {
  const { button, entry } = copyControls(page);
  await button("Ver histórico").click();
  await entry.click();
  const [picker] = await Promise.all([
    page.waitForEvent("filechooser"),
    button("Reabrir arquivo").click(),
  ]);
  await picker.setFiles({
    name: "projeto.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({ formato: "arturo-simulacoes", versao: 1, projects, jobs }),
    ),
  });
}

test("RF-24 permite começar a primeira tarefa de um projeto reaberto", async ({ page }) => {
  const { button } = copyControls(page);
  const project = "Lançamentos";
  await openCopy(page, [project]);
  await expect(page.getByRole("dialog")).toContainText("1 projeto e 0 tarefas");
  await button("Confirmar reabertura").click();
  await expect(page.getByText("Nenhuma tarefa registrada.")).toBeVisible();
  await button("Visão geral").click();
  await expect(button("Selecionar projeto")).toHaveText(project);
  await pausedTask(page, "Acompanhar as novidades");
  await button("Ver histórico").click();
  await expect(page.locator("main .item b")).toHaveText(["Acompanhar as novidades"]);
});

test("RF-24 mantém a sessão exportável ao recusar a tarefa e o projeto de número 201", async ({
  page,
}) => {
  test.setTimeout(45000);
  const { button, entry, dialog, rows } = copyControls(page);
  const projects = Array.from({ length: 200 }, (_, i) => `Projeto ${i + 1}`);
  const jobs = projects.map((project, i) => ({
    project,
    prompt: `Pedido ${i + 1}`,
    agents: ["Claude"],
    mode: "Manual",
    progress: i === 0 ? 99 : 100,
  }));
  await openCopy(page, projects, jobs);
  await expect(dialog).toContainText("200 projetos e 200 tarefas");
  await button("Confirmar reabertura").click();
  await button("Visão geral").click();
  const draft = page.getByLabel("Descrição da tarefa");
  await draft.fill("Pedido 201");
  await button("Executar").click();
  await expect(page.getByRole("alert")).toContainText(/200 tarefas.*Histórico/);
  await expect(draft).toBeFocused();
  await expect(draft).toHaveValue("Pedido 201");

  await button("Selecionar projeto").click();
  await button("Novo projeto").click();
  const name = page.getByLabel("Nome do projeto");
  await name.fill("Projeto 201");
  await button("Criar projeto").click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
    /200 projetos.*Histórico/,
  );
  await expect(name).toBeFocused();
  await expect(name).toHaveValue("Projeto 201");
  await page.keyboard.press("Escape");
  await expect(button("Selecionar projeto")).toHaveText(projects[0]);
  await button("Continuar").click();
  await expect(page.getByRole("progressbar", { name: "Avanço da tarefa" })).toHaveAttribute(
    "value",
    "100",
  );
  await button("Ver histórico").click();
  await expect(rows).toHaveCount(200);
  await entry.click();
  const { text } = await downloadCopy(page);
  expect(JSON.parse(text)).toMatchObject({
    projects,
    jobs: jobs.map((job) => ({ ...job, progress: 100 })),
  });
  await page.keyboard.press("Escape");
  await button("Visão geral").click();
  await expect(draft).toHaveValue("Pedido 201");
});

test("RF-28 preserva o rascunho no cancelamento e prepara uma nova tarefa sem anexo", async ({
  page,
}) => {
  test.setTimeout(35000);
  const { button, rows } = copyControls(page);
  const draft = page.getByLabel("Descrição da tarefa");
  const project = button("Selecionar projeto");
  const attach = (name: string) =>
    page.locator("input[type=file]").setInputFiles({
      name,
      mimeType: "text/plain",
      buffer: Buffer.alloc(0),
    });
  const source = "Rever o orçamento de abril";
  const original = page.locator("main .item").filter({ hasText: source });
  await button("Editar fluxo").click();
  await page.getByRole("combobox", { name: "Planejamento", exact: true }).selectOption("Gemini");
  await button("Salvar equipe").click();
  await attach("abril.txt");
  await pausedTask(page, source, "Planejamento mensal");
  await project.click();
  await button("Gestão financeira").click();
  await button("Equipe de agentes").click();
  await page.getByRole("button", { name: /Manual/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Claude" }).click();
  await draft.fill("Conciliar notas");
  await attach("notas.txt");
  await button("Ver histórico").click();
  await original.press("Enter");
  await expect(page.getByRole("dialog")).toContainText("escolha o anexo novamente");
  await button("Reutilizar pedido").click();
  await expect(page.getByRole("dialog", { name: "Substituir rascunho?" })).toContainText(
    "O anexo atual será removido.",
  );
  await button("Cancelar").click();
  await expect(page.getByRole("dialog")).toContainText(source);
  await page.keyboard.press("Escape");
  await button("Visão geral").click();
  await expect(draft).toHaveValue("Conciliar notas");
  await expect(page.locator(".file")).toContainText("notas.txt");
  await expect(project).toHaveText("Gestão financeira");
  await button("Ver histórico").click();
  await original.click();
  await button("Reutilizar pedido").click();
  await button("Substituir rascunho").click();
  await expect(draft).toBeFocused();
  await expect(draft).toHaveValue(source);
  await expect(project).toHaveText("Planejamento mensal");
  await expect(page.locator(".flow li").first()).toContainText("Gemini");
  await expect(page.locator(".file")).toHaveCount(0);
  await expect(button("Continuar")).toBeVisible();
  await draft.fill("Rever o orçamento de maio");
  await button("Executar").click();
  await button("Pausar").click();
  await button("Ver histórico").click();
  await expect(rows).toHaveText(["Rever o orçamento de maio", source, "Dashboard financeiro"]);
  await button("Arquivos").click();
  await expect(page.locator("main")).toContainText("abril.txt");
  await expect(page.locator("main")).not.toContainText("notas.txt");
});

test("RF-28 reutiliza uma tarefa manual concluída em tela pequena sem retomá-la", async ({
  page,
}) => {
  const { button, rows } = copyControls(page);
  const project = "Loja";
  const prompt = "Comparar estoques";
  await openCopy(
    page,
    [project],
    [{ project, prompt, agents: ["Gemini"], mode: "Manual", progress: 100 }],
  );
  await button("Confirmar reabertura").click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByLabel("Alternar tema").click();
  await page.locator("main .item").click();
  await expect(button("Continuar simulação")).toHaveCount(0);
  await button("Reutilizar pedido").press("Enter");
  await expect(page.getByLabel("Descrição da tarefa")).toHaveValue(prompt);
  await expect(page.getByLabel("Descrição da tarefa")).toBeFocused();
  await expect(page.locator(".flow .Gemini")).toHaveCount(3);
  await expect(page.locator("progress")).toHaveAttribute("value", "100");
  await button("Ver histórico").click();
  await expect(rows).toHaveText([prompt]);
});

test("RF-28 só pede confirmação quando há alteração no rascunho ou anexo", async ({ page }) => {
  const { button } = copyControls(page);
  const draft = page.getByLabel("Descrição da tarefa");
  const reuse = async () => {
    await button("Ver histórico").click();
    await page.locator("main .item").click();
    await button("Reutilizar pedido").click();
  };
  await reuse();
  await expect(draft).toHaveValue("Dashboard financeiro");
  await reuse();
  await expect(draft).toBeFocused();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await button("Editar fluxo").click();
  await page.getByRole("combobox", { name: "Planejamento", exact: true }).selectOption("Gemini");
  await button("Salvar equipe").click();
  await reuse();
  const confirm = page.getByRole("dialog", { name: "Substituir rascunho?" });
  await expect(confirm).toBeVisible();
  await expect(confirm).not.toContainText("anexo");
  await button("Substituir rascunho").click();
  await expect(draft).toBeFocused();
  await draft.clear();
  await page.locator("input[type=file]").setInputFiles({
    name: "referencia.txt",
    mimeType: "text/plain",
    buffer: Buffer.alloc(0),
  });
  await reuse();
  await expect(confirm).toContainText("O anexo atual será removido.");
  await page.keyboard.press("Escape");
  await button("Visão geral").click();
  await expect(draft).toHaveValue("");
  await expect(page.locator(".file")).toContainText("referencia.txt");
});
