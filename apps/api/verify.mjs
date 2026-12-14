import { createPublicKey } from "node:crypto";
import { mkdir, readFile, realpath, writeFile } from "node:fs/promises";
import { dirname, join, resolve, sep } from "node:path";
import { parseArgs } from "node:util";
import { archiveName, verifyRelease } from "./manifest.mjs";

async function main() {
  const text = { type: "string" };
  const { values: args } = parseArgs({
    options: {
      dir: text,
      versao: text,
      sha: text,
      issue: text,
      aprovador: text,
      "chave-publica": text,
      extrair: text,
    },
  });
  if (
    !args.dir ||
    !args["chave-publica"] ||
    !args.aprovador ||
    !/^[1-9]\d*$/.test(args.issue ?? "")
  )
    throw Error("Informe --dir, --versao, --sha, --issue, --aprovador e --chave-publica.");
  const name = archiveName(args.versao, args.sha);
  const root = await realpath(args.dir);
  const keyFile = await realpath(args["chave-publica"]);
  if (keyFile.startsWith(root + sep))
    throw Error("A chave de confiança deve ficar fora da versão recebida.");
  const pem = await readFile(keyFile, "utf8");
  if (!pem.startsWith("-----BEGIN PUBLIC KEY-----")) throw Error("Informe a chave pública PEM.");
  const files = verifyRelease({
    version: args.versao,
    sha: args.sha,
    issue: Number(args.issue),
    reviewer: args.aprovador,
    publicKey: createPublicKey(pem),
    manifest: await readFile(join(root, "manifesto.json"), "utf8"),
    signature: await readFile(join(root, "manifesto.json.sig"), "utf8"),
    archive: await readFile(join(root, name)),
    external: await readFile(join(root, "SHA256SUMS"), "utf8"),
  });
  if (args.extrair) {
    const dir = resolve(args.extrair);
    await mkdir(dir, { mode: 0o700 });
    for (const [file, contents] of files) {
      const target = join(dir, file);
      await mkdir(dirname(target), { recursive: true, mode: 0o700 });
      await writeFile(target, contents, { mode: 0o600, flag: "wx" });
    }
  }
  console.log("Assinatura, aprovação e conteúdo conferidos.", name);
}
main().catch((error) => {
  console.error("Versão recusada.", error.code ?? error.message);
  process.exitCode = 1;
});
