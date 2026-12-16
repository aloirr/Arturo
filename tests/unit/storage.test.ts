import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID, randomBytes, scryptSync } from "node:crypto";
import { expect, test } from "vitest";
import { makeApp } from "../../apps/api/src/app";
import { personal } from "../../apps/api/src/personal";
import { database, restrict } from "../../apps/api/src/database";
import { authenticate, issue, session } from "../../apps/api/src/auth";
import { testAccount } from "../support/account";

test("RN-SEG-01 o papel restrito não lê os dados de outro proprietário", async () => {
  const db = await database();
  try {
    const owner = randomUUID();
    await db.query("INSERT INTO accounts VALUES ($1,'alice','x','x')", [owner]);
    await db.query("INSERT INTO projects(owner_id,name) VALUES ($1,'Restrito')", [owner]);
    await db.transaction(async (tx) => {
      await restrict(tx, randomUUID());
      expect((await tx.query("SELECT * FROM projects")).rows).toHaveLength(0);
    });
    await expect(
      db.transaction(async (tx) => {
        await restrict(tx, randomUUID());
        await tx.query("INSERT INTO projects(owner_id,name) VALUES ($1,'Inválido')", [owner]);
      }),
    ).rejects.toThrow(/row-level security/);
  } finally {
    await db.close();
  }
}, 20000);
test("RF-04/05 sessão, custo, idempotência, isolamento e reinício do banco", async () => {
  const dir = await mkdtemp(join(tmpdir(), "arturo-pg-"));
  const host = "127.0.0.1:3401";
  let app = makeApp(true);
  const call = (path: string, body?: object, cookie = "", username = "alice") =>
    app.inject({
      url: `/v1/${path}`,
      method: body ? "POST" : "GET",
      payload: body,
      headers: {
        host,
        origin: `http://${host}`,
        "x-arturo": "local",
        "x-arturo-user": username,
        cookie,
      },
    });
  const alice = testAccount("alice");
  try {
    await personal(app, 3401, join(dir, "db"));
    expect((await call("workspace")).statusCode).toBe(401);
    expect(
      (await app.inject({ method: "POST", url: "/v1/register", headers: { host }, payload: alice }))
        .statusCode,
    ).toBe(403);
    const tooShort = { ...alice, password: alice.password.slice(0, 7) };
    expect((await call("register", tooShort)).statusCode).toBe(400);
    const login = await call("register", alice);
    expect(login.statusCode).toBe(200);
    const cookie = String(login.headers["set-cookie"]).split(";")[0];
    expect(login.headers["set-cookie"]).toContain("HttpOnly");
    expect((await call("projects", { name: "Orçamento" }, cookie)).statusCode).toBe(200);
    expect((await call("projects", { name: "Orçamento" }, cookie)).statusCode).toBe(409);
    const task = {
      id: randomUUID(),
      mode: "Manual",
      agents: ["Claude"],
      project: "Orçamento",
      prompt: "Análise local",
      route: "simulator",
    };
    expect((await call("tasks", { ...task, route: "paid" }, cookie)).statusCode).toBe(403);
    const responses = await Promise.all([call("tasks", task, cookie), call("tasks", task, cookie)]);
    for (const response of responses) expect(response.json().jobs).toHaveLength(1);
    expect((await call("tasks", { ...task, id: randomUUID() }, cookie)).statusCode).toBe(409);
    expect((await call(`tasks/${task.id}/pause`, {}, cookie)).json().jobs[0].paused).toBe(true);
    await app.close();
    app = makeApp(true);
    await personal(app, 3401, join(dir, "db"));
    const state = (await call("workspace", undefined, cookie)).json();
    expect(state.jobs[0]).toMatchObject({
      project: task.project,
      prompt: task.prompt,
      paused: true,
    });
    const bob = String((await call("register", testAccount("bob"))).headers["set-cookie"]).split(
      ";",
    )[0];
    expect((await call("workspace", undefined, bob, "bob")).json().jobs).toEqual([]);
    expect((await call(`tasks/${task.id}/resume`, {}, bob, "bob")).statusCode).toBe(404);
    expect((await call("tasks", task, bob, "bob")).statusCode).toBe(404);
    expect((await call("projects", { name: "Outra aba" }, bob, "alice")).statusCode).toBe(401);
    expect((await call("logout", {}, cookie)).statusCode).toBe(200);
    expect((await call("workspace", undefined, cookie)).statusCode).toBe(401);
    const wrong = { ...alice, password: `${alice.password}!` };
    expect((await call("login", wrong)).statusCode).toBe(401);
    expect((await call("login", alice)).statusCode).toBe(200);
  } finally {
    await app.close();
    await rm(dir, { recursive: true, force: true });
  }
}, 30000);

test("RN-SEG-01 invalida a sessão anterior e recusa uma sessão vencida", async () => {
  const db = await database();
  try {
    const owner = randomUUID();
    await db.query("INSERT INTO accounts VALUES ($1,'alice','x','x')", [owner]);
    const first = await issue(db, owner, "");
    const second = await issue(db, owner, first);
    expect(await session(db, first)).toBeUndefined();
    expect(await session(db, second)).toMatchObject({ id: owner });
    await db.exec("UPDATE sessions SET expires_at=now()-interval '1 second'");
    expect(await session(db, second)).toBeUndefined();
  } finally {
    await db.close();
  }
}, 20000);

test("RN-SEG-05 uma conta pessoal da 0.7.0 mantém senha scrypt e projeto", async () => {
  const db = await database();
  try {
    const { username, password } = testAccount("anterior");
    const salt = randomBytes(16).toString("hex");
    const secret = scryptSync(password, salt, 64, {
      N: 32768,
      r: 8,
      p: 3,
      maxmem: 64 * 1024 * 1024,
    }).toString("hex");
    const owner = randomUUID();
    await db.query("INSERT INTO accounts(id,username,salt,digest) VALUES ($1,$2,$3,$4)", [
      owner,
      username,
      salt,
      secret,
    ]);
    await db.query("INSERT INTO projects(owner_id,name) VALUES ($1,'Anterior')", [owner]);
    const login = (value: string) => authenticate(db, username, value, false, "", "arturo_session");
    expect(await login("x")).toBe("denied");
    const result = await login(password);
    if (typeof result === "string") throw Error("Sessão da conta pessoal ausente");
    const user = await session(db, result.token);
    expect(user?.id).toBe(owner);
    await db.transaction(async (tx) => {
      await restrict(tx, owner);
      expect((await tx.query("SELECT name FROM projects")).rows).toEqual([{ name: "Anterior" }]);
    });
  } finally {
    await db.close();
  }
}, 30000);
