import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { createConnection } from "node:net";
import { createServer } from "node:net";
import { createHash, randomUUID } from "node:crypto";
import { join } from "node:path";
import { once } from "node:events";
import { expect } from "@playwright/test";

export const initialEmail = "administracao@example.test";

// O processo do pacote herda o mesmo socket em stdin e stdout como na unidade do servidor.
// Apenas o provedor é simulado, sem rede externa nem credenciais reais.
export async function localMailbox(root, accepted) {
  let last;
  const socket = join(root, "email.sock");
  const dir = join(root, "credenciais-ficticias");
  mkdirSync(dir, { mode: 0o700 });
  const write = (key, value) => writeFileSync(join(dir, key), value, { mode: 0o600 });
  write("recipient", initialEmail);
  write("sender", "envio@example.test");
  const server = createServer({ allowHalfOpen: true, pauseOnConnect: true }, (client) => {
    const worker = spawn(
      process.execPath,
      [
        "--import",
        new URL("./provider.mjs", import.meta.url).href,
        join(accepted, "apps/api/src/mailer.mjs"),
      ],
      {
        env: { CREDENTIALS_DIRECTORY: dir, TEST_RECIPIENT: initialEmail },
        stdio: [client, client, "ignore", "ipc"],
        timeout: 8500,
      },
    );
    worker.on("message", (code) => {
      last = code;
    });
    client.destroy();
  });
  server.listen(socket);
  await once(server, "listening");
  try {
    const client = createConnection(socket);
    const identity = createHash("sha256").update(initialEmail).digest("hex");
    client.end(`${identity} 000000\n`);
    let response = "";
    for await (const chunk of client) response += chunk;
    expect(response).toBe("NO\n");
    write("resend", randomUUID());
  } catch (error) {
    server.close();
    throw error;
  }
  return { socket, code: () => last, close: () => server.close() };
}

export async function firstAccess(page, folder, mailbox, cluster) {
  const field = (name) => page.getByLabel(name, { exact: true });
  const button = (name) => page.getByRole("button", { name, exact: true });
  const view = async (step) => {
    for (const [width, height] of [
      [390, 844],
      [768, 1024],
      [1366, 768],
      [1920, 1080],
    ]) {
      await page.setViewportSize({ width, height });
      for (const colorScheme of ["light", "dark"]) {
        await page.emulateMedia({ colorScheme });
        await expect(page.locator(".auth")).toHaveClass(
          colorScheme === "dark" ? /dark/ : /^app auth$/,
        );
        await page.evaluate(() => document.fonts.ready);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
          true,
        );
        await page.screenshot({
          path: join(folder, `${step}-${width}-${colorScheme}.png`),
          animations: "disabled",
          fullPage: true,
        });
      }
    }
  };
  await view("entrada");
  await field("E-mail").fill(initialEmail);
  await button("Primeiro acesso").click();
  await expect(field("Nova senha")).toBeFocused();
  await button("Voltar ao login").click();
  await expect(field("E-mail")).toBeFocused();
  await field("Senha").fill(randomUUID().slice(0, 10));
  await expect(field("E-mail")).toHaveValue(initialEmail);
  await expect(field("Senha")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(field("Nova senha")).toBeFocused();
  await expect(field("Nova senha")).toHaveValue("");
  expect((await page.context().cookies()).length).toBe(0);
  await view("criar");
  const password = `T!${randomUUID().slice(0, 6)}`;
  await field("Nova senha").fill(`${password} `);
  await field("Confirme a senha").fill(`${password} `);
  await button("Enviar código").click();
  await expect(field("Nova senha")).toBeFocused();
  await expect(page.getByText(/Retire os espaços/)).toHaveCount(1);
  await expect(page.getByRole("alert")).toHaveCount(0);
  await field("Nova senha").fill(password);
  await field("Confirme a senha").fill(`${password}x`);
  await button("Enviar código").click();
  await expect(page.getByRole("alert")).toHaveText("As senhas não coincidem.");
  expect(mailbox.code() === undefined).toBe(true);
  await field("Confirme a senha").fill(password);
  await button("Enviar código").click();
  const code = field("Código de confirmação");
  await expect(code).toBeFocused();
  expect((await page.context().cookies()).map((c) => c.name)).toEqual(["__Host-arturo_activation"]);
  await view("confirmar");
  await page.route("**/v1/workspace", (route) => route.abort(), { times: 1 });
  await code.fill(mailbox.code());
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert")).toContainText("Senha confirmada");
  await expect(field("E-mail")).toHaveValue(initialEmail);
  await field("Senha").fill(password);
  await button("Entrar").click();
  await button("Executar").waitFor();
  expect((await page.context().cookies()).map((c) => c.name)).toEqual(["__Host-arturo_session"]);
  await button("Minha conta").click();
  await button("Alterar senha").click();
  const next = `C!${randomUUID().slice(0, 8)}`;
  await field("Senha atual").fill(password);
  await field("Nova senha").fill(next);
  await field("Confirme a senha").fill(next);
  const save = Promise.withResolvers();
  await page.route(
    "**/v1/password",
    async (route) => {
      await save.promise;
      await route.continue();
    },
    { times: 1 },
  );
  try {
    await button("Salvar senha").click();
    await expect(button("Fechar")).toBeDisabled();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeVisible();
  } finally {
    save.resolve();
  }
  await expect(page.getByRole("status")).toContainText("Senha alterada.");
  await button("Sair da conta").click();
  await field("E-mail").fill(initialEmail);
  await field("Senha").fill("x");
  await button("Entrar").click();
  await expect(page.getByRole("alert")).toHaveText("E-mail ou senha inválidos.");
  await field("Senha").fill(next);
  await button("Entrar").click();
  await button("Executar").waitFor();
  const adjust = async (sql) => {
    await cluster.sql(
      `UPDATE sessions SET ${sql} WHERE owner_id IN (SELECT id FROM accounts WHERE is_admin)`,
    );
    await page.reload();
    await expect(page.getByRole("dialog")).toContainText("Sua sessão vai expirar");
  };
  await adjust("last_used=now()-interval '59 minutes'");
  await button("Continuar").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await adjust("expires_at=now()+interval '1 minute'");
  await expect(button("Continuar")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await button("Minha conta").click();
  await button("Sair da conta").click();
  await button("Entrar").waitFor();
  await page.emulateMedia({ colorScheme: "light" });
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.reload();
}
