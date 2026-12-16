// Formato Macuxi. O candidato ainda não contém aprovação nem assinatura.
import { execFileSync } from "node:child_process";
import { createHash, verify } from "node:crypto";
import { zstdDecompressSync } from "node:zlib";
import migrations from "./src/migrations.json" with { type: "json" };

export const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
export const json = (value) => `${JSON.stringify(value, null, 2)}\n`;
export const payload = [
  "AVISOS.txt",
  "apps/api/src/service.mjs",
  "apps/api/src/migrate.mjs",
  "apps/api/src/mailer.mjs",
  "apps/web/dist/index.html",
  "versao.json",
  ...migrations.map((name) => `apps/api/src/${name}`),
].sort();

function requireMatch(ok, reason) {
  if (!ok) throw Error(reason);
}

export function revision(version, sha) {
  requireMatch(
    typeof version === "string" &&
      typeof sha === "string" &&
      /^\d+\.\d+\.\d+$/.test(version) &&
      /^[0-9a-f]{64}$/.test(sha),
    "Versão ou SHA-256 do Git inválido.",
  );
  return { produto: "arturo", versao: version, sha, migracao_head: migrations.at(-1) };
}

export function archiveName(version, sha) {
  revision(version, sha);
  return `arturo-v${version}-${sha}.tar.zst`;
}

export function candidate(version, sha, archiveHash, sumsHash) {
  const { produto, versao, migracao_head } = revision(version, sha);
  return {
    produto,
    versao,
    sha,
    pacote_arquivo: archiveName(versao, sha),
    pacote_sha256: archiveHash,
    sha256sums_interno_sha256: sumsHash,
    imagens_digests: {},
    mail_incluido: true,
    migracao_head,
  };
}

export function sums(files) {
  return payload.map((file) => `${sha256(files.get(file))}  ${file}\n`).join("");
}

// A lista permitida determina os nomes gravados. O tar só lê os bytes em memória.
function readArchive(archive) {
  const limit = 32 * 1024 * 1024;
  const input = zstdDecompressSync(archive, { maxOutputLength: limit });
  const tar = (...args) =>
    execFileSync("tar", args, {
      input,
      env: { PATH: process.env.PATH, LC_ALL: "C" },
      maxBuffer: limit,
      timeout: 10000,
    });
  const listing = tar("-tvf", "-", "--numeric-owner", "--quoting-style=escape")
    .toString()
    .trimEnd()
    .split("\n");
  const expected = ["SHA256SUMS", ...payload];
  requireMatch(
    listing.length === expected.length &&
      listing.every((line) => line.startsWith("-")) &&
      tar("-tf", "-", "--quoting-style=escape").toString() === `${expected.join("\n")}\n`,
    "Inventário inesperado no pacote.",
  );
  return new Map(expected.map((name) => [name, tar("-xOf", "-", "--", name)]));
}

export function verifyRelease({
  version,
  sha,
  issue,
  reviewer,
  publicKey,
  manifest,
  signature,
  archive,
  external,
}) {
  const expected = revision(version, sha);
  requireMatch(
    publicKey?.type === "public" && publicKey.asymmetricKeyType === "ed25519",
    "Chave pública Ed25519 obrigatória.",
  );
  const raw = Buffer.from(signature.trim(), "base64");
  requireMatch(
    raw.length === 64 &&
      raw.toString("base64") === signature.trim() &&
      verify(null, Buffer.from(manifest), publicKey, raw),
    "Assinatura inválida.",
  );
  const data = JSON.parse(manifest);
  const approved = data.aprovado_em_utc;
  requireMatch(
    Number.isSafeInteger(issue) &&
      issue > 0 &&
      typeof reviewer === "string" &&
      /^[a-zA-Z0-9][a-zA-Z0-9-]{0,38}$/.test(reviewer) &&
      typeof approved === "string" &&
      /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(approved) &&
      Number.isFinite(Date.parse(approved)) &&
      new Date(approved).toISOString() === approved.replace(/:(\d\d)Z$/, ":$1.000Z"),
    "Dados de aprovação inválidos.",
  );
  const build = candidate(version, sha, sha256(archive), data.sha256sums_interno_sha256);
  requireMatch(
    manifest ===
      json({ ...build, issue_numero: issue, aprovado_por: reviewer, aprovado_em_utc: approved }),
    "Manifesto divergente da versão, pacote ou aprovação esperada.",
  );
  requireMatch(
    external === `${build.pacote_sha256}  ${build.pacote_arquivo}\n`,
    "SHA256SUMS externo divergente.",
  );
  const files = readArchive(archive);
  const internal = files.get("SHA256SUMS");
  requireMatch(
    sha256(internal) === build.sha256sums_interno_sha256 &&
      internal.equals(Buffer.from(sums(files))),
    "SHA256SUMS interno divergente.",
  );
  requireMatch(
    files.get("versao.json").equals(Buffer.from(json(expected))),
    "Revisão interna divergente.",
  );
  return files;
}
