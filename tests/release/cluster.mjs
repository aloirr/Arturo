// PostgreSQL dedicado ao ensaio, sem TCP e sem ler URLs de bancos existentes.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

const { Client } = createRequire(new URL("../../apps/api/package.json", import.meta.url))("pg");

export async function startCluster() {
  const bin =
    process.env.ARTURO_PGBIN ||
    execFileSync("pg_config", ["--bindir"], { encoding: "utf8" }).trim();
  const root = mkdtempSync("/tmp/arturo-postgres-");
  const data = join(root, "data");
  const socket = join(root, "socket");
  const env = {
    PATH: process.env.PATH,
    LD_LIBRARY_PATH: process.env.LD_LIBRARY_PATH,
    HOME: root,
    LANG: "C",
  };
  const run = (tool, ...args) =>
    execFileSync(join(bin, tool), ["-D", data, ...args], { env, timeout: 30000, stdio: "pipe" });
  const connect = async (database, sql) => {
    const client = new Client({
      host: socket,
      port: 5432,
      user: "postgres",
      database,
      connectionTimeoutMillis: 3000,
    });
    await client.connect();
    try {
      return await client.query(sql);
    } finally {
      await client.end();
    }
  };
  const url = (role) =>
    `postgresql://${role}@localhost:5432/arturo_test?host=${encodeURIComponent(socket)}`;
  const stop = () => {
    run("pg_ctl", "-m", "fast", "-w", "stop");
    rmSync(root, { recursive: true, force: true });
  };
  let started = false;
  try {
    mkdirSync(socket, { mode: 0o700 });
    run(
      "initdb",
      "-U",
      "postgres",
      "--no-locale",
      "-E",
      "UTF8",
      "--auth-local=trust",
      "--auth-host=reject",
    );
    run("pg_ctl", "-l", join(root, "pg.log"), "-o", `-h '' -k ${socket} -p 5432`, "-w", "start");
    started = true;
    await connect(
      "postgres",
      `CREATE ROLE arturo_member NOLOGIN NOSUPERUSER NOBYPASSRLS;
      CREATE ROLE arturo_app LOGIN NOINHERIT NOSUPERUSER NOBYPASSRLS;
      GRANT arturo_member TO arturo_app;
      CREATE ROLE arturo_migrator LOGIN;`,
    );
    await connect("postgres", "CREATE DATABASE arturo_test OWNER arturo_migrator");
    return {
      app: url("arturo_app"),
      migrator: url("arturo_migrator"),
      sql: (statement) => connect("arturo_test", statement),
      stop,
    };
  } catch (error) {
    if (started) stop();
    else if (error.code === "ENOENT") rmSync(root, { recursive: true, force: true });
    throw error;
  }
}
