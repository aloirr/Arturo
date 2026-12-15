import { test, expect } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { makeApp } from "../../apps/api/src/app";
import { personal } from "../../apps/api/src/personal";
import type { Engine } from "../../apps/api/src/local";
import { eligibleLocal } from "../../packages/policies/src";
import type { Studio, Phase } from "../../packages/contracts/src";
import { testAccount } from "../support/account";

const project = "Meu projeto";
const work = {
  id: crypto.randomUUID(),
  project,
  prompt: "Calcular",
  route: "offline",
  mode: "team",
  memory: true,
  approval: true,
  schedule: null,
};
test("RN-CUSTO-009 a rota local não admite API, URL, chave ou comando", () => {
  expect(eligibleLocal(work, true)).toBe(true);
  expect(eligibleLocal(work, false)).toBe(false);
  for (const patch of [
    { route: "paid" },
    { route: "unknown" },
    { route: "subscription" },
    { url: "https://example.org" },
    { key: "teste" },
    { command: "exec" },
    { mode: "outra" },
    { schedule: "0000-01-01T00:00:00.000Z" },
  ])
    expect(eligibleLocal({ ...work, ...patch }, true)).toBe(false);
});

test("RF-13 a RF-16 caderno, agendamento, aprovação, retomada e isolamento de contas", async () => {
  const dir = await mkdtemp(join(tmpdir(), "arturo-runs-"));
  let app = makeApp(true);
  let cookie = "";
  const host = "127.0.0.1:3494";
  const call = (payload: object, url = "/v1/studio", username = "alice", token = cookie) =>
    app.inject({
      url,
      method: "POST",
      payload,
      headers: {
        host,
        origin: `http://${host}`,
        "x-arturo": "local",
        "x-arturo-user": username,
        cookie: token,
      },
    });
  const register = async (username: string) =>
    String(
      (await call(testAccount(username), "/v1/register", username, "")).headers["set-cookie"],
    ).split(";")[0];
  const list = { action: "read", project };
  const read = async () => (await call(list)).json<Studio>();
  const add = { action: "create", work };
  const control = (operation: string, id = work.id) =>
    call({ action: "control", project, id, operation });
  const until = async (phase: Phase) => {
    for (let i = 0; i < 160; i++) {
      const [run] = (await read()).runs;
      if (run?.phase === phase) return run;
      await delay(30);
    }
    throw Error(`Estado esperado: ${phase}`);
  };
  const prompts: string[] = [];
  let fail = true,
    block = false,
    concurrent = 0,
    peak = 0;
  const engine: Engine = {
    name: "Teste",
    async generate(text, emit, signal) {
      prompts.push(text);
      concurrent++;
      peak = Math.max(concurrent, peak);
      try {
        emit("Parcial");
        if (block)
          await new Promise<void>((resolve) =>
            signal.addEventListener("abort", () => resolve(), { once: true }),
          );
        await delay(25);
        if (fail && text.startsWith("Revise")) {
          fail = false;
          throw Error("erro privado");
        }
        emit(" · resposta completa");
      } finally {
        concurrent--;
      }
    },
  };
  const restart = async () => {
    await app.close();
    app = makeApp(true);
    await personal(app, 3494, join(dir, "db"), undefined, undefined, { engine, username: "alice" });
  };
  try {
    await personal(app, 3494, join(dir, "db"));
    cookie = await register("alice");
    const bob = await register("bob");
    expect((await call(add)).statusCode).toBe(403);
    await restart();
    expect((await call(list, undefined, "alice", bob)).statusCode).toBe(401);
    expect((await call(add, undefined, "bob", bob)).statusCode).toBe(403);
    expect((await call({ ...add, work: { ...work, route: "paid" } })).statusCode).toBe(400);
    const note = { action: "note", project, text: "Exemplo salvo", revision: 0 };
    expect((await call(note)).json().revision).toBe(1);
    expect((await call(note)).statusCode).toBe(409);
    expect((await call(list, undefined, "bob", bob)).json().note).toBe("");
    await call({ name: "Segundo" }, "/v1/projects");
    expect((await call({ ...list, project: "Segundo" })).json().note).toBe("");
    await Promise.all([call(add), call(add)]);
    expect((await read()).runs).toHaveLength(1);
    expect((await call({ ...add, work: { ...work, prompt: "outro" } })).statusCode).toBe(409);
    const failed = await until("failed");
    expect(failed.pieces.map((p) => p.role)).toEqual(["Plano", "Proposta"]);
    expect(peak).toBe(2);
    expect(JSON.stringify(failed)).not.toContain("erro privado");
    expect(prompts[0]).toContain(note.text);
    expect((await call(list, undefined, "bob", bob)).json().runs).toHaveLength(0);
    await control("resume");
    const ready = await until("review");
    expect(ready.pieces).toHaveLength(4);
    expect(prompts.filter((t) => t.startsWith("Planeje"))).toHaveLength(1);
    expect(prompts.filter((t) => t.startsWith("Use o plano"))).toHaveLength(1);
    expect((await control("approve")).json().runs[0].phase).toBe("done");
    expect((await control("resume")).statusCode).toBe(409);
    const id = crypto.randomUUID();
    const future = { ...work, id, schedule: new Date(Date.now() + 3600000).toISOString() };
    const queue = (await call({ action: "create", work: future })).json<Studio>();
    expect(queue.runs[0].phase).toBe("queued");
    expect(queue.runs[0].context).toContain("resposta completa");
    await control("pause", id);
    await control("cancel", id);
    block = true;
    const next = {
      ...work,
      id: crypto.randomUUID(),
      memory: false,
      approval: false,
      mode: "direct",
    };
    await call({ action: "create", work: next });
    expect((await until("running")).context).toBe("");
    await restart();
    await until("paused");
    block = false;
    await control("resume", next.id);
    await until("done");
    expect((await read()).runs[1].phase).toBe("cancelled");
    const before = prompts.length;
    const due = {
      ...next,
      id: crypto.randomUUID(),
      schedule: new Date(Date.now() + 1500).toISOString(),
    };
    expect((await call({ action: "create", work: due })).statusCode).toBe(200);
    await delay(200);
    expect(prompts).toHaveLength(before);
    await restart();
    const finished = await until("done");
    expect(finished.id).toBe(due.id);
    expect(Date.now()).toBeGreaterThanOrEqual(Date.parse(due.schedule));
    expect(prompts).toHaveLength(before + 1);
    const subset = (await call({ ...list, watch: [due.id] })).json<Studio>();
    expect(subset.runs).toHaveLength(1);
    expect(subset.runs[0].id).toBe(due.id);
    const ids = Array.from({ length: 33 }, () => crypto.randomUUID());
    for (const slot of ids.slice(0, 32)) {
      expect((await call({ action: "create", work: { ...future, id: slot } })).statusCode).toBe(
        200,
      );
    }
    const extra = { action: "create", work: { ...future, id: ids[32] } };
    expect((await call(extra)).statusCode).toBe(409);
    expect((await control("pause", ids[0])).statusCode).toBe(200);
    expect((await call(extra)).statusCode).toBe(200);
    expect((await control("resume", ids[0])).statusCode).toBe(409);
    await control("cancel", ids[1]);
    expect((await control("resume", ids[0])).statusCode).toBe(200);
  } finally {
    await app.close();
    await rm(dir, { recursive: true, force: true });
  }
}, 45000);
