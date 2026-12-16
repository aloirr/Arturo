import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import { makeApp } from "../../apps/api/src/app";
import { database, restrict } from "../../apps/api/src/database";
import { personal } from "../../apps/api/src/personal";
import { version } from "../../package.json";
import { serviceAccount } from "../support/account";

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
  const user = () => ({ ...serviceAccount(randomUUID().slice(0, 18)), username: "" });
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
    const { email, password, confirmation } = account;
    const response = await request("register", "", "", { email, password, confirmation });
    account.username = response.json().username;
    expect(response.statusCode).toBe(200);
    return String(response.headers["set-cookie"]).split(";")[0];
  };
  try {
    await personal(app, 3401, target);
    expect((await request("saude", "")).json()).toEqual({
      status: "ok",
      banco: "ok",
      versao: version,
      modo: "operacao",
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

test("RF-19 o serviço via proxy só aceita contas existentes e mantém o caderno separado por projeto", async () => {
  const user = serviceAccount(randomUUID().slice(0, 12));
  let username = "";
  const direct = makeApp("service");
  const local = "127.0.0.1:3401";
  const host = "arturo.example";
  const origin = `https://${host}`;
  const before = { host: local, origin: `http://${local}`, "x-arturo": "local" };
  await personal(direct, 3401, target);
  try {
    const created = await direct.inject({
      url: "/v1/register",
      method: "POST",
      headers: before,
      payload: user,
    });
    expect(created.statusCode).toBe(200);
    username = created.json().username;
    expect(created.headers["set-cookie"]).not.toContain("__Host-");
  } finally {
    await direct.close();
  }

  const app = makeApp("service");
  const headers = {
    host,
    origin,
    "x-forwarded-proto": "https",
    "x-arturo": "local",
    "x-arturo-user": username,
  };
  let cookie = "";
  const post = (path: string, payload: object) =>
    app.inject({
      url: `/v1/${path}`,
      method: "POST",
      headers: { ...headers, cookie },
      payload,
    });
  try {
    await personal(app, 3401, { ...target, origin });
    expect((await app.inject({ url: "/v1/saude", headers: before })).statusCode).toBe(403);
    expect((await post("register", user)).statusCode).toBe(403);
    const session = await post("login", { email: user.email, password: user.password });
    expect(session.statusCode).toBe(200);
    const header = String(session.headers["set-cookie"]);
    for (const part of [
      "__Host-arturo_session=",
      "Path=/;",
      "Secure",
      "HttpOnly",
      "SameSite=Strict",
    ])
      expect(header).toContain(part);
    cookie = header.split(";")[0];
    expect((await post("projects", { name: "Segundo" })).statusCode).toBe(200);
    const update = { action: "note", project: "Meu projeto", revision: 0, text: "Novo rascunho" };
    const responses = await Promise.all([
      post("studio", update),
      post("studio", { ...update, text: "Outra aba" }),
    ]);
    expect(responses.map((r) => r.statusCode).sort()).toEqual([200, 409]);
    const read = (project: string) => post("studio", { action: "read", project });
    expect((await read("Meu projeto")).json()).toMatchObject({ revision: 1, engine: null });
    expect((await read("Segundo")).json()).toMatchObject({ revision: 0, note: "" });
    expect((await post("connections/codex", {})).json()).toMatchObject({
      status: "disabled",
      execution: false,
    });
    expect((await post("logout", {})).headers["set-cookie"]).toContain("Secure");
    expect((await read("Segundo")).statusCode).toBe(401);
  } finally {
    await app.close();
  }
}, 15000);
