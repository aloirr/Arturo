import { randomBytes, randomUUID } from "node:crypto";
import { email } from "@arturo/contracts";
import type { Transaction } from "./database";

// Só o migrador conhece a associação entre o proprietário anterior e o endereço inicial.
export async function provision(tx: Transaction, address: string, previous?: string) {
  const parsed = email.safeParse(address);
  if (!parsed.success || (previous !== undefined && !/^[a-z0-9][a-z0-9_.-]{2,31}$/.test(previous)))
    throw Error("Confira a configuração inicial do Arturo.");
  const {
    rows: [admin],
  } = await tx.query<{ email: string; username: string }>(
    "SELECT email,username FROM accounts WHERE is_admin FOR UPDATE",
  );
  if (admin) {
    if (admin.email !== parsed.data || (previous !== undefined && previous !== admin.username))
      throw Error("A administração já está vinculada.");
    return;
  }
  let id: string;
  if (previous) {
    const result = await tx.query<{ id: string }>(
      "UPDATE accounts SET email=$1,is_admin=true WHERE username=$2 AND email IS NULL RETURNING id",
      [parsed.data, previous],
    );
    if (!result.rows.length) throw Error("Conta de origem indisponível.");
    id = result.rows[0].id;
    await tx.query("DELETE FROM sessions WHERE owner_id=$1", [id]);
  } else {
    if ((await tx.query("SELECT 1 FROM accounts LIMIT 1")).rows.length)
      throw Error("Indique a conta de origem para preservar os dados existentes.");
    id = randomUUID();
    await tx.query(
      "INSERT INTO accounts(id,username,salt,digest,email,is_admin) VALUES ($1,$2,$3,$4,$5,true)",
      [
        id,
        randomUUID(),
        randomBytes(16).toString("hex"),
        randomBytes(64).toString("hex"),
        parsed.data,
      ],
    );
    await tx.query("INSERT INTO projects(owner_id,name) VALUES ($1,'Meu projeto')", [id]);
  }
  await tx.query("INSERT INTO security_events(owner_id,event) VALUES ($1,'provisioned')", [id]);
}
