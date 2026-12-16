import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { test, expect } from "vitest";
import { makeApp } from "../../apps/api/src/app";
import { personal } from "../../apps/api/src/personal";
import { migrate } from "../../apps/api/src/database";
import { postgres } from "../../apps/api/src/postgres";
import { startCluster } from "../release/cluster.mjs";
import { serviceAccount } from "../support/account";

const host = "painel.example.test";
const origin = `https://${host}`;
const headers = { host, origin, "x-forwarded-proto": "https", "x-arturo": "local" };
const previous = "titular";
function api() {
  const app = makeApp("service");
  const call = (path: string, body?: object, cookie = "", owner = previous) =>
    app.inject({
      url: `/v1/${path}`,
      method: body ? "POST" : "GET",
      payload: body,
      headers: { ...headers, cookie, "x-arturo-user": owner },
    });
  return { app, call };
}
function getCookie(result: { cookies: { name: string; value: string }[] }, activation = false) {
  const key = activation ? "__Host-arturo_activation" : "__Host-arturo_session";
  const cookie = result.cookies.find((c) => c.name === key);
  expect(!!cookie && /^[a-f0-9]{64}$/.test(cookie.value)).toBe(true);
  return `${key}=${cookie?.value}`;
}
const advance = (db: ReturnType<typeof postgres>) =>
  db.exec(
    "UPDATE security_events SET occurred_at=occurred_at-interval '61 seconds' WHERE event='code_requested'",
  );

type Cluster = Awaited<ReturnType<typeof startCluster>>;
async function oldDatabase(cluster: Cluster) {
  const db = postgres(cluster.migrator);
  try {
    await db.exec("CREATE TABLE versions(version integer PRIMARY KEY)");
    let version = 0;
    for (const sql of ["001-personal.sql", "002-maestro.sql", "003-studio.sql"]) {
      await db.exec(await readFile(`apps/api/src/${sql}`, "utf8"));
      await db.query("INSERT INTO versions VALUES ($1)", [++version]);
    }
    const id = randomUUID();
    await db.query("INSERT INTO accounts(id,username,salt,digest) VALUES ($1,$2,$3,$4)", [
      id,
      previous,
      randomUUID(),
      randomUUID(),
    ]);
    await db.query("INSERT INTO projects(owner_id,name) VALUES ($1,'Projeto anterior')", [id]);
    await db.query("INSERT INTO sessions VALUES ($1,$2,now()+interval '1 hour')", [
      randomUUID(),
      id,
    ]);
    await db.exec("GRANT SELECT,INSERT ON accounts TO arturo_app");
    return id;
  } finally {
    await db.close();
  }
}

test("RF-26 a migração exige o titular e a ativação só acontece uma vez no navegador correto", async () => {
  const cluster = await startCluster();
  const db = postgres(cluster.migrator);
  const { app, call } = api();
  try {
    const owner = await oldDatabase(cluster);
    const { email } = serviceAccount("inicial");
    const initial = { email, previous };
    await expect(migrate(db, true)).rejects.toMatchObject({ code: "23502" });
    await db.exec("INSERT INTO accounts(username,salt,digest) VALUES ('outra','x','x')");
    await expect(migrate(db, true, initial)).rejects.toMatchObject({ code: "23502" });
    await db.exec("DELETE FROM accounts WHERE username='outra'");
    await expect(migrate(db, true, { email })).rejects.toThrow();
    await expect(migrate(db, true, { email, previous: "ausente" })).rejects.toThrow();
    expect((await db.query("SELECT version FROM versions")).rows).toHaveLength(3);
    await migrate(db, true, initial);
    await expect(migrate(db, true, { email: "outra@example.test", previous })).rejects.toThrow();
    expect((await db.query("SELECT id FROM accounts WHERE is_admin")).rows).toEqual([
      { id: owner },
    ]);
    expect((await db.query("SELECT 1 FROM sessions")).rows).toHaveLength(0);
    let sent = "",
      offline = true;
    const password = `Ç!${randomUUID().slice(0, 8)}`;
    const input = { email, password, confirmation: password };
    await personal(app, 3401, {
      url: cluster.app,
      origin,
      sendCode: async (address, code) => {
        if (offline) throw Error("envio indisponível");
        if (address === email) sent = code;
      },
    });
    expect((await call("register", input)).statusCode).toBe(403);
    expect((await call("login", { username: previous, password })).statusCode).toBe(400);
    expect((await call("login", { email: "outra@example.test", password })).statusCode).toBe(401);
    for (const any of ["x", password]) {
      const login = await call("login", { email: email.toUpperCase(), password: any });
      expect(login.statusCode).toBe(202);
      expect(login.json()).toEqual({ firstAccess: true });
      expect(login.cookies).toHaveLength(0);
    }
    expect((await call("workspace")).statusCode).toBe(401);
    expect(
      (await call("first-access", { ...input, confirmation: `${password}x` })).statusCode,
    ).toBe(400);
    expect((await call("first-access", { ...input, email: "outra@example.test" })).statusCode).toBe(
      400,
    );
    const failed = await call("first-access", input);
    expect(failed.statusCode).toBe(503);
    expect(failed.cookies).toHaveLength(0);
    expect((await db.query("SELECT 1 FROM activations")).rows).toHaveLength(0);
    offline = false;
    await advance(db);
    const start = await call("first-access", input);
    expect(start.statusCode).toBe(200);
    expect(start.json()).toEqual({ ok: true });
    expect(/^\d{6}$/.test(sent)).toBe(true);
    const browser = getCookie(start, true);
    for (const protection of ["Secure", "HttpOnly", "SameSite=Strict", "Path=/", "Max-Age=600"])
      expect(String(start.headers["set-cookie"]).includes(protection)).toBe(true);
    expect((await call("workspace", undefined, browser)).statusCode).toBe(401);
    expect((await call("first-access/confirm", { code: sent })).statusCode).toBe(400);
    expect((await call("first-access/resend", {}, browser)).statusCode).toBe(429);
    await advance(db);
    const renewed = await call("first-access/resend", {}, browser);
    const next = getCookie(renewed, true);
    expect(next !== browser).toBe(true);
    expect((await call("first-access/confirm", { code: sent }, browser)).statusCode).toBe(400);
    const firstCode = sent;
    await advance(db);
    offline = true;
    expect((await call("first-access/resend", {}, next)).statusCode).toBe(503);
    offline = false;
    await advance(db);
    const other = getCookie(await call("first-access", input), true);
    expect((await db.query("SELECT 1 FROM activations")).rows).toHaveLength(2);
    const confirm = () => call("first-access/confirm", { code: firstCode }, next);
    const results = await Promise.all([confirm(), confirm()]);
    expect(results.map((r) => r.statusCode).sort()).toEqual([200, 400]);
    expect((await call("first-access/confirm", { code: sent }, other)).statusCode).toBe(400);
    const granted = results.find((r) => r.statusCode === 200);
    if (!granted) throw Error("Sessão ausente");
    expect(String(granted.headers["set-cookie"]).includes("Max-Age=28800")).toBe(true);
    const cookie = getCookie(granted);
    expect((await call("workspace", undefined, cookie)).json().projects).toEqual([
      "Projeto anterior",
    ]);
    expect((await confirm()).statusCode).toBe(400);
    await migrate(db, true, initial);
    expect((await call("login", { email, password: "x" })).statusCode).toBe(401);
    expect((await call("first-access", input)).statusCode).toBe(400);
    expect((await call("login", { email, password })).statusCode).toBe(200);
    expect((await db.query("SELECT 1 FROM activations")).rows).toHaveLength(0);
    const events = (await db.query("SELECT * FROM security_events")).rows;
    expect(events.filter((e) => e.event === "activated")).toHaveLength(1);
    expect(events.every((e) => Object.keys(e).sort().join() === "event,occurred_at,owner_id")).toBe(
      true,
    );
  } finally {
    await app.close();
    await db.close();
    cluster.stop();
  }
}, 45000);

test("RN-SEG-06 vence o código no banco, limita erros e mantém o bloqueio depois de reiniciar", async () => {
  const cluster = await startCluster();
  const db = postgres(cluster.migrator);
  const input = serviceAccount("cadastro");
  let { app, call } = api();
  let sent = "";
  const config = {
    url: cluster.app,
    origin,
    sendCode: async (_address: string, code: string) => {
      sent = code;
    },
  };
  try {
    await migrate(db, true, { email: input.email });
    await personal(app, 3401, config);
    let browser = getCookie(await call("first-access", input), true);
    const confirm = (code: string) => call("first-access/confirm", { code }, browser);
    await db.exec("UPDATE activations SET expires_at=now()");
    await advance(db);
    expect((await confirm(sent)).statusCode).toBe(400);
    browser = getCookie(await call("first-access", input), true);
    const wrong = String((Number(sent) + 1) % 1000000).padStart(6, "0");
    for (let i = 0; i < 5; i++) expect((await confirm(wrong)).statusCode).toBe(400);
    expect((await confirm(sent)).statusCode).toBe(400);
    await app.close();
    ({ app, call } = api());
    await personal(app, 3401, config);
    expect((await call("first-access", input)).statusCode).toBe(429);
    expect((await db.query("SELECT 1 FROM sessions")).rows).toHaveLength(0);
    expect(
      (await db.query("SELECT 1 FROM accounts WHERE confirmed_at IS NOT NULL")).rows,
    ).toHaveLength(0);
  } finally {
    await app.close();
    await db.close();
    cluster.stop();
  }
}, 45000);

test("RN-SEG-07 bloqueio por conta, troca, três sessões, inatividade e teto absoluto", async () => {
  const cluster = await startCluster();
  const db = postgres(cluster.migrator);
  let { app, call } = api();
  const input = serviceAccount("perfil");
  try {
    await migrate(db, true, { email: input.email });
    let code = "";
    await personal(app, 3401, {
      url: cluster.app,
      origin,
      sendCode: async (_address, value) => {
        code = value;
      },
    });
    const browser = getCookie(await call("first-access", input), true);
    const initial = await call("first-access/confirm", { code }, browser);
    const username = initial.json().username;
    const login = (password: string) => call("login", { email: input.email, password });
    const status = (cookie: string, touch = false) =>
      call("session", touch ? {} : undefined, cookie, username);
    for (let i = 0; i < 4; i++) expect((await login("x")).statusCode).toBe(401);
    expect((await login("x")).statusCode).toBe(429);
    await app.close();
    ({ app, call } = api());
    await personal(app, 3401, { url: cluster.app, origin });
    expect((await login(input.password)).statusCode).toBe(429);
    await db.exec("UPDATE accounts SET locked_until=now()-interval '1 second'");
    const cookies = [getCookie(initial)];
    for (let i = 0; i < 3; i++) cookies.push(getCookie(await login(input.password)));
    expect((await status(cookies[0])).statusCode).toBe(401);
    for (const c of cookies.slice(1)) expect((await status(c)).statusCode).toBe(200);
    const chosen = `M!${randomUUID().slice(0, 6)}`;
    const change = (current: string, password: string) =>
      call("password", { current, password, confirmation: password }, cookies[3], username);
    expect((await change(input.password, input.password)).statusCode).toBe(400);
    expect((await change(input.password, input.email)).statusCode).toBe(400);
    expect((await change("x", chosen)).statusCode).toBe(400);
    const fresh = getCookie(await change(input.password, chosen));
    for (const c of cookies) expect((await status(c)).statusCode).toBe(401);
    await db.exec("UPDATE sessions SET last_used=now()-interval '59 minutes'");
    expect((await status(fresh)).json().idle).toBeLessThanOrEqual(60);
    const post = (path: string, body: object) => call(path, body, fresh, username);
    expect((await post("studio", { action: "read", project: "Meu projeto" })).statusCode).toBe(200);
    expect((await post("maestro", { action: "list" })).statusCode).toBe(200);
    expect((await status(fresh)).json().idle).toBeLessThanOrEqual(60);
    expect(
      (
        await post("studio", {
          action: "note",
          project: "Meu projeto",
          revision: 0,
          text: "Alteração",
        })
      ).statusCode,
    ).toBe(200);
    expect((await status(fresh)).json().idle).toBeGreaterThan(3500);
    await db.exec("UPDATE sessions SET last_used=now()-interval '59 minutes'");
    expect(
      (await post("maestro", { action: "add", provider: "Claude", label: "Apoio" })).statusCode,
    ).toBe(200);
    expect((await status(fresh)).json().idle).toBeGreaterThan(3500);
    await db.exec("UPDATE sessions SET last_used=now()-interval '59 minutes'");
    expect((await status(fresh, true)).json().idle).toBe(3600);
    await db.exec("UPDATE sessions SET last_used=now()-interval '1 hour'");
    expect((await status(fresh, true)).statusCode).toBe(401);
    expect((await login(input.password)).statusCode).toBe(401);
    const last = getCookie(await login(chosen));
    await db.exec("UPDATE sessions SET expires_at=now()");
    expect((await status(last, true)).statusCode).toBe(401);
    expect((await db.query("SELECT 1 FROM sessions")).rows).toHaveLength(0);
  } finally {
    await app.close();
    await db.close();
    cluster.stop();
  }
}, 45000);
