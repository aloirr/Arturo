import { migrate } from "./database";
import { postgres } from "./postgres";

const url = process.env.ARTURO_MIGRATION_URL;
if (!url) throw Error("Defina ARTURO_MIGRATION_URL para o banco do Arturo.");
const db = postgres(url);
try {
  await migrate(db, true);
  console.log("Migrações do Arturo conferidas.");
} catch {
  console.error("Falha na migração do Arturo. Confira banco, papéis e permissões.");
  process.exitCode = 1;
} finally {
  await db.close();
}
