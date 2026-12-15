import { expect, test, vi } from "vitest";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { catalog, preferences, profileNames } from "../../packages/contracts/src";
import { makeApp } from "../../apps/api/src/app";
import { personal } from "../../apps/api/src/personal";
import { accountProbe, claudeSignedIn } from "../../apps/api/src/connections";
import { testAccount } from "../support/account";

const models = Object.fromEntries(catalog.map((a) => [a, "Automático"]));
const choice = { models, profile: profileNames[0], primary: "auto" };

test("RF-10 valida os nove perfis e modelos, inclusive os demais fornecedores", () => {
  expect(catalog).toHaveLength(8);
  expect(profileNames).toHaveLength(9);
  for (const profile of profileNames)
    expect(preferences.safeParse({ ...choice, profile }).success).toBe(true);
  expect(
    preferences.safeParse({ ...choice, models: { ...models, Claude: "Grok 4.7" } }).success,
  ).toBe(false);
  expect(preferences.safeParse({ ...choice, verified: true }).success).toBe(false);
});
test("RN-SEG-02 confere método, validade e diretório do Claude sem autorizar APIs", () => {
  const auth = { loggedIn: true, configDirectory: "/exemplo", authMethod: "claude.ai" };
  const ok = (patch: object) =>
    claudeSignedIn(0, JSON.stringify({ ...auth, ...patch }), auth.configDirectory);
  expect(ok({})).toBe(true);
  expect(ok({ loggedIn: false })).toBe(false);
  expect(ok({ authMethod: "api_key" })).toBe(false);
  expect(ok({ configDirectory: "/outra" })).toBe(false);
  expect(ok({ loginExpiresAt: "2000-01-01T00:00:00Z" })).toBe(false);
  expect(claudeSignedIn(0, "inválido", "/exemplo")).toBe(false);
  expect(
    accountProbe({
      ARTURO_MAESTRO_USER: "teste",
      ARTURO_CLAUDE_BIN: "/exemplo",
      CODEX_THREAD_ID: "1",
    }),
  ).toBeUndefined();
});
test("RF-10 exige verificação atual, não aceita conta de outro usuário e remove o perfil associado", async () => {
  const folder = await mkdtemp(join(tmpdir(), "arturo-maestro-"));
  let app = makeApp(true);
  const host = "127.0.0.1:3401";
  const call = (username: string, cookie: string, payload: object, url = "/v1/maestro") =>
    app.inject({
      method: "POST",
      payload,
      url,
      headers: {
        host,
        origin: `http://${host}`,
        "x-arturo": "local",
        "x-arturo-user": username,
        cookie,
      },
    });
  const register = async (username: string) =>
    String(
      (await call(username, "", testAccount(username), "/v1/register")).headers["set-cookie"],
    ).split(";")[0];
  try {
    await personal(app, 3401, join(folder, "db"));
    const alice = await register("alice");
    const bob = await register("bob");
    await app.close();
    app = makeApp(true);
    const check = vi.fn(async () => false);
    await personal(app, 3401, join(folder, "db"), undefined, {
      username: "alice",
      enabled: ["Claude"],
      check,
    });
    const aliceCall = (payload: object) => call("alice", alice, payload);
    const add = { action: "add", provider: "Claude", label: "Trabalho" };
    const id = (await aliceCall(add)).json().accounts[0].id;
    const save = { action: "save", account: id, preferences: choice };
    expect((await aliceCall(add)).statusCode).toBe(409);
    expect((await aliceCall({ ...add, provider: "Manus" })).json().accounts).toHaveLength(2);
    expect((await aliceCall({ ...save, verified: true })).statusCode).toBe(400);
    expect((await call("bob", bob, save)).statusCode).toBe(403);
    expect((await call("bob", bob, { action: "list" })).json().accounts).toHaveLength(0);
    expect((await call("alice", "", save)).statusCode).toBe(401);
    expect(check).not.toHaveBeenCalled();
    expect((await aliceCall(save)).statusCode).toBe(403);
    check.mockResolvedValueOnce(true);
    expect((await aliceCall({ action: "check", id })).json().verified).toBe(id);
    expect((await aliceCall(save)).statusCode).toBe(403);
    expect((await aliceCall({ action: "list" })).json().saved).toBeNull();
    check.mockResolvedValue(true);
    expect(
      (await aliceCall({ ...save, preferences: { ...choice, primary: "default" } })).statusCode,
    ).toBe(403);
    expect((await aliceCall(save)).json().saved.account).toBe(id);
    expect((await call("bob", bob, { action: "list" })).json().saved).toBeNull();
    expect((await aliceCall({ action: "remove", id })).json().saved).toBeNull();
    expect((await aliceCall(save)).statusCode).toBe(403);
  } finally {
    await app.close();
    await rm(folder, { recursive: true, force: true });
  }
}, 30000);

test("RF-12 separa duas contas Claude e outra Codex com ferramentas fictícias", async () => {
  const dir = await mkdtemp(join(tmpdir(), "arturo-cli-mock-"));
  try {
    const binary = join(dir, "mock");
    const probe = accountProbe({
      ARTURO_MAESTRO_USER: "visitante",
      ARTURO_CLAUDE_BIN: binary,
      ARTURO_CODEX_BIN: binary,
    });
    const a = { provider: "Claude", id: crypto.randomUUID(), label: "Pessoal" } as const;
    const b = { ...a, id: crypto.randomUUID(), label: "Trabalho" };
    const codex = { provider: "ChatGPT", id: crypto.randomUUID(), label: "Trabalho" } as const;
    await writeFile(
      binary,
      `#!/bin/sh
if test "$1 $2" = "auth status" && test "$CLAUDE_CONFIG_DIR" = "$HOME/.local/share/arturo/profiles/${b.id}" && test -z "$CODEX_HOME"; then
  printf '{"loggedIn":true,"authMethod":"claude.ai","configDirectory":"%s"}' "$CLAUDE_CONFIG_DIR"
elif test "$1 $2" = "login status" && test "$CODEX_HOME" = "$HOME/.local/share/arturo/profiles/${codex.id}" && test -z "$CLAUDE_CONFIG_DIR"; then
  echo "Logged in using ChatGPT" >&2
else
  exit 1
fi
`,
      { mode: 0o700 },
    );
    expect(await probe?.check(a)).toBe(false);
    expect(await probe?.check(b)).toBe(true);
    expect(await probe?.check(codex)).toBe(true);
    expect(await probe?.check({ ...a, provider: "Grok" })).toBe(false);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
