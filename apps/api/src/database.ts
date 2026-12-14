import { readFile } from "node:fs/promises";
import { postgres } from "./postgres";
import type { Task, Workspace, Saved } from "@arturo/contracts";

export interface Transaction {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
  exec(sql: string): Promise<unknown>;
}
export interface Database extends Transaction {
  transaction<T>(run: (tx: Transaction) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

const migrations = ["001-personal.sql", "002-maestro.sql", "003-studio.sql"];
export async function migrate(db: Database, native: boolean) {
  await db.transaction(async (tx) => {
    if (native) await tx.query("SELECT pg_advisory_xact_lock(872901)");
    await tx.exec("CREATE TABLE IF NOT EXISTS versions(version integer PRIMARY KEY)");
    for (const [index, file] of migrations.entries()) {
      const version = index + 1;
      if ((await tx.query("SELECT version FROM versions WHERE version=$1", [version])).rows.length)
        continue;
      if (!native && version === 1)
        await tx.exec("CREATE ROLE arturo_member NOLOGIN NOSUPERUSER NOBYPASSRLS;");
      await tx.exec(await readFile(new URL(file, import.meta.url), "utf8"));
      await tx.query("INSERT INTO versions VALUES ($1)", [version]);
    }
    if (native) {
      await tx.exec(`GRANT SELECT ON versions TO arturo_app;
        GRANT SELECT, INSERT ON accounts TO arturo_app;
        GRANT SELECT, INSERT, DELETE ON sessions TO arturo_app;`);
    }
  });
}

export async function database(target?: string | { url: string }): Promise<Database> {
  const native = typeof target === "object";
  const db: Database = native
    ? postgres(target.url)
    : new (await import("@electric-sql/pglite")).PGlite(target);
  try {
    if (native) {
      const app = await db.query(`SELECT 1 FROM pg_roles
        WHERE rolname = current_user AND current_user = 'arturo_app'
        AND NOT (rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb OR rolinherit)`);
      if (!app.rows.length) throw Error("Use o papel restrito arturo_app.");
      const versions = await db.query<{ version: number }>(
        "SELECT version FROM versions ORDER BY version",
      );
      if (
        versions.rows.length !== migrations.length ||
        versions.rows.some((r, i) => r.version !== i + 1)
      )
        throw Error("Versão do banco incompatível.");
      await db.transaction(async (tx) => {
        await tx.exec("SET LOCAL ROLE arturo_member");
        const role = await tx.query(
          "SELECT 1 FROM pg_roles WHERE rolname=current_user AND NOT (rolsuper OR rolbypassrls OR rolcanlogin)",
        );
        if (!role.rows.length) throw Error("Papel de isolamento inválido.");
      });
    } else await migrate(db, false);
    return db;
  } catch (err) {
    await db.close();
    throw err;
  }
}

export async function restrict(tx: Transaction, owner: string) {
  await tx.exec("SET LOCAL ROLE arturo_member");
  // O pool permite transações simultâneas. Serialize decisões de fila e de cota por conta.
  await tx.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [owner]);
  await tx.query("SELECT set_config('arturo.owner',$1,true)", [owner]);
}
// Uma simulação leva 20 segundos. Derivar o avanço evita gravar eventos a cada quadro.
const progressSQL = `least(100,progress+coalesce(greatest(0,floor(extract(epoch from (now()-started_at))*5)),0))::integer`;
export async function savedMaestro(tx: Transaction) {
  return (await tx.query<{ config: Saved }>("SELECT config FROM maestro")).rows[0]?.config ?? null;
}
export async function snapshot(tx: Transaction, username: string): Promise<Workspace> {
  const projects = (
    await tx.query<{ name: string }>("SELECT name FROM projects ORDER BY created_at DESC,id")
  ).rows.map((p) => p.name);
  const jobs = (
    await tx.query<{
      id: string;
      project: string;
      payload: Pick<Task, "agents" | "mode" | "attachment" | "prompt">;
      progress: number;
      paused: boolean;
      created_at: Date;
    }>(`
 SELECT t.id,p.name project,t.payload,t.created_at,${progressSQL} progress,started_at IS NULL paused
 FROM tasks t JOIN projects p ON p.id=t.project_id AND p.owner_id=t.owner_id
 ORDER BY t.updated_at DESC,t.created_at DESC,t.id`)
  ).rows.map(({ payload, created_at, ...rest }) => ({
    ...payload,
    ...rest,
    createdAt: created_at.toISOString(),
  }));
  return { username, projects, jobs, maestro: await savedMaestro(tx) };
}
export async function setPaused(tx: Transaction, id: string, paused: boolean) {
  return (
    (
      await tx.query(
        `UPDATE tasks SET progress=${progressSQL},
 started_at=CASE WHEN $2 THEN NULL ELSE now() END,updated_at=now()
 WHERE id=$1 AND ${progressSQL}<100 AND (started_at IS NULL)<>$2 RETURNING id`,
        [id, paused],
      )
    ).rows.length === 1
  );
}
