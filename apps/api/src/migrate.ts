import { migrate } from "./database";
import { postgres } from "./postgres";

const url = process.env.ARTURO_MIGRATION_URL;
if (!url) throw Error("Defina ARTURO_MIGRATION_URL para o banco do Arturo.");
const db = postgres(url);
try {
  const email = process.env.ARTURO_INITIAL_EMAIL;
  const previous = process.env.ARTURO_INITIAL_USER;
  if (previous !== undefined && email === undefined) throw Error("E-mail inicial ausente.");
  await migrate(db, true, email === undefined ? undefined : { email, previous });
  console.log("Migrações do Arturo conferidas.");
} catch {
  console.error("Falha na migração do Arturo. Confira banco, papéis e permissões.");
  process.exitCode = 1;
} finally {
  await db.close();
}
