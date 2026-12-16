import { readFile } from "node:fs/promises";
import { postgres } from "./postgres";
import { provision } from "./provision";
import migrations from "./migrations.json" with { type: "json" };
import type { Task, Workspace, Saved } from "@arturo/contracts";

export interface Transaction {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
  exec(sql: string): Promise<unknown>;
}
export interface Database extends Transaction {
  transaction<T>(run: (tx: Transaction) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

export const migrationHead = migrations[migrations.length - 1];

async function applied(tx: Transaction) {
  const { rows } = await tx.query<{ version: number }>(
    "SELECT version FROM versions ORDER BY version",
  );
  if (rows.length > migrations.length || rows.some((row, i) => row.version !== i + 1))
    throw Error("Histórico de migrações incompatível.");
  return rows.length;
}

// Expressão das migrações tal como pg_get_expr a descreve no PostgreSQL e no PGlite.
const ownerFilter =
  "(owner_id = (NULLIF(current_setting('arturo.owner'::text, true), ''::text))::uuid)";

// Outra política permissiva pode ampliar o conjunto de linhas visíveis. Exigir uma só por tabela.
const memberCheck = `SELECT 1 FROM pg_roles
  WHERE rolname = current_user AND NOT (rolsuper OR rolbypassrls OR rolcanlogin OR rolcreaterole OR rolcreatedb)
    AND NOT EXISTS (
      SELECT 1 FROM (VALUES
        ('projects', 'project_isolation', false, false),
        ('tasks', 'task_isolation', true, false),
        ('linked_accounts', 'links_owner', false, true),
        ('maestro', 'maestro_owner', true, true),
        ('notebooks', 'notebook_owner', true, false),
        ('runs', 'run_owner', true, false)
      ) AS t(tab, policy, needs_update, needs_delete)
      WHERE NOT row_security_active(tab)
        OR NOT has_table_privilege(tab, 'SELECT')
        OR NOT has_table_privilege(tab, 'INSERT')
        OR (needs_update AND NOT has_table_privilege(tab, 'UPDATE'))
        OR (needs_delete AND NOT has_table_privilege(tab, 'DELETE'))
        OR NOT (
          SELECT count(*) = 1 AND count(*) FILTER (
            WHERE polname = t.policy AND polcmd = '*' AND polpermissive
              AND polroles = ARRAY[0::oid]
              AND pg_get_expr(polqual, polrelid) = $1
              AND (polwithcheck IS NULL OR pg_get_expr(polwithcheck, polrelid) = $1)
          ) = 1
          FROM pg_policy WHERE polrelid = tab::regclass
        )
    )`;

async function asMember(tx: Transaction) {
  await tx.exec("SET LOCAL ROLE arturo_member");
  if (!(await tx.query(memberCheck, [ownerFilter])).rows.length)
    throw Error("Verifique o papel e as políticas de isolamento.");
}

export async function assertReady(db: Database, native: boolean) {
  await db.transaction(async (tx) => {
    if ((await applied(tx)) !== migrations.length) throw Error("Migração pendente.");
    if (!native) return;
    const app = await tx.query(`SELECT 1 FROM pg_roles
      WHERE rolname = current_user AND current_user = 'arturo_app'
        AND NOT (rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb OR rolinherit)
        AND has_table_privilege('accounts','SELECT')
        AND EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid='accounts'::regclass AND attname='email' AND attnotnull)
        AND NOT EXISTS (SELECT 1 FROM unnest(ARRAY['username','salt','digest','email','confirmed_at']) AS c
          WHERE NOT has_column_privilege('accounts',c,'INSERT'))
        AND NOT EXISTS (SELECT 1 FROM unnest(ARRAY['salt','digest','confirmed_at','failures','locked_until']) AS c
          WHERE NOT has_column_privilege('accounts',c,'UPDATE'))
        AND NOT has_column_privilege('accounts','is_admin','UPDATE')
        AND NOT has_column_privilege('accounts','is_admin','INSERT')
        AND NOT has_column_privilege('accounts','email','UPDATE')
        AND has_table_privilege('activations','SELECT')
        AND has_table_privilege('activations','INSERT')
        AND has_table_privilege('activations','DELETE')
        AND NOT has_any_column_privilege('activations','UPDATE')
        AND has_table_privilege('security_events','INSERT')
        AND has_table_privilege('security_events','SELECT')
        AND NOT has_table_privilege('security_events','DELETE')
        AND NOT has_any_column_privilege('security_events','UPDATE')
        AND has_column_privilege('sessions','last_used','UPDATE')
        AND has_table_privilege('sessions','SELECT') AND has_table_privilege('sessions','INSERT')
        AND has_table_privilege('sessions','DELETE')`);
    if (!app.rows.length) throw Error("Use o papel restrito arturo_app.");
    await asMember(tx);
  });
}

export async function migrate(
  db: Database,
  native: boolean,
  initial?: { email: string; previous?: string },
) {
  await db.transaction(async (tx) => {
    if (native) {
      const role = await tx.query(`SELECT 1 FROM pg_roles WHERE rolname = current_user
        AND current_user = 'arturo_migrator' AND NOT (rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb)`);
      if (!role.rows.length) throw Error("Use o papel de migração do Arturo.");
      await tx.query("SELECT pg_advisory_xact_lock(872901)");
    }
    await tx.exec("CREATE TABLE IF NOT EXISTS versions(version integer PRIMARY KEY)");
    const count = await applied(tx);
    for (const [index, file] of migrations.entries()) {
      const version = index + 1;
      if (version <= count) continue;
      if (!native && version === 1)
        await tx.exec("CREATE ROLE arturo_member NOLOGIN NOSUPERUSER NOBYPASSRLS;");
      await tx.exec(await readFile(new URL(file, import.meta.url), "utf8"));
      await tx.query("INSERT INTO versions VALUES ($1)", [version]);
    }
    if (native) {
      await tx.exec(`GRANT SELECT ON versions TO arturo_app;
        REVOKE INSERT ON accounts FROM arturo_app;
        GRANT SELECT, INSERT(username,salt,digest,email,confirmed_at),
          UPDATE(salt,digest,confirmed_at,failures,locked_until) ON accounts TO arturo_app;
        GRANT SELECT, INSERT, DELETE, UPDATE(last_used) ON sessions TO arturo_app;
        GRANT SELECT, INSERT, DELETE ON activations TO arturo_app;
        GRANT SELECT, INSERT ON security_events TO arturo_app;`);
      if (initial) await provision(tx, initial.email, initial.previous);
      // Impede confirmar a migração com contas legadas inacessíveis, mesmo sem configuração.
      await tx.exec("ALTER TABLE accounts ALTER COLUMN email SET NOT NULL");
    }
  });
}

export async function database(target?: string | { url: string }): Promise<Database> {
  const native = typeof target === "object";
  const db: Database = native
    ? postgres(target.url)
    : new (await import("@electric-sql/pglite")).PGlite(target);
  try {
    if (native) await assertReady(db, true);
    else await migrate(db, false);
    return db;
  } catch (err) {
    await db.close();
    throw err;
  }
}

export async function restrict(tx: Transaction, owner: string) {
  await asMember(tx);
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
