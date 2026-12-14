import { readFile } from "node:fs/promises";
import { PGlite, type Transaction } from "@electric-sql/pglite";
import type { Task, Workspace, Saved } from "@arturo/contracts";

export async function database(directory?: string) {
  const db = new PGlite(directory);
  try {
    await db.transaction(async (tx) => {
      await tx.exec("CREATE TABLE IF NOT EXISTS versions(version integer PRIMARY KEY)");
      for (const [index, file] of [
        "001-personal.sql",
        "002-maestro.sql",
        "003-studio.sql",
      ].entries()) {
        if (
          (await tx.query("SELECT version FROM versions WHERE version=$1", [index + 1])).rows.length
        )
          continue;
        await tx.exec(await readFile(new URL(file, import.meta.url), "utf8"));
        await tx.query("INSERT INTO versions VALUES ($1)", [index + 1]);
      }
    });
    return db;
  } catch (err) {
    await db.close();
    throw err;
  }
}

export async function restrict(tx: Transaction, owner: string) {
  await tx.exec("SET LOCAL ROLE arturo_member");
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
