import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { accessSync, constants, readFileSync } from "node:fs";
import { test } from "node:test";
import { check } from "../scripts/guardiao.mjs";

const git = (...args) => execFileSync("git", args, { encoding: "utf8" });
const map = JSON.parse(readFileSync(".coord/donos.json", "utf8"));

test("a verificação inicial só admite a governança e o README", () => {
  const paths = git("ls-files", "-z", "--cached", "--others", "--exclude-standard");
  for (const path of paths.split("\0").filter(Boolean))
    check(map, path, path === "README.md" ? "gerente-projetos" : "governanca");
});

test("os dois hooks estão ativos e executáveis", () => {
  assert.equal(git("config", "--get", "core.hooksPath").trim(), ".githooks");
  for (const file of ["commit-msg", "pre-push"]) accessSync(`.githooks/${file}`, constants.X_OK);
});

test("o mapa recusa o papel divergente, material sensível e workflows", () => {
  assert.throws(() => check(map, "AGENTS.md", "testes"), /Responsável inválido/);
  assert.throws(() => check(map, ".githooks/.env"), /Material sensível/);
  assert.throws(() => check(map, ".github/workflows/ci.yml"), /Actions/);
});

test("o hook de commit exige o trailer Agente", () => {
  const result = spawnSync(".githooks/commit-msg", ["/dev/null"], { encoding: "utf8" });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Falta o trailer Agente/);
});

test("o hook de envio rejeita a main antes de iniciar a suíte", () => {
  const sha = git("rev-parse", "HEAD").trim();
  const result = spawnSync(".githooks/pre-push", [], {
    input: `refs/heads/ensaio ${sha} refs/heads/main ${sha}\n`,
    encoding: "utf8",
    timeout: 5000,
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Push direto para main bloqueado/);
});
