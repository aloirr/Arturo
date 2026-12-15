import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { accessSync, constants, copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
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

test("o mapa veta commits na main e aceita a branch de trabalho", () => {
  const cwd = mkdtempSync(join(tmpdir(), "arturo-commit-"));
  const env = { PATH: process.env.PATH, HOME: cwd };
  try {
    execFileSync("git", ["init", "-q", "--initial-branch=main"], { cwd, env });
    execFileSync("git", ["config", "core.hooksPath", ".githooks"], { cwd, env });
    const verificar = () =>
      spawnSync(process.execPath, [join(process.cwd(), "scripts/coord.mjs"), "verificar", "governanca"], {
        cwd, env, encoding: "utf8", timeout: 5000,
      });
    const bloqueado = verificar();
    assert.equal(bloqueado.status, 1);
    assert.match(bloqueado.stderr, /Use um branch de trabalho/);
    execFileSync("git", ["switch", "-q", "-c", "trabalho"], { cwd, env });
    assert.equal(verificar().status, 0);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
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

test("o envio permite avançar uma branch e recusa reescrever uma referência existente", () => {
  const cwd = mkdtempSync(join(tmpdir(), "arturo-ancestral-"));
  const env = { PATH: process.env.PATH, HOME: cwd };
  const local = (...args) => execFileSync("git", args, { cwd, env, encoding: "utf8" }).trim();
  try {
    local("init", "-q", "--initial-branch=trabalho", "--object-format=sha256");
    local("config", "core.hooksPath", ".githooks");
    local("config", "user.name", "Testes");
    local("config", "user.email", "testes@localhost");
    const tree = local("write-tree");
    const criar = (texto, ...ancestral) => local("commit-tree", tree, "-m", texto, ...ancestral);
    const base = criar("base");
    const outro = criar("outro histórico");
    const atual = criar("avanço", "-p", base);
    local("update-ref", "HEAD", atual);
    const enviar = (anterior) => spawnSync(join(process.cwd(), ".githooks/pre-push"), [], {
      cwd, env, encoding: "utf8", timeout: 5000,
      // A referência final interrompe a prova sem iniciar a suíte de novo.
      input: `HEAD ${atual} refs/heads/trabalho ${anterior}\nHEAD ${atual} refs/heads/main ${base}\n`,
    });
    const recusa = enviar(outro);
    assert.equal(recusa.status, 1);
    assert.match(recusa.stderr, /reescrita de histórico/);
    for (const anterior of [base, "0".repeat(atual.length)]) {
      const permissao = enviar(anterior);
      assert.equal(permissao.status, 1);
      assert.match(permissao.stderr, /Push direto para main bloqueado/);
    }
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});

test("a governança tem seu próprio workspace mesmo dentro de outro projeto", () => {
  const root = mkdtempSync(join(tmpdir(), "arturo-pnpm-"));
  try {
    writeFileSync(join(root, "pnpm-workspace.yaml"), "packages: ['*']\n");
    const hooks = join(root, "copia", ".githooks");
    mkdirSync(hooks, { recursive: true });
    for (const file of ["package.json", "pnpm-workspace.yaml"])
      copyFileSync(join(".githooks", file), join(hooks, file));
    const modules = execFileSync("pnpm", ["--dir", hooks, "root", "--workspace-root"], {
      cwd: root,
      encoding: "utf8",
      env: { PATH: process.env.PATH, HOME: root, npm_config_offline: "true" },
      timeout: 10000,
    });
    assert.equal(modules.trim(), join(hooks, "node_modules"));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("a preferência do Git não oculta um manifesto fora do commit", () => {
  const root = mkdtempSync(join(tmpdir(), "arturo-guardiao-"));
  const cwd = join(root, "copia");
  const env = { PATH: process.env.PATH, HOME: root };
  try {
    execFileSync("git", ["clone", "-q", "--no-local", "--depth=1", ".", cwd], { env });
    const config = (key, value) => execFileSync("git", ["config", key, value], { cwd, env });
    config("core.hooksPath", ".githooks");
    config("status.showUntrackedFiles", "no");
    writeFileSync(join(cwd, "package.json"), "{}\n", { flag: "wx" });
    const reject = (reason) => {
      const result = spawnSync(join(process.cwd(), ".githooks/pre-push"), [], {
        cwd,
        env,
        input: "",
        encoding: "utf8",
        timeout: 5000,
      });
      assert.equal(result.status, 1);
      assert.match(result.stderr, reason);
    };
    reject(/checkout limpo/);
    const exclude = join(root, "ignorar");
    writeFileSync(exclude, "/package.json\n");
    config("core.excludesFile", exclude);
    reject(/não pertence à revisão/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
