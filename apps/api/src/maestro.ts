import type { Database } from "./database";
import type { FastifyInstance } from "fastify";
import { maestroAction, type Link, type Saved } from "@arturo/contracts";
import { session } from "./auth";
import { restrict, savedMaestro } from "./database";
import type { Probe, AccountProbe } from "./connections";

export async function maestro(
  app: FastifyInstance,
  db: Database,
  key: string,
  base?: Probe,
  profiles?: AccountProbe,
) {
  const owner = async (name?: string) =>
    name
      ? (await db.query<{ id: string }>("SELECT id FROM accounts WHERE username=$1", [name]))
          .rows[0]?.id
      : undefined;
  const primaryOwner = await owner(base?.username);
  const profilesOwner = await owner(profiles?.username);
  const standard: Link = { id: "default", provider: "ChatGPT", label: "Codex padrão" };
  const running = new Set<string>();
  app.post("/v1/maestro", async (req, res) => {
    const parsed = maestroAction.safeParse(req.body);
    const activeUser =
      parsed.success && parsed.data.action !== "list" ? req.headers["x-arturo-user"] : undefined;
    const user = await session(db, req.cookies[key] ?? "", key, activeUser);
    if (!user || req.headers["x-arturo-user"] !== user.username)
      return res.code(401).send({ message: "Entre novamente no Arturo." });
    if (!parsed.success)
      return res.code(400).send({ message: "Confira o perfil, os modelos e a conta." });
    const input = parsed.data;
    const standardEnabled = primaryOwner === user.id;
    const extra = profilesOwner === user.id ? profiles : undefined;
    const enabled = extra?.enabled ?? [];
    const current = () =>
      db.transaction(async (tx) => {
        await restrict(tx, user.id);
        const accounts = (
          await tx.query<Link>(
            "SELECT id,provider,label FROM linked_accounts ORDER BY provider,label",
          )
        ).rows;
        if (standardEnabled) accounts.unshift(standard);
        return { accounts, enabled, saved: await savedMaestro(tx) };
      });
    if (input.action === "list") return current();
    if (input.action === "add" || input.action === "remove") {
      const ok = await db.transaction(async (tx) => {
        await restrict(tx, user.id);
        if (input.action === "add") {
          if ((await tx.query("SELECT id FROM linked_accounts LIMIT 32")).rows.length >= 32)
            return false;
          return (
            (
              await tx.query(
                "INSERT INTO linked_accounts(owner_id,provider,label) VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING id",
                [user.id, input.provider, input.label],
              )
            ).rows.length === 1
          );
        }
        await tx.query("DELETE FROM maestro WHERE config->>'account'=$1", [input.id]);
        return (
          (await tx.query("DELETE FROM linked_accounts WHERE id=$1 RETURNING id", [input.id])).rows
            .length === 1
        );
      });
      if (!ok)
        return res
          .code(409)
          .send({ message: "Confira o nome da conta e o limite de 32 cadastros." });
      return current();
    }
    const target = input.action === "save" ? input.account : input.id;
    const account = (await current()).accounts.find((a) => a.id === target);
    const denied = () =>
      res
        .code(403)
        .send({
          message:
            "Confirme o login da conta principal na ferramenta oficial antes de definir o perfil.",
        });
    if (
      !account ||
      (input.action === "save" &&
        input.preferences.primary !== "auto" &&
        input.preferences.primary !== target)
    )
      return denied();
    if (running.has(user.id))
      return res.code(429).send({ message: "Já há uma verificação em curso." });
    running.add(user.id);
    try {
      let ok = false;
      try {
        ok =
          target === "default"
            ? standardEnabled && (await base?.check()) === "chatgpt"
            : (await extra?.check(account)) === true;
      } catch {
        return denied();
      }
      if (!ok) return denied();
      const active = await session(db, req.cookies[key] ?? "", key);
      if (active?.id !== user.id) return denied();
      if (input.action === "save") {
        const config: Saved = {
          preferences: input.preferences,
          account: target,
          provider: account.provider,
        };
        const stored = await db.transaction(async (tx) => {
          await restrict(tx, user.id);
          if (
            target !== "default" &&
            !(await tx.query("SELECT id FROM linked_accounts WHERE id=$1", [target])).rows.length
          )
            return false;
          await tx.query(
            "INSERT INTO maestro(owner_id,config) VALUES($1,$2::jsonb) ON CONFLICT(owner_id) DO UPDATE SET config=excluded.config",
            [user.id, JSON.stringify(config)],
          );
          return true;
        });
        if (!stored) return denied();
      }
      return { ...(await current()), verified: target };
    } finally {
      running.delete(user.id);
    }
  });
}
