import { localEngine } from "../../apps/api/src/local";
import { makeApp } from "../../apps/api/src/app";
import { personal } from "../../apps/api/src/personal";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mkdtemp, rm } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { strict as assert } from "node:assert";
import type { Run } from "../../packages/contracts/src";
import { testAccount } from "../support/account";

const engine = await localEngine(process.env.ARTURO_ENGINE);
if (!engine) throw Error("Modelo local ausente");
const dir = await mkdtemp(join(tmpdir(), "arturo-smoke-"));
const host = "127.0.0.1:3495";
let app = makeApp(true);
let cookie = "";
const username = "arturoteste";
const project = "Meu projeto";
const call = async (payload: object, url = "/v1/studio") => {
  const response = await app.inject({
    url,
    method: "POST",
    payload,
    headers: {
      host,
      origin: `http://${host}`,
      "x-arturo": "local",
      "x-arturo-user": username,
      cookie,
    },
  });
  assert.equal(response.statusCode, 200);
  return response;
};
try {
  await personal(app, 3495, join(dir, "db"));
  const login = await call(testAccount(username), "/v1/register");
  cookie = String(login.headers["set-cookie"]).split(";")[0];
  await app.close();
  app = makeApp(true);
  await personal(app, 3495, join(dir, "db"), undefined, undefined, { username, engine });
  await call({ action: "note", project, revision: 0, text: "Respostas curtas em português." });
  for (const mode of ["direct", "team"]) {
    const id = crypto.randomUUID();
    const prompt =
      mode === "direct"
        ? "Quanto é 13 + 8? Responda somente com o número."
        : "Dê um exemplo de soma que resulta em 21. Use uma única frase.";
    await call({
      action: "create",
      work: {
        id,
        route: "offline",
        mode,
        approval: true,
        memory: true,
        schedule: null,
        project,
        prompt,
      },
    });
    const start = Date.now();
    for (;;) {
      await delay(300);
      const run: Run = (await call({ action: "read", project })).json().runs[0];
      assert.equal(run.id, id);
      assert.ok(Date.now() - start < 390000);
      if (run.phase === "queued" || run.phase === "running") continue;
      assert.equal(run.phase, "review");
      assert.equal(run.pieces.length, mode === "direct" ? 1 : 4);
      assert.ok(run.pieces.every((p) => p.finished && p.body.trim()));
      if (mode === "direct") assert.match(run.pieces[0].body, /21/);
      else assert.match(run.context, /21/);
      console.log(
        mode,
        Date.now() - start,
        "ms",
        run.pieces.map((p) => p.role),
        run.pieces.at(-1)?.body.slice(0, 170),
      );
      const result = await call({ action: "control", project, id, operation: "approve" });
      assert.equal(result.json().runs[0].phase, "done");
      break;
    }
  }
} finally {
  await app.close();
  await rm(dir, { recursive: true, force: true });
}
