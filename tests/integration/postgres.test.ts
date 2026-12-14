import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import { makeApp } from "../../apps/api/src/app";
import { database, restrict } from "../../apps/api/src/database";
import { personal } from "../../apps/api/src/personal";
import { version } from "../../package.json";

const url = process.env.ARTURO_TEST_DATABASE_URL;
if (!url || !new URL(url).pathname.endsWith("_test"))
  throw Error("Use ARTURO_TEST_DATABASE_URL e uma base descartável com sufixo _test.");
const target = { url };

test("RN-SEG-02 a aplicação não administra o banco e a transação devolve a conexão limpa", async () => {
  const db = await database(target);
  try {
    await expect(db.query("SELECT * FROM projects LIMIT 0")).rejects.toMatchObject({
      code: "42501",
    });
    await expect(
      db.transaction(async (tx) => {
        await restrict(tx, randomUUID());
        expect((await tx.query("SELECT * FROM projects")).rows).toEqual([]);
        await tx.query("INSERT INTO projects(owner_id,name) VALUES ($1,'Outro')", [randomUUID()]);
      }),
    ).rejects.toMatchObject({ code: "42501" });
    const result = await db.query(
      "SELECT current_user, nullif(current_setting('arturo.owner',true),'') AS owner",
    );
    expect(result.rows).toEqual([{ current_user: "arturo_app", owner: null }]);
  } finally {
    await db.close();
  }
});

test("RF-18 saúde, concorrência por conta, isolamento e retomada após reinício", async () => {
  const host = "127.0.0.1:3401";
  let app = makeApp(true);
  const user = () => ({ username: randomUUID().slice(0, 18), password: randomUUID() });
  const first = user();
  const second = user();
  const request = (path: string, username: string, cookie = "", payload?: object) =>
    app.inject({
      method: payload ? "POST" : "GET",
      url: `/v1/${path}`,
      headers: {
        host,
        origin: `http://${host}`,
        "x-arturo": "local",
        "x-arturo-user": username,
        cookie,
      },
      payload,
    });
  const register = async (account: ReturnType<typeof user>) => {
    const response = await request("register", account.username, "", account);
    expect(response.statusCode).toBe(200);
    return String(response.headers["set-cookie"]).split(";")[0];
  };
  try {
    await personal(app, 3401, target);
    expect((await request("saude", "")).json()).toEqual({
      status: "ok",
      banco: "ok",
      versao: version,
    });
    const [a, b] = await Promise.all([register(first), register(second)]);
    const task = {
      project: "Meu projeto",
      mode: "Manual",
      agents: ["Claude"],
      route: "simulator",
      prompt: "Teste de fila",
    };
    const send = (id: string) => request("tasks", first.username, a, { ...task, id });
    const id = randomUUID();
    const responses = await Promise.all([send(id), send(id)]);
    for (const result of responses) expect(result.json().jobs).toHaveLength(1);
    expect((await send(randomUUID())).statusCode).toBe(409);
    expect((await request("workspace", second.username, b)).json().jobs).toEqual([]);
    expect((await request(`tasks/${id}/pause`, second.username, b, {})).statusCode).toBe(404);
    await app.close();
    app = makeApp(true);
    await personal(app, 3401, target);
    expect((await request("workspace", first.username, a)).json().jobs[0].id).toBe(id);
  } finally {
    await app.close();
  }
}, 15000);
