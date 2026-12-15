import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { check } from "./guardiao.mjs";
const map = JSON.parse(readFileSync(new URL("../.coord/donos.json", import.meta.url), "utf8"));
const [action, argument] = process.argv.slice(2);
const git = (...args) => execFileSync("git", args, { encoding: "utf8" });
const files = (...args) =>
  git(...args)
    .split("\0")
    .filter(Boolean);
if (action === "dono") console.log(check(map, argument));
else if (action === "verificar") {
  const paths = files("ls-files", "-z", "--cached", "--others", "--exclude-standard");
  for (const path of paths) check(map, path);
  if (argument) {
    if (!Object.hasOwn(map, argument)) throw Error("Identifique o responsável no trailer Agente");
    const changes = files("diff", "--cached", "--no-renames", "--name-only", "-z");
    for (const path of changes) check(map, path, argument);
    if (
      files(
        "diff",
        "--cached",
        "--no-renames",
        "--diff-filter=MDT",
        "--name-only",
        "-z",
        "--",
        ".coord/recados/",
      ).length
    )
      throw Error("Recados são imutáveis");
    if (git("branch", "--show-current").trim() === "main") throw Error("Use um branch de trabalho");
  }
  console.log("Mapa válido para %d arquivos.", paths.length);
} else throw Error("Use dono <caminho> ou verificar [responsável]");
