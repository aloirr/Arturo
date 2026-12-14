import { build } from "esbuild";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFile, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";

const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const sha = git("rev-parse", "HEAD");
if (git("status", "--porcelain")) throw Error("Use um checkout limpo para gerar o pacote.");
const { version } = JSON.parse(await readFile("package.json", "utf8"));
if (!/^\d+\.\d+\.\d+$/.test(version)) throw Error("Versão inválida.");
const name = `arturo-v${version}-${sha}.tar.zst`;
const output = resolve("dist", sha);
const dir = await mkdtemp(join(tmpdir(), "arturo-release-"));
async function checksum(root, file) {
  const hash = createHash("sha256")
    .update(await readFile(join(root, file)))
    .digest("hex");
  return `${hash}  ${file}\n`;
}
try {
  await mkdir(join(dir, "apps/web/dist"), { recursive: true });
  await copyFile("apps/web/dist/index.html", join(dir, "apps/web/dist/index.html"));
  await copyFile("AVISOS.txt", join(dir, "AVISOS.txt"));
  await build({
    entryPoints: ["apps/api/src/service.ts", "apps/api/src/migrate.ts"],
    outdir: join(dir, "apps/api/src"),
    outExtension: { ".js": ".mjs" },
    platform: "node",
    format: "esm",
    target: "node24",
    bundle: true,
    external: ["@electric-sql/pglite", "pg-native"],
    banner: {
      js: "import {createRequire} from 'node:module'; const require = createRequire(import.meta.url);",
    },
  });
  for (const file of git("ls-files", "apps/api/src/*.sql").split("\n")) {
    await copyFile(file, join(dir, file));
  }
  await writeFile(
    join(dir, "versao.json"),
    JSON.stringify({ produto: "arturo", versao: version, sha }),
  );
  const files = [];
  for (const entry of await readdir(dir, { recursive: true, withFileTypes: true })) {
    if (entry.isFile()) files.push(join(entry.parentPath, entry.name).slice(dir.length + 1));
  }
  const sums = await Promise.all(files.sort().map((f) => checksum(dir, f)));
  await writeFile(join(dir, "SHA256SUMS"), sums.join(""));
  await mkdir(output, { recursive: true });
  execFileSync("tar", [
    "--sort=name",
    "--mtime=@0",
    "--owner=0",
    "--group=0",
    "--numeric-owner",
    "--mode=u=rwX,go=rX",
    "--zstd",
    "-cf",
    join(dir, name),
    "-C",
    dir,
    "SHA256SUMS",
    ...files,
  ]);
  await copyFile(join(dir, name), join(output, name));
  await writeFile(join(output, "SHA256SUMS"), await checksum(output, name));
  console.log(join(output, name));
} finally {
  await rm(dir, { recursive: true, force: true });
}
