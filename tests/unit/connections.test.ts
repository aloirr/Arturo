import { expect, test, vi } from "vitest";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { makeApp } from "../../apps/api/src/app";
import { personal } from "../../apps/api/src/personal";
import { classify, configuredProbe } from "../../apps/api/src/connections";
import { evaluate } from "../../packages/policies/src";
import { testAccount } from "../support/account";

test("RF-08 aceita somente a resposta exata do ChatGPT com sucesso", () => {
  expect(classify(0, "Logged in using ChatGPT\n")).toBe("chatgpt");
  expect(classify(1, "Logged in using ChatGPT")).toBe("unavailable");
  expect(classify(0, "API key configured - valor-privado\nAviso")).toBe("other");
  expect(classify(0, "Logged in using access token")).toBe("other");
  expect(classify(1, "Not logged in")).toBe("signedOut");
  expect(classify(0, "Detalhe\nLogged in using ChatGPT")).toBe("unknown");
  expect(classify("ENOENT", "")).toBe("unavailable");
  expect(classify(null, "")).toBe("unavailable");
});
test("RF-08 desativa por padrão e rejeita caminho relativo e sessões aninhadas", () => {
  const config = { ARTURO_CODEX_BIN: "/exemplo/codex", ARTURO_CODEX_USER: "teste" };
  expect(configuredProbe({})).toBeUndefined();
  expect(configuredProbe({ ...config, ARTURO_CODEX_BIN: "codex" })).toBeUndefined();
  for (const flag of ["CODEX_THREAD_ID", "CI", "CODEX_CI"])
    expect(configuredProbe({ ...config, [flag]: "1" })).toBeUndefined();
  expect(configuredProbe(config)?.username).toBe("teste");
});
test("RF-08 exige conta prévia, sessão e origem, filtra a resposta e mantém o bloqueio", async () => {
  const folder = await mkdtemp(join(tmpdir(), "arturo-diagnostic-"));
  const check = vi.fn(async () => "chatgpt" as const);
  const probe = { username: "alice", check };
  const host = "127.0.0.1:3401";
  let app = makeApp(true);
  const call = (
    username: string,
    cookie = "",
    payload: object = {},
    url = "/v1/connections/codex",
    origin = `http://${host}`,
  ) =>
    app.inject({
      method: "POST",
      url,
      headers: { host, origin, "x-arturo": "local", "x-arturo-user": username, cookie },
      payload,
    });
  const create = async (username: string) =>
    String(
      (await call(username, "", testAccount(username), "/v1/register")).headers["set-cookie"],
    ).split(";")[0];
  try {
    await personal(app, 3401, join(folder, "db"), probe);
    const alice = await create("alice");
    const bob = await create("bob");
    expect((await call("alice", alice)).json().status).toBe("disabled");
    await app.close();
    app = makeApp(true);
    await personal(app, 3401, join(folder, "db"), probe);
    expect((await call("alice")).statusCode).toBe(401);
    expect((await call("alice", bob)).statusCode).toBe(401);
    expect((await call("bob", bob)).json().status).toBe("disabled");
    expect((await call("alice", alice, { args: ["exec"] })).statusCode).toBe(400);
    expect((await call("alice", alice, {}, undefined, "https://example.org")).statusCode).toBe(403);
    expect(check).not.toHaveBeenCalled();
    expect((await call("alice", alice)).json()).toEqual({
      status: "chatgpt",
      execution: false,
      quota: null,
    });
    expect((await call("alice", alice)).statusCode).toBe(429);
    expect(check).toHaveBeenCalledTimes(1);
    const input = { mode: "Manual", prompt: "Exemplo", agents: ["ChatGPT"], route: "subscription" };
    expect(evaluate(input).allowed).toBe(false);
    expect(
      (
        await call(
          "alice",
          alice,
          { ...input, project: "Meu projeto", id: crypto.randomUUID() },
          "/v1/tasks",
        )
      ).statusCode,
    ).toBe(403);
  } finally {
    await app.close();
    await rm(folder, { recursive: true, force: true });
  }
}, 30000);

test("RF-08 chama apenas login status com ambiente restrito em um executável fictício", async () => {
  const folder = await mkdtemp(join(tmpdir(), "arturo-fixture-"));
  const path = join(folder, "cli de teste");
  vi.stubEnv("ARTURO_TEST_PRIVATE", "valor-ficticio");
  try {
    const probe = configuredProbe({ ARTURO_CODEX_BIN: path, ARTURO_CODEX_USER: "teste" });
    expect(await probe?.check()).toBe("unavailable");
    await writeFile(
      path,
      `#!/bin/sh
test "$#" -eq 2 && test "$1" = login && test "$2" = status && test -z "$ARTURO_TEST_PRIVATE" || exit 2
echo "Logged in using ChatGPT" >&2
`,
      { mode: 0o700 },
    );
    expect(await probe?.check()).toBe("chatgpt");
  } finally {
    vi.unstubAllEnvs();
    await rm(folder, { recursive: true, force: true });
  }
});
