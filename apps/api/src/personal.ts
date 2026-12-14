import metadata from "../../../package.json" with { type: "json" };
import { studio, type Station } from "./studio";
import { maestro } from "./maestro";
import type { AccountProbe } from "./connections";
import type { Probe } from "./connections";
import { readFile } from "node:fs/promises";
import cookie from "@fastify/cookie";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import {
  type Diagnostic,
  diagnostic,
  checkConnection,
  credentials,
  newProject,
  newTask,
  taskId,
} from "@arturo/contracts";
import { evaluate } from "@arturo/policies";
import { authenticate, digest, issue, session } from "./auth";
import { database, restrict, setPaused, snapshot } from "./database";

const key = "arturo_session";
const invalid = { message: "Revise os dados informados." };
const forbidden = { message: "Entre novamente para acessar este espaço." };
const token = (req: FastifyRequest) => req.cookies[key] ?? "";
export async function personal(
  app: FastifyInstance,
  port: number,
  directory?: string | { url: string },
  probe?: Probe,
  profiles?: AccountProbe,
  station?: Station,
) {
  const db = await database(directory);
  app.addHook("onClose", async () => {
    await db.close();
  });
  app.register(cookie);
  app.get("/v1/saude", async (_, res) => {
    const ok = await db.query("SELECT 1 FROM versions LIMIT 1").then(
      (result) => result.rows.length === 1,
      () => false,
    );
    return res.code(ok ? 200 : 503).send({
      status: ok ? "ok" : "degradado",
      versao: metadata.version,
      banco: ok ? "ok" : "fora",
    });
  });
  const host = `127.0.0.1:${port}`;
  app.addHook("onRequest", async (req, res) => {
    res.header("Cache-Control", "no-store").header("X-Content-Type-Options", "nosniff");
    if (
      req.headers.host !== host ||
      (req.method !== "GET" &&
        (req.headers.origin !== `http://${host}` || req.headers["x-arturo"] !== "local"))
    ) {
      return res.code(403).send(invalid);
    }
  });
  app.setErrorHandler((err, _resReq, res) => {
    const status = (err as { statusCode?: number }).statusCode;
    if (status && status >= 400 && status < 500) return res.code(status).send(invalid);
    return res.code(500).send({ message: "Falha no armazenamento local. Tente novamente." });
  });
  app.get("/", async (_, res) => {
    const html = await readFile(new URL("../../web/dist/index.html", import.meta.url), "utf8");
    return res
      .type("text/html; charset=utf-8")
      .header(
        "Content-Security-Policy",
        "frame-ancestors 'none'; connect-src 'self'; object-src 'none'",
      )
      .send(
        html
          .replace("connect-src 'none'", "connect-src 'self'")
          .replace("<html ", '<html data-arturo="local" '),
      );
  });
  const attempts: number[] = [];
  for (const action of ["register", "login"]) {
    app.post(`/v1/${action}`, async (req, res) => {
      const parsed = credentials.safeParse(req.body);
      if (!parsed.success) return res.code(400).send(invalid);
      const now = Date.now();
      while (attempts.length && attempts[0] <= now - 60000) attempts.shift();
      if (attempts.length >= 10)
        return res.code(429).send({ message: "Aguarde um minuto antes de tentar novamente." });
      attempts.push(now);
      const { username, password } = parsed.data;
      const account = await authenticate(db, username, password, action === "register");
      if (!account)
        return res.code(401).send({
          message:
            action === "register"
              ? "Nome indisponível. Escolha outro."
              : "Usuário ou senha inválidos.",
        });
      const raw = await issue(db, account.id, token(req));
      res.setCookie(key, raw, { httpOnly: true, sameSite: "strict", path: "/v1", maxAge: 43200 });
      return { username };
    });
  }
  app.post("/v1/logout", async (req, res) => {
    await db.query("DELETE FROM sessions WHERE digest=$1", [digest(token(req))]);
    res.clearCookie(key, { path: "/v1" });
    return { ok: true };
  });
  // A conta já precisa existir na inicialização. Um cadastro posterior não pode reivindicar a CLI.
  const permittedId =
    probe &&
    (await db.query<{ id: string }>("SELECT id FROM accounts WHERE username=$1", [probe.username]))
      .rows[0]?.id;
  let checking = false;
  let nextCheck = 0;
  app.post("/v1/connections/codex", async (req, res) => {
    const user = await session(db, token(req));
    if (!user || user.username !== req.headers["x-arturo-user"])
      return res.code(401).send(forbidden);
    if (!checkConnection.safeParse(req.body).success) return res.code(400).send(invalid);
    const report = (status: Diagnostic["status"]) =>
      diagnostic.parse({ status, execution: false, quota: null });
    if (!probe || user.id !== permittedId) return report("disabled");
    if (checking || Date.now() < nextCheck)
      return res
        .code(429)
        .send({ message: "Aguarde alguns segundos antes de verificar novamente." });
    checking = true;
    nextCheck = Date.now() + 5000;
    try {
      return report(await probe.check());
    } catch {
      return report("unavailable");
    } finally {
      checking = false;
    }
  });
  await maestro(app, db, key, probe, profiles);
  await studio(app, db, key, station);
  async function workspace(req: FastifyRequest, res: FastifyReply) {
    const user = await session(db, token(req));
    if (
      !user ||
      (req.headers["x-arturo-user"] !== user.username &&
        (req.method !== "GET" || req.headers["x-arturo-user"]))
    )
      return res.code(401).send(forbidden);
    const result = await db.transaction(async (tx) => {
      await restrict(tx, user.id);
      if (req.method === "GET") return snapshot(tx, user.username);
      if (req.routeOptions.url === "/v1/projects") {
        const parsed = newProject.safeParse(req.body);
        if (!parsed.success) return { status: 400, ...invalid };
        const created = await tx.query(
          "INSERT INTO projects(owner_id,name) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING id",
          [user.id, parsed.data.name],
        );
        if (!created.rows.length)
          return { status: 409, message: "Já existe um projeto com esse nome." };
      } else {
        const { jobs, maestro: preset } = await snapshot(tx, user.username);
        const running = jobs.find((job) => !job.paused && job.progress < 100);
        const busy = { status: 409, message: "Pause a tarefa atual antes de continuar." };
        if (req.routeOptions.url === "/v1/tasks") {
          const parsed = newTask.safeParse(req.body);
          if (!parsed.success) return { status: 400, ...invalid };
          const { id, project, attachment, ...input } = parsed.data;
          if (!evaluate(input).allowed)
            return { status: 403, message: "Somente simulações locais são aceitas." };
          const previous = jobs.find((j) => j.id === id);
          if (previous) {
            if (
              previous.prompt !== input.prompt ||
              previous.project !== project ||
              previous.mode !== input.mode ||
              previous.attachment !== attachment ||
              JSON.stringify(previous.agents) !== JSON.stringify(input.agents)
            )
              return { status: 409, message: "Identificador já utilizado." };
            return snapshot(tx, user.username);
          }
          if (running) return busy;
          const saved = await tx.query(
            `INSERT INTO tasks(owner_id,id,project_id,payload)
     SELECT owner_id,$1,id,$2::jsonb FROM projects WHERE name=$3 RETURNING id`,
            [
              id,
              JSON.stringify({
                prompt: input.prompt,
                mode: input.mode,
                agents: input.agents,
                attachment,
                orchestration: preset
                  ? {
                      profile: preset.preferences.profile,
                      models: input.agents.map((a) => preset.preferences.models[a]),
                    }
                  : undefined,
              }),
              project,
            ],
          );
          if (!saved.rows.length) return { status: 404, message: "Projeto não encontrado." };
        } else {
          const { id, action } = req.params as { id: string; action: string };
          if (!taskId.safeParse(id).success || !["pause", "resume"].includes(action))
            return { status: 400, ...invalid };
          if (action === "resume" && running && running.id !== id) return busy;
          const task = jobs.find((j) => j.id === id);
          if (!task) return { status: 404, message: "Tarefa não encontrada." };
          if (task.progress < 100) await setPaused(tx, id, action === "pause");
        }
      }
      return snapshot(tx, user.username);
    });
    if ("status" in result) return res.code(result.status).send({ message: result.message });
    return result;
  }
  app.get("/v1/workspace", workspace);
  for (const path of ["/v1/projects", "/v1/tasks", "/v1/tasks/:id/:action"])
    app.post(path, workspace);
}
