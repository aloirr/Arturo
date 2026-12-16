import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { generateKeyPairSync, sign } from "node:crypto";
import { once } from "node:events";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:net";
import { request as httpRequest } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { archiveName, json, revision } from "../../apps/api/manifest.mjs";
import { localMailbox, initialEmail } from "./first-access.mjs";
import { serviceAccount } from "../support/account.ts";
import { proxy, checkBrowser } from "./browser.mjs";
import { startCluster } from "./cluster.mjs";

const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
assert.equal(git("status", "--porcelain"), "", "Use um checkout limpo.");
const sha = git("rev-parse", "HEAD");
const { version } = JSON.parse(readFileSync("package.json"));
const artifact = archiveName(version, sha);
const folder = resolve("dist", sha);
const evidence = resolve("test-results", "servico", sha);
const root = mkdtempSync(join(tmpdir(), "arturo-ensaio-"));
const staging = join(root, "candidato");
const accepted = join(root, "conferido");
const env = { PATH: process.env.PATH, HOME: root, LANG: "C.UTF-8" };
const children = new Set();
const steps = [];
const done = (name) => {
  steps.push(name);
  console.log("OK", name);
};

function verifyPackage() {
  // A assinatura de teste e a aprovação fictícia ficam fora de dist e nunca são promovidas.
  mkdirSync(staging);
  for (const file of [artifact, "SHA256SUMS"])
    copyFileSync(join(folder, file), join(staging, file));
  const keyfile = join(root, "teste.pub");
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  writeFileSync(keyfile, publicKey.export({ type: "spki", format: "pem" }));
  const info = JSON.parse(readFileSync(join(folder, "candidato.json")));
  assert.equal(info.mail_incluido, true);
  const manifest = json({
    ...info,
    issue_numero: 1,
    aprovado_por: "teste-local",
    aprovado_em_utc: new Date().toISOString(),
  });
  const check = () =>
    execFileSync(
      process.execPath,
      [
        "apps/api/verify.mjs",
        "--dir",
        staging,
        "--sha",
        sha,
        "--versao",
        version,
        "--issue",
        "1",
        "--aprovador",
        "teste-local",
        "--chave-publica",
        keyfile,
        "--extrair",
        accepted,
      ],
      { env, stdio: "pipe", timeout: 20000 },
    );
  writeFileSync(join(staging, "manifesto.json"), manifest);
  assert.throws(check, /ENOENT/);
  assert(!existsSync(accepted));
  writeFileSync(
    join(staging, "manifesto.json.sig"),
    sign(null, Buffer.from(manifest), privateKey).toString("base64"),
  );
  writeFileSync(join(staging, artifact), "conteúdo divergente");
  assert.throws(check, /Manifesto divergente/);
  assert(!existsSync(accepted));
  copyFileSync(join(folder, artifact), join(staging, artifact));
  check();
  assert(existsSync(join(accepted, "apps/api/src/mailer.mjs")));
  assert.deepEqual(JSON.parse(readFileSync(join(accepted, "versao.json"))), revision(version, sha));
  assert.throws(check, /EEXIST/);
  done("assinatura de teste, inventário e bloqueio de pacote divergente");
  return info.pacote_sha256;
}

async function freePort() {
  const socket = createServer();
  socket.listen(0, "127.0.0.1");
  await once(socket, "listening");
  const { port } = socket.address();
  socket.close();
  await once(socket, "close");
  return port;
}

async function launch(cluster, origin, mailSocket) {
  const port = await freePort();
  const child = spawn(process.execPath, ["apps/api/src/service.mjs"], {
    cwd: accepted,
    env: {
      ...env,
      ARTURO_DATABASE_URL: cluster.app,
      ARTURO_MAIL_SOCKET: mailSocket,
      ARTURO_ORIGIN: origin,
      PORT: String(port),
    },
    stdio: ["ignore", "pipe", "inherit"],
  });
  children.add(child);
  child.once("exit", () => children.delete(child));
  await new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(Error("Tempo excedido na inicialização do serviço.")),
      12000,
    );
    child.once("error", reject);
    child.once("exit", () => {
      clearTimeout(timer);
      reject(Error("O serviço encerrou antes de iniciar."));
    });
    child.stdout.once("data", () => {
      clearTimeout(timer);
      resolve();
    });
  });
  return { port, child };
}

async function stop(child) {
  if (!children.has(child)) return;
  const exited = once(child, "exit");
  child.kill("SIGTERM");
  const timeout = setTimeout(() => child.kill("SIGKILL"), 5000);
  try {
    await exited;
  } finally {
    clearTimeout(timeout);
  }
}

async function request(port, path, origin, body) {
  const base = `http://127.0.0.1:${port}`;
  const headers = origin ? { host: new URL(origin).host, "x-forwarded-proto": "https" } : {};
  if (body)
    Object.assign(headers, {
      origin: origin ?? base,
      "x-arturo": "local",
      "content-type": "application/json",
    });
  return new Promise((resolve, reject) => {
    const req = httpRequest(
      base + path,
      { headers, method: body ? "POST" : "GET", signal: AbortSignal.timeout(5000) },
      (response) => {
        const chunks = [];
        response.on("data", (chunk) => chunks.push(chunk));
        response.once("error", reject);
        response.once("end", () =>
          resolve(new Response(Buffer.concat(chunks), { status: response.statusCode })),
        );
      },
    );
    req.once("error", reject);
    req.end(body ? JSON.stringify(body) : undefined);
  });
}

async function checkHealth(port, origin, ready) {
  const health = await request(port, "/v1/saude", origin);
  assert.equal(health.status, ready ? 200 : 503);
  assert.deepEqual(await health.json(), {
    ...revision(version, sha),
    status: ready ? "ok" : "degradado",
    banco: ready ? "ok" : "fora",
    modo: ready ? "operacao" : "manutencao_banco",
  });
}

async function probe(port, origin) {
  await checkHealth(port, origin, true);
  const web = await request(port, "/", origin);
  assert.equal(web.status, 200);
  const html = await web.text();
  assert(html.includes('data-arturo="service"'));
  assert(html.includes(`data-registration="${origin ? "closed" : "open"}"`));
}

async function exercise(cluster) {
  const account = serviceAccount("amostra");
  const second = serviceAccount("outra");
  const migrate = () =>
    execFileSync(process.execPath, ["apps/api/src/migrate.mjs"], {
      cwd: accepted,
      env: { ...env, ARTURO_MIGRATION_URL: cluster.migrator, ARTURO_INITIAL_EMAIL: initialEmail },
      stdio: "pipe",
      timeout: 20000,
    });
  migrate();
  execFileSync("node_modules/.bin/vitest", ["run", "tests/integration"], {
    stdio: "inherit",
    env: {
      ...env,
      ARTURO_TEST_DATABASE_URL: cluster.app,
      ARTURO_PGBIN: process.env.ARTURO_PGBIN,
      LD_LIBRARY_PATH: process.env.LD_LIBRARY_PATH,
    },
    timeout: 60000,
  });
  const first = await launch(cluster);
  await probe(first.port);
  for (const user of [account, second]) {
    const registration = await request(first.port, "/v1/register", null, user);
    assert.equal(registration.status, 200);
    user.username = (await registration.json()).username;
  }
  await stop(first.child);
  migrate();
  done("migração repetível, cadastro em loopback e reinício");
  const gateway = await proxy(root);
  const mailbox = await localMailbox(root, accepted);
  try {
    const { origin } = gateway;
    const server = await launch(cluster, origin, mailbox.socket);
    gateway.use(server.port);
    await probe(server.port, origin);
    assert.equal((await request(server.port, "/v1/register", origin, account)).status, 403);
    done("revisão, web, migrações, modo de operação e cadastro fechado");
    await checkBrowser(gateway, account, second, evidence, mailbox, cluster);
    done("primeiro acesso, código pelo socket local, troca de senha e novo login por e-mail");
    done("HTTPS, teclado, temas, Maestro, Caderno, pausa e saída");
    done("recuperação de rascunho, conflito, atualização lenta e isolamento entre contas");
    await cluster.sql("INSERT INTO versions VALUES (99999)");
    await checkHealth(server.port, origin, false);
    assert.throws(migrate, /Falha na migração/);
    await cluster.sql("DELETE FROM versions WHERE version=99999");
    await probe(server.port, origin);
    for (const privilege of [
      "DELETE ON activations",
      "INSERT ON security_events",
      "SELECT ON notebooks",
      "UPDATE ON notebooks",
      "INSERT ON tasks",
      "DELETE ON maestro",
    ]) {
      const role = /activations|security_events/.test(privilege) ? "arturo_app" : "arturo_member";
      await cluster.sql(`REVOKE ${privilege} FROM ${role}`);
      await checkHealth(server.port, origin, false);
      await cluster.sql(`GRANT ${privilege} TO ${role}`);
      await checkHealth(server.port, origin, true);
    }
    done("recusa de histórico incompatível e recuperação de permissões de leitura e escrita");
    const original = await cluster.sql(`SELECT pg_get_expr(polqual,polrelid) AS filter
      FROM pg_policy WHERE polname='notebook_owner' AND polrelid='notebooks'::regclass`);
    await cluster.sql("ALTER POLICY notebook_owner ON notebooks USING (false)");
    await checkHealth(server.port, origin, false);
    await cluster.sql(
      `ALTER POLICY notebook_owner ON notebooks USING (${original.rows[0].filter})`,
    );
    await checkHealth(server.port, origin, true);
    await cluster.sql("CREATE POLICY extra ON notebooks USING (false)");
    await checkHealth(server.port, origin, false);
    await cluster.sql("DROP POLICY extra ON notebooks");
    await checkHealth(server.port, origin, true);
    done("detecção e recuperação de política de isolamento alterada ou adicional");
    await stop(server.child);
    const restored = await launch(cluster, origin, mailbox.socket);
    await probe(restored.port, origin);
    const saved = await cluster.sql(`SELECT count(*) FROM tasks t JOIN accounts a ON a.id=t.owner_id
      JOIN notebooks n ON n.project_id=t.project_id AND n.owner_id=t.owner_id
      WHERE a.email='amostra@example.test' AND t.started_at IS NULL AND n.revision=1`);
    assert.equal(saved.rows[0].count, "1");
    done("conservação da simulação pausada e do caderno após reinício");
  } finally {
    mailbox.close();
    gateway.close();
  }
}

try {
  mkdirSync(evidence, { recursive: true });
  const hash = verifyPackage();
  const cluster = await startCluster();
  try {
    await exercise(cluster);
  } finally {
    await Promise.all([...children].map(stop));
    cluster.stop();
  }
  assert.equal(git("rev-parse", "HEAD"), sha);
  assert.equal(git("status", "--porcelain"), "");
  writeFileSync(
    join(evidence, "resultado.json"),
    json({
      ...revision(version, sha),
      pacote_sha256: hash,
      escopo: "Ensaio local com dados fictícios",
      concluido_utc: new Date().toISOString(),
      verificacoes: steps,
    }),
  );
  console.log("Ensaio local concluído.", sha);
} finally {
  rmSync(root, { recursive: true, force: true });
}
