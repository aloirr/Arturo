import { build } from "esbuild";
import { execFileSync } from "node:child_process";
import { copyFile, mkdir, mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { archiveName, candidate, json, payload, revision, sha256, sums } from "./manifest.mjs";
import migrations from "./src/migrations.json" with { type: "json" };

const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const sha = git("rev-parse", "HEAD");
function checkTree() {
  if (git("rev-parse", "HEAD") !== sha || git("status", "--porcelain"))
    throw Error("Use um checkout limpo para gerar o pacote.");
}
checkTree();
const { version } = JSON.parse(await readFile("package.json", "utf8"));
const name = archiveName(version, sha);
const sql = git("ls-files", "apps/api/src/*.sql").split("\n");
if (sql.join() !== migrations.map((file) => `apps/api/src/${file}`).join())
  throw Error("Confira as migrações versionadas.");
execFileSync("pnpm", ["build"], { stdio: "inherit" });
const dist = resolve("dist");
const output = join(dist, sha);
await mkdir(dist, { recursive: true });
const dir = await mkdtemp(join(tmpdir(), "arturo-release-"));
const staging = await mkdtemp(join(dist, ".pacote-"));
try {
  await mkdir(join(dir, "apps/web/dist"), { recursive: true });
  await copyFile("apps/web/dist/index.html", join(dir, "apps/web/dist/index.html"));
  await copyFile("AVISOS.txt", join(dir, "AVISOS.txt"));
  await build({
    entryPoints: ["apps/api/src/service.ts", "apps/api/src/migrate.ts", "apps/api/src/mailer.ts"],
    outdir: join(dir, "apps/api/src"),
    outExtension: { ".js": ".mjs" },
    platform: "node",
    format: "esm",
    target: "node24",
    bundle: true,
    define: { __ARTURO_SHA__: JSON.stringify(sha) },
    external: ["@electric-sql/pglite", "pg-native"],
    banner: {
      js: "import {createRequire} from 'node:module'; const require = createRequire(import.meta.url);",
    },
  });
  for (const file of sql) await copyFile(file, join(dir, file));
  await writeFile(join(dir, "versao.json"), json(revision(version, sha)));
  const files = new Map();
  for (const file of payload) files.set(file, await readFile(join(dir, file)));
  const internal = sums(files);
  await writeFile(join(dir, "SHA256SUMS"), internal);
  execFileSync(
    "tar",
    [
      "--sort=name",
      "--mtime=@0",
      "--owner=0",
      "--group=0",
      "--numeric-owner",
      "--mode=u=rwX,go=rX",
      "--zstd",
      "-cf",
      join(staging, name),
      "-C",
      dir,
      "SHA256SUMS",
      ...payload,
    ],
    { env: { PATH: process.env.PATH, LC_ALL: "C" } },
  );
  const hash = sha256(await readFile(join(staging, name)));
  await writeFile(join(staging, "SHA256SUMS"), `${hash}  ${name}\n`);
  await writeFile(
    join(staging, "candidato.json"),
    json(candidate(version, sha, hash, sha256(internal))),
  );
  checkTree();
  try {
    await rename(staging, output);
  } catch (error) {
    if (error.code !== "ENOTEMPTY" && error.code !== "EEXIST") throw error;
    for (const file of [name, "SHA256SUMS", "candidato.json"]) {
      const existing = await readFile(join(output, file));
      if (!existing.equals(await readFile(join(staging, file))))
        throw Error(
          "Já existe um pacote diferente para este SHA. A versão original foi preservada.",
        );
    }
  }
  console.log(join(output, name));
} finally {
  await rm(staging, { recursive: true, force: true });
  await rm(dir, { recursive: true, force: true });
}
