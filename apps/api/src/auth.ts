import { randomBytes, scrypt, timingSafeEqual, createHash } from "node:crypto";
import { restrict, type Database } from "./database";

const derive = (password: string, salt: string) =>
  new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }, (err, bytes) =>
      err ? reject(err) : resolve(bytes),
    );
  });
export const digest = (token: string) => createHash("sha256").update(token).digest("hex");
type User = { id: string; username: string };

// A janela é limitada por processo. No serviço uma conta não esgota a cota das demais.
export function attemptLimit(service: boolean) {
  const recent: { username: string; time: number }[] = [];
  return (username: string, now = Date.now()) => {
    while (recent.length && recent[0].time <= now - 60000) recent.shift();
    if (recent.length >= (service ? 60 : 10)) return false;
    if (service && recent.filter((entry) => entry.username === username).length >= 10) return false;
    recent.push({ username, time: now });
    return true;
  };
}

export async function authenticate(
  db: Database,
  username: string,
  password: string,
  create: boolean,
) {
  if (create) {
    const salt = randomBytes(16).toString("hex");
    const hash = (await derive(password, salt)).toString("hex");
    return db.transaction(async (tx) => {
      const account = (
        await tx.query<User>(
          "INSERT INTO accounts(username,salt,digest) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING RETURNING id,username",
          [username, salt, hash],
        )
      ).rows[0];
      if (account) {
        await restrict(tx, account.id);
        await tx.query("INSERT INTO projects(owner_id,name) VALUES ($1,'Meu projeto')", [
          account.id,
        ]);
      }
      return account;
    });
  }
  const account = (
    await db.query<User & { salt: string; digest: string }>(
      "SELECT id,username,salt,digest FROM accounts WHERE username=$1",
      [username],
    )
  ).rows[0];
  const key = await derive(password, account?.salt ?? randomBytes(16).toString("hex"));
  if (!account || !timingSafeEqual(key, Buffer.from(account.digest, "hex"))) return;
  return { id: account.id, username };
}
export async function issue(db: Database, id: string, previous: string) {
  const token = randomBytes(32).toString("hex");
  await db.transaction(async (tx) => {
    await tx.query("DELETE FROM sessions WHERE expires_at<=now() OR digest=$1", [digest(previous)]);
    await tx.query(
      "INSERT INTO sessions(digest,owner_id,expires_at) VALUES ($1,$2,now()+interval '12 hours')",
      [digest(token), id],
    );
  });
  return token;
}
export async function session(db: Database, token: string) {
  if (!/^[a-f0-9]{64}$/.test(token)) return;
  return (
    await db.query<User>(
      "SELECT a.id,a.username FROM accounts a JOIN sessions s ON s.owner_id=a.id WHERE s.digest=$1 AND expires_at>now()",
      [digest(token)],
    )
  ).rows[0];
}
