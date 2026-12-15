import { localEngine } from "./local";
import { configuredProbe, accountProbe } from "./connections";
import { mkdir } from "node:fs/promises";
import { homedir } from "node:os";
import { resolve } from "node:path";
import { makeApp } from "./app";
import { personal } from "./personal";

const port = Number(process.env.ARTURO_PORT ?? 3401);
const dir = resolve(process.env.ARTURO_DATA ?? resolve(homedir(), ".local/share/arturo"));
process.umask(0o077);
await mkdir(dir, { recursive: true, mode: 0o700 });
const app = makeApp(true);
const username = process.env.ARTURO_LOCAL_USER;
const engine = username ? await localEngine(process.env.ARTURO_ENGINE) : undefined;
await personal(
  app,
  port,
  resolve(dir, "postgres"),
  configuredProbe(process.env),
  accountProbe(process.env),
  engine && username ? { engine, username } : undefined,
);
for (const signal of ["SIGTERM", "SIGINT"] as const)
  process.once(signal, async () => {
    await app.close();
  });
const url = await app.listen({ port, host: "127.0.0.1" });
console.log("Arturo local em", url);
