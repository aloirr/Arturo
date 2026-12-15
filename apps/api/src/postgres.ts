import { Pool, type PoolClient } from "pg";
import type { Database, Transaction } from "./database";

function session(client: Pool | PoolClient): Transaction {
  return {
    async query<T>(sql: string, params?: unknown[]) {
      const result = await client.query(sql, params);
      return { rows: result.rows as T[] };
    },
    async exec(sql) {
      await client.query(sql);
    },
  };
}

export function postgres(url: string): Database {
  if (!/^postgres(ql)?:\/\//.test(url)) throw Error("URL do PostgreSQL inválida.");
  const pool = new Pool({
    connectionString: url,
    max: 8,
    connectionTimeoutMillis: 3000,
    statement_timeout: 10000,
    query_timeout: 11000,
    application_name: "arturo",
  });
  pool.on("error", () => console.error("PostgreSQL desconectado."));
  return {
    ...session(pool),
    close: () => pool.end(),
    async transaction<T>(run: (tx: Transaction) => Promise<T>) {
      const client = await pool.connect();
      let discard = false;
      try {
        await client.query("BEGIN");
        const result = await run(session(client));
        await client.query("COMMIT");
        return result;
      } catch (error) {
        try {
          await client.query("ROLLBACK");
        } catch {
          discard = true;
        }
        throw error;
      } finally {
        client.release(discard);
      }
    },
  };
}
