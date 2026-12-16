import { execFileSync } from "node:child_process";
import { X509Certificate } from "node:crypto";
import { readFileSync } from "node:fs";
import { request } from "node:http";
import { createServer } from "node:https";
import { join } from "node:path";
import { firstAccess } from "./first-access.mjs";
import { chromium, expect } from "@playwright/test";

// Certificado local efêmero. O Chromium recebe somente a impressão digital desta execução.
export async function proxy(root) {
  const key = join(root, "loopback.key");
  const cert = join(root, "loopback.pem");
  execFileSync(
    "openssl",
    [
      "req",
      "-x509",
      "-nodes",
      "-newkey",
      "ec",
      "-pkeyopt",
      "ec_paramgen_curve:P-256",
      "-days",
      "1",
      "-subj",
      "/CN=127.0.0.1",
      "-addext",
      "subjectAltName=IP:127.0.0.1",
      "-keyout",
      key,
      "-out",
      cert,
    ],
    { stdio: "pipe", env: { PATH: process.env.PATH, HOME: root } },
  );
  const pem = readFileSync(cert);
  const spki = new X509Certificate(pem).publicKey.export({ type: "spki", format: "der" });
  const fingerprint = Buffer.from(await crypto.subtle.digest("SHA-256", spki)).toString("base64");
  let target;
  const server = createServer({ key: readFileSync(key), cert: pem }, (req, res) => {
    if (!target) {
      res.writeHead(503).end();
      return;
    }
    const upstream = request(
      {
        host: "127.0.0.1",
        port: target,
        path: req.url,
        method: req.method,
        headers: {
          ...req.headers,
          "x-forwarded-proto": "https",
          "x-forwarded-host": req.headers.host,
        },
      },
      (response) => {
        res.writeHead(response.statusCode, response.headers);
        response.pipe(res);
      },
    );
    upstream.on("error", () => res.writeHead(502).end());
    req.pipe(upstream);
  });
  await new Promise((resolve, reject) =>
    server.once("error", reject).listen(0, "127.0.0.1", resolve),
  );
  return {
    origin: `https://127.0.0.1:${server.address().port}`,
    fingerprint,
    use(port) {
      target = port;
    },
    close() {
      server.closeAllConnections();
      server.close();
    },
  };
}

export async function checkBrowser(
  { origin, fingerprint },
  account,
  second,
  folder,
  mailbox,
  cluster,
) {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
    args: [`--ignore-certificate-errors-spki-list=${fingerprint}`],
  });
  try {
    const page = await browser.newPage({ locale: "pt-BR", viewport: { width: 1366, height: 768 } });
    const failures = [];
    page.setDefaultTimeout(8000);
    page.on("pageerror", (e) => failures.push(e.name));
    await page.route("**/*", (route) => {
      if (new URL(route.request().url()).origin === origin) return route.continue();
      failures.push("origem externa");
      return route.abort();
    });
    const button = (name) => page.getByRole("button", { name, exact: true });
    const menu = button("Abrir menu");
    async function open(name) {
      if (await menu.isVisible()) await menu.click();
      await button(name).click();
    }
    async function snapshot(name, theme) {
      if (theme)
        await expect(page.locator(".app")).toHaveClass(theme === "escuro" ? "app dark" : "app");
      await page.evaluate(() => document.fonts.ready);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      await page.screenshot({
        path: join(folder, `${name}.png`),
        fullPage: true,
        animations: "disabled",
      });
    }
    async function reenter(user) {
      await expect(page.getByRole("alert")).toContainText("mesma conta");
      await page.getByLabel("E-mail").fill(user.email);
      await page.getByLabel("Senha", { exact: true }).fill(user.password);
      await button("Entrar").click();
    }
    await page.goto(origin);
    await button("Entrar").waitFor();
    await expect(page.getByText(/Criar conta/)).toHaveCount(0);
    await firstAccess(page, folder, mailbox, cluster);
    await button("Entrar").waitFor();
    await page.keyboard.press("Tab");
    await expect(page.getByLabel("E-mail")).toBeFocused();
    await page.keyboard.type(account.email);
    await page.keyboard.press("Tab");
    await page.keyboard.type(account.password);
    await page.keyboard.press("Enter");
    await button("Executar").waitFor();
    const [cookie] = await page.context().cookies();
    expect(cookie.name).toBe("__Host-arturo_session");
    expect(cookie.secure && cookie.httpOnly && cookie.sameSite === "Strict").toBe(true);
    await expect(button("Minha conta")).toBeInViewport();
    await open("Caderno");
    const note = page.getByLabel("Caderno do Maestro");
    await expect(note).toBeEnabled();
    const text = "Validar estoque e prazos com a equipe de compras.";
    await note.fill(text);
    page.once("dialog", (dialog) => dialog.dismiss());
    await open("Maestro");
    await expect(note).toHaveValue(text);
    await button("Salvar caderno").click();
    await expect(page.getByRole("status")).toHaveText("Caderno salvo.");
    await page.reload();
    await open("Caderno");
    await expect(note).toHaveValue(text);
    await open("Maestro");
    await button("Análise de dados").click();
    await button("Usar equipe na simulação").click();
    const task = page.getByLabel("Descrição da tarefa");
    await expect(task).toBeFocused();
    await expect(page.locator(".flow li")).toHaveCount(3);
    await expect(page.locator(".flow li").first()).toContainText("DeepSeek");
    await task.fill(
      "Comparar os prazos médios de entrega e as quantidades disponíveis por fornecedor",
    );
    await button("Executar").click();
    await button("Pausar").click();
    await button("Continuar").waitFor();
    await page.reload();
    await button("Continuar").waitFor();
    await expect(page.locator(".flow h2")).toHaveText("Próxima tarefa");
    await button("Ver histórico").click();
    await expect(page.getByRole("heading", { level: 1, name: "Histórico" })).toBeVisible();
    const query = page.getByRole("searchbox", { name: "Buscar tarefa" });
    await query.fill("meu projeto");
    await expect(page.locator("main .item b")).toContainText("prazos médios");
    await query.fill("prazos medios");
    await expect(page.getByRole("status")).toHaveText("1 tarefa");
    await expect(button("Salvar ou reabrir")).toHaveCount(0);
    await open("Visão geral");
    const project = page.getByLabel("Projeto do caderno");
    for (const [width, height] of [
      [390, 844],
      [768, 1024],
      [1366, 768],
      [1920, 1080],
    ]) {
      await page.setViewportSize({ width, height });
      if (width === 390) {
        const edges = await page.locator(".composer, .live, .flow").evaluateAll((panels) =>
          panels.map((panel) => {
            const { left, right } = panel.getBoundingClientRect();
            return [left, right];
          }),
        );
        expect(edges).toHaveLength(3);
        expect(edges[0]).toEqual(edges[2]);
        expect(edges[1]).toEqual(edges[2]);
        expect(edges[0][0]).toBeGreaterThan(0);
        expect(edges[0][1]).toBeLessThan(width);
        await expect(page.locator(".taskname button")).toHaveCSS("text-overflow", "ellipsis");
      }
      if (await menu.isVisible()) {
        await menu.click();
        await expect(button("Nova tarefa")).toBeFocused();
        await page.keyboard.press("Escape");
        await expect(menu).toBeFocused();
      }
      for (const theme of ["claro", "escuro"]) {
        await expect(page.locator(".quota strong")).toHaveText(["78%", "64%", "92%"]);
        await snapshot(`painel-${width}-${theme}`, theme);
        await open("Maestro");
        await button("Análise de dados").click();
        await expect(button("Análise de dados")).toHaveAttribute("aria-pressed", "true");
        await expect(page.locator(".recommend small")).toBeVisible();
        await snapshot(`maestro-${width}-${theme}`, theme);
        await open("Caderno");
        await expect(note).toHaveValue(text);
        await project.focus();
        await page.keyboard.press("Tab");
        await expect(note).toBeFocused();
        await expect(note).toHaveCSS("outline-style", "solid");
        await expect(note).toHaveCSS("outline-width", "3px");
        await snapshot(`caderno-${width}-${theme}`, theme);
        await open("Visão geral");
        await button("Alternar tema").click();
      }
    }
    await page.setViewportSize({ width: 1366, height: 768 });
    await button("Selecionar projeto").click();
    await button("Novo projeto").click();
    await page.getByLabel("Nome do projeto").fill("Compras");
    await button("Criar projeto").click();
    await expect(button("Selecionar projeto")).toContainText("Compras");
    await open("Caderno");
    const draft = "Conferir o rascunho da segunda pasta.";
    await note.fill(draft);
    await page.context().clearCookies();
    await button("Salvar caderno").click();
    await reenter(account);
    await expect(project).toHaveValue("Compras");
    await expect(note).toHaveValue(draft);
    await expect(page.getByRole("status")).toContainText("Rascunho recuperado");
    // Uma edição concorrente não pode ser sobrescrita ao recuperar o rascunho.
    const otherText = "Edição de outra aba.";
    const other = await page.evaluate(
      async ({ username, text }) => {
        const response = await fetch("/v1/studio", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-arturo": "local",
            "x-arturo-user": username,
          },
          body: JSON.stringify({ action: "note", project: "Compras", revision: 0, text }),
        });
        return response.status;
      },
      { username: account.username, text: otherText },
    );
    expect(other).toBe(200);
    await page.context().clearCookies();
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await reenter(account);
    await expect(note).toHaveValue(draft);
    await expect(page.getByRole("alert")).toContainText("Copie o rascunho");
    await button("Salvar caderno").click();
    await expect(page.getByRole("alert")).toContainText("outra aba");
    const response = Promise.withResolvers();
    const endpoint = `${origin}/v1/studio`;
    await page.route(
      endpoint,
      async (route) => {
        await response.promise;
        await route.continue();
      },
      { times: 1 },
    );
    try {
      page.once("dialog", (dialog) => dialog.accept());
      await Promise.all([page.waitForRequest(endpoint), button("Atualizar").click()]);
      await expect(button("Atualizando…")).toBeDisabled();
      await expect(note).toBeDisabled();
      await expect(project).toBeDisabled();
      await expect(button("Salvar caderno")).toBeDisabled();
    } finally {
      response.resolve();
    }
    await expect(note).toHaveValue(otherText);
    await expect(note).toBeEditable();
    await project.selectOption("Meu projeto");
    await expect(note).toHaveValue(text);
    await note.fill(draft);
    await page.context().clearCookies();
    await button("Salvar caderno").click();
    await reenter(second);
    await button("Executar").waitFor();
    await open("Caderno");
    await expect(note).toBeEnabled();
    await expect(note).toHaveValue("");
    await expect(page.getByRole("status")).toHaveCount(0);
    await open("Agentes");
    await expect(page.getByRole("button", { name: "Verificar login" })).toHaveCount(0);
    await open("Minha conta");
    await expect(page.getByText(/histórico ficam no servidor/)).toBeVisible();
    await button("Sair da conta").click();
    await button("Entrar").waitFor();
    expect(await page.context().cookies()).toHaveLength(0);
    expect(failures).toEqual([]);
  } finally {
    await browser.close();
  }
}
