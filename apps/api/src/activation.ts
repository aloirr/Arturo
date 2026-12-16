import { createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { codeMinutes, resendSeconds } from "@arturo/contracts";
import { audit, digest, hashPassword, startSession } from "./auth";
import type { Database, Transaction } from "./database";
import type { Deliver } from "./mail";

export const activationKey = "__Host-arturo_activation";
type Owner = { id: string; email: string; username: string; is_admin: boolean };
type Challenge = { salt: string; digest: string; code_hash: string };
const browserValid = (value: string) => /^[a-f0-9]{64}$/.test(value);
const proof = (browser: string, code: string) =>
  createHmac("sha256", browser).update(code).digest();

// O bloqueio da conta vem sempre antes do desafio, inclusive no reenvio.
async function pending(tx: Transaction) {
  const {
    rows: [owner],
  } = await tx.query<Owner>(
    "SELECT id,email,username,is_admin FROM accounts WHERE is_admin AND confirmed_at IS NULL FOR UPDATE",
  );
  if (owner)
    await tx.query("DELETE FROM activations WHERE owner_id=$1 AND expires_at<=clock_timestamp()", [
      owner.id,
    ]);
  return owner;
}
async function challenge(tx: Transaction, id: string, browser: string) {
  return (
    await tx.query<Challenge>(
      "SELECT salt,digest,code_hash FROM activations WHERE owner_id=$1 AND browser_hash=$2 AND expires_at>clock_timestamp()",
      [id, digest(browser)],
    )
  ).rows[0];
}
async function windowStatus(tx: Transaction, id: string) {
  return (
    await tx.query<{ limited: boolean; locked: boolean; cooldown: number | null }>(
      `SELECT count(*) FILTER (WHERE event='code_requested') >=5 AS limited, count(*) FILTER (WHERE event='code_invalid') >=5 AS locked,
      ceil($2-extract(epoch FROM clock_timestamp()-max(occurred_at) FILTER (WHERE event='code_requested')))::int AS cooldown
      FROM security_events WHERE owner_id=$1 AND event IN ('code_requested','code_invalid')
      AND occurred_at>clock_timestamp()-interval '15 minutes'`,
      [id, resendSeconds],
    )
  ).rows[0];
}

export async function requestCode(
  db: Database,
  input: { email: string; password: string } | undefined,
  send: Deliver,
  previous: string,
) {
  if (!input && !browserValid(previous)) return "invalid";
  const browser = randomBytes(32).toString("hex");
  const code = String(randomInt(1000000)).padStart(6, "0");
  const result = await db.transaction(async (tx) => {
    const owner = await pending(tx);
    if (!owner || (input && input.email !== owner.email)) return "invalid";
    const limits = await windowStatus(tx, owner.id);
    if (limits.limited || limits.locked) return { retry: 900 };
    if (limits.cooldown && limits.cooldown > 0) return { retry: limits.cooldown };
    const secret = input
      ? await hashPassword(input.password)
      : await challenge(tx, owner.id, previous);
    if (!secret) return "invalid";
    await tx.query(
      `INSERT INTO activations(owner_id,browser_hash,code_hash,salt,digest,expires_at)
       VALUES ($1,$2,$3,$4,$5,clock_timestamp()+$6 * interval '1 minute')`,
      [
        owner.id,
        digest(browser),
        proof(browser, code).toString("hex"),
        secret.salt,
        secret.digest,
        codeMinutes,
      ],
    );
    await audit(tx, owner.id, "code_requested");
    return owner;
  });
  if (result === "invalid" || "retry" in result) return result;
  try {
    await send(result.email, code);
  } catch {
    await db.transaction(async (tx) => {
      await tx.query("DELETE FROM activations WHERE owner_id=$1 AND browser_hash=$2", [
        result.id,
        digest(browser),
      ]);
      await audit(tx, result.id, "code_failed");
    });
    return "unavailable";
  }
  // Uma segunda solicitação não pode invalidar o código de outro navegador.
  if (browserValid(previous))
    await db.query("DELETE FROM activations WHERE owner_id=$1 AND browser_hash=$2", [
      result.id,
      digest(previous),
    ]);
  return { browser };
}

export async function confirmCode(
  db: Database,
  browser: string,
  code: string,
  previous: string,
  key: string,
) {
  if (!browserValid(browser)) return;
  return db.transaction(async (tx) => {
    const owner = await pending(tx);
    if (!owner) return;
    const current = await challenge(tx, owner.id, browser);
    if (!current) return;
    if (!timingSafeEqual(proof(browser, code), Buffer.from(current.code_hash, "hex"))) {
      await audit(tx, owner.id, "code_invalid");
      if ((await windowStatus(tx, owner.id)).locked)
        await tx.query("DELETE FROM activations WHERE owner_id=$1", [owner.id]);
      return;
    }
    const consumed = await tx.query(
      "DELETE FROM activations WHERE owner_id=$1 AND browser_hash=$2 AND expires_at>clock_timestamp() RETURNING 1",
      [owner.id, digest(browser)],
    );
    if (!consumed.rows.length) return;
    await tx.query(
      `UPDATE accounts SET salt=$2,digest=$3,confirmed_at=clock_timestamp(),failures=0,locked_until=NULL
       WHERE id=$1 AND confirmed_at IS NULL`,
      [owner.id, current.salt, current.digest],
    );
    await tx.query("DELETE FROM activations WHERE owner_id=$1", [owner.id]);
    await tx.query("DELETE FROM sessions WHERE owner_id=$1", [owner.id]);
    await audit(tx, owner.id, "activated");
    return startSession(tx, owner, previous, key);
  });
}
