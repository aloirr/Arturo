import { argon2, randomBytes, randomUUID, scrypt, timingSafeEqual, createHash } from "node:crypto";
import { idleSeconds, type SessionTime } from "@arturo/contracts";
import { restrict, type Database, type Transaction } from "./database";

export const digest = (token: string) => createHash("sha256").update(token).digest("hex");
const randomSalt = () => randomBytes(16).toString("hex");
export const personalKey = "arturo_session";
const sessionHash = (token: string, key: string) =>
  digest(key === personalKey ? token : `${key}:${token}`);

type User = { id: string; username: string; email?: string; is_admin?: boolean };
type Hash = { salt: string; digest: string };
type Account = User & Hash & { confirmed_at: Date | null; blocked: boolean };

function derive(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) =>
    argon2(
      "argon2id",
      {
        message: password,
        nonce: Buffer.from(salt, "hex"),
        parallelism: 1,
        memory: 19456,
        passes: 2,
        tagLength: 32,
      },
      (err, value) => (err ? reject(err) : resolve(value)),
    ),
  );
}

export async function hashPassword(password: string): Promise<Hash> {
  const salt = randomSalt();
  return { salt, digest: `argon2id:${(await derive(password, salt)).toString("hex")}` };
}

async function matches(password: string, stored?: Hash) {
  if (!stored || stored.digest.startsWith("argon2id:")) {
    const result = await derive(password, stored?.salt ?? randomSalt());
    if (!stored) return false;
    const expected = Buffer.from(stored.digest.slice("argon2id:".length), "hex");
    return result.length === expected.length && timingSafeEqual(result, expected);
  }
  // As contas anteriores à 0.8.0 usavam scrypt com o sal em texto.
  const result = await new Promise<Buffer>((resolve, reject) =>
    scrypt(
      password,
      stored.salt,
      64,
      { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 },
      (err, bytes) => (err ? reject(err) : resolve(bytes)),
    ),
  );
  const expected = Buffer.from(stored.digest, "hex");
  return result.length === expected.length && timingSafeEqual(result, expected);
}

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

type Event =
  | "code_requested"
  | "code_invalid"
  | "code_failed"
  | "activated"
  | "login"
  | "login_failed"
  | "blocked"
  | "changed"
  | "logout"
  | "expired";
export async function audit(tx: Transaction, owner: string, event: Event) {
  await tx.query("INSERT INTO security_events(owner_id,event) VALUES ($1,$2)", [owner, event]);
}

export async function startSession(tx: Transaction, user: User, previous: string, key: string) {
  const token = randomBytes(32).toString("hex");
  const service = key !== personalKey;
  const maxAge = user.is_admin ? 28800 : 43200;
  await tx.query("DELETE FROM sessions WHERE expires_at<=now() OR digest=$1", [
    sessionHash(previous, key),
  ]);
  if (service) {
    await tx.query(
      `DELETE FROM sessions WHERE owner_id=$1 AND last_used<=now()-interval '1 hour'`,
      [user.id],
    );
    await tx.query(
      `DELETE FROM sessions WHERE digest IN
      (SELECT digest FROM sessions WHERE owner_id=$1 ORDER BY started_at DESC,digest DESC OFFSET 2)`,
      [user.id],
    );
  }
  await tx.query(
    "INSERT INTO sessions(digest,owner_id,expires_at) VALUES ($1,$2,clock_timestamp()+$3 * interval '1 second')",
    [sessionHash(token, key), user.id, maxAge],
  );
  if (service) await audit(tx, user.id, "login");
  return { token, maxAge, username: user.username };
}

type Granted = Awaited<ReturnType<typeof startSession>>;
type Decision = Granted | "first" | "denied" | "blocked";

async function checkPassword(
  tx: Transaction,
  account: Account | undefined,
  password: string,
  service: boolean,
) {
  if (account?.blocked) return "blocked";
  if (!(await matches(password, account))) {
    if (account && service) {
      const {
        rows: [row],
      } = await tx.query<{ blocked: boolean }>(
        `UPDATE accounts SET
          failures=CASE WHEN locked_until IS NOT NULL THEN 1 ELSE failures+1 END,
          locked_until=CASE WHEN locked_until IS NULL AND failures>=4 THEN clock_timestamp()+interval '15 minutes' END
          WHERE id=$1 RETURNING locked_until IS NOT NULL AS blocked`,
        [account.id],
      );
      await audit(tx, account.id, row.blocked ? "blocked" : "login_failed");
      if (row.blocked) return "blocked";
    }
    return "denied";
  }
  if (account && service)
    await tx.query("UPDATE accounts SET failures=0,locked_until=NULL WHERE id=$1", [account.id]);
  return "accepted";
}
const accountFields =
  "id,username,email,salt,digest,is_admin,confirmed_at,locked_until>clock_timestamp() AS blocked";

export async function authenticate(
  db: Database,
  identity: string,
  password: string,
  create: boolean,
  previous: string,
  key: string,
): Promise<Decision> {
  const service = key !== personalKey;
  if (create) {
    const hash = await hashPassword(password);
    return db.transaction(async (tx) => {
      const {
        rows: [account],
      } = await tx.query<User>(
        `INSERT INTO accounts(username,salt,digest,email,confirmed_at)
         VALUES ($1,$2,$3,$4,now()) ON CONFLICT DO NOTHING RETURNING id,username`,
        [service ? randomUUID() : identity, hash.salt, hash.digest, service ? identity : null],
      );
      if (!account) return "denied";
      const grant = await startSession(tx, account, previous, key);
      await restrict(tx, account.id);
      await tx.query("INSERT INTO projects(owner_id,name) VALUES ($1,'Meu projeto')", [account.id]);
      return grant;
    });
  }
  return db.transaction(async (tx) => {
    const {
      rows: [account],
    } = await tx.query<Account>(
      `SELECT ${accountFields} FROM accounts WHERE ${service ? "email" : "username"}=$1 FOR UPDATE`,
      [identity],
    );
    if (service && account && !account.confirmed_at) return account.is_admin ? "first" : "denied";
    const decision = await checkPassword(tx, account, password, service);
    if (decision !== "accepted") return decision;
    return startSession(tx, account, previous, key);
  });
}

export async function replacePassword(
  db: Database,
  user: User,
  raw: string,
  key: string,
  current: string,
  password: string,
) {
  return db.transaction(async (tx) => {
    const {
      rows: [account],
    } = await tx.query<Account>(`SELECT ${accountFields} FROM accounts WHERE id=$1 FOR UPDATE`, [
      user.id,
    ]);
    if (!account?.confirmed_at || !account.email || account.email === password.toLowerCase())
      return "invalid";
    const decision = await checkPassword(tx, account, current, true);
    if (decision !== "accepted") return decision;
    const secret = await hashPassword(password);
    const active = await tx.query(
      `SELECT 1 FROM sessions WHERE owner_id=$1 AND digest=$2 AND expires_at>clock_timestamp()
       AND last_used>clock_timestamp()-interval '1 hour' FOR UPDATE`,
      [user.id, sessionHash(raw, key)],
    );
    if (!active.rows.length) return "denied";
    await tx.query("UPDATE accounts SET salt=$2,digest=$3 WHERE id=$1", [
      user.id,
      secret.salt,
      secret.digest,
    ]);
    await tx.query("DELETE FROM sessions WHERE owner_id=$1", [user.id]);
    await audit(tx, user.id, "changed");
    return startSession(tx, account, raw, key);
  });
}

export async function issue(db: Database, id: string, previous: string) {
  return db.transaction(
    async (tx) => (await startSession(tx, { id, username: "" }, previous, personalKey)).token,
  );
}
export async function endSession(db: Database, token: string, key: string) {
  await db.transaction(async (tx) => {
    const {
      rows: [row],
    } = await tx.query<{ owner_id: string }>(
      "DELETE FROM sessions WHERE digest=$1 RETURNING owner_id",
      [sessionHash(token, key)],
    );
    if (row && key !== personalKey) await audit(tx, row.owner_id, "logout");
  });
}
export async function session(
  db: Database,
  token: string,
  key = personalKey,
  touch?: string | string[],
) {
  if (!/^[a-f0-9]{64}$/.test(token)) return;
  const hash = sessionHash(token, key);
  const service = key !== personalKey;
  return db.transaction(async (tx) => {
    const {
      rows: [row],
    } = await tx.query<User & SessionTime>(
      `SELECT a.id,a.username,a.email,
       ceil(extract(epoch FROM s.expires_at - clock_timestamp()))::int AS remaining,
       ceil($2 - extract(epoch FROM clock_timestamp() - s.last_used))::int AS idle
       FROM accounts a JOIN sessions s ON s.owner_id=a.id
       WHERE s.digest=$1 AND (NOT $3 OR (a.email IS NOT NULL AND a.confirmed_at IS NOT NULL)) FOR UPDATE OF s`,
      [hash, idleSeconds, service],
    );
    if (!row) return;
    if (row.remaining <= 0 || (service && row.idle <= 0)) {
      await tx.query("DELETE FROM sessions WHERE digest=$1", [hash]);
      if (service) await audit(tx, row.id, "expired");
      return;
    }
    if (service && touch === row.username) {
      await tx.query("UPDATE sessions SET last_used=clock_timestamp() WHERE digest=$1", [hash]);
      row.idle = idleSeconds;
    }
    return row;
  });
}
