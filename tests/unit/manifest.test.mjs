import { execFileSync } from "node:child_process";
import { generateKeyPairSync, sign } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import {
  candidate,
  json,
  payload,
  revision,
  sha256,
  sums,
  verifyRelease,
} from "../../apps/api/manifest.mjs";

const version = "0.7.0";
const sha = "b".repeat(64);
const reviewer = "teste-local";
const { privateKey, publicKey } = generateKeyPairSync("ed25519");
const options = { version, sha, issue: 32, reviewer, publicKey };
function signed(data) {
  const manifest = json(data);
  return { manifest, signature: sign(null, Buffer.from(manifest), privateKey).toString("base64") };
}

function example(change = () => {}) {
  const folder = mkdtempSync(join(tmpdir(), "arturo-signature-"));
  try {
    const files = new Map(payload.map((name) => [name, name]));
    files.set("versao.json", json(revision(version, sha)));
    const internal = sums(files);
    change(files);
    const inventory = ["SHA256SUMS", ...files.keys()];
    for (const [name, content] of files) {
      const file = join(folder, name);
      mkdirSync(join(file, ".."), { recursive: true });
      writeFileSync(file, content);
    }
    writeFileSync(join(folder, "SHA256SUMS"), internal);
    const archive = execFileSync("tar", ["--zstd", "-cf", "-", "-C", folder, ...inventory]);
    const metadata = {
      ...candidate(version, sha, sha256(archive), sha256(internal)),
      issue_numero: options.issue,
      aprovado_por: reviewer,
      aprovado_em_utc: "2026-12-14T11:05:01Z",
    };
    const external = `${metadata.pacote_sha256}  ${metadata.pacote_arquivo}\n`;
    const release = { ...options, archive, external, ...signed(metadata) };
    return { metadata, release };
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}
const { metadata, release } = example();
test("RF-20 aceita assinatura válida e confere todos os arquivos", () => {
  const files = verifyRelease(release);
  expect(Array.from(files.keys())).toEqual(["SHA256SUMS", ...payload]);
  expect(JSON.parse(files.get("versao.json"))).toEqual(revision(version, sha));
});
test.each(["", sha.slice(0, 40), sha.slice(1), sha.toUpperCase()])(
  "RN-ENT-01 exige SHA-256 Git completo (%s)",
  (id) => {
    expect(() => revision(version, id)).toThrow();
  },
);
test("RN-ENT-01 recusa chave, aprovação, conteúdo externo ou assinatura divergente", () => {
  for (const override of [
    { sha: "c".repeat(64) },
    { version: "0.8.0" },
    { issue: 33 },
    { reviewer: "outra-conta" },
    { signature: "" },
    { signature: `${release.signature}!` },
    { manifest: release.manifest.replace("arturo", "outro") },
    { archive: Buffer.from("alterado") },
    { external: "" },
    { publicKey: generateKeyPairSync("ed25519").publicKey },
  ])
    expect(() => verifyRelease({ ...release, ...override })).toThrow();
});
test("RN-ENT-01 a assinatura sozinha não autoriza outra versão, produto ou migração", () => {
  for (const override of [
    { produto: "erp" },
    { mail_incluido: !metadata.mail_incluido },
    { migracao_head: "002-maestro.sql" },
    { aprovado_em_utc: "2026-02-31T10:00:00Z" },
    { issue_numero: 0 },
    { pacote_arquivo: "outro.tar.zst" },
    { sha256sums_interno_sha256: "0".repeat(64) },
    { imagens_digests: { desconhecida: "x" } },
  ])
    expect(() => verifyRelease({ ...release, ...signed({ ...metadata, ...override }) })).toThrow();
});
test("RN-ENT-01 rejeita arquivo extra, arquivo removido e soma interna divergente", () => {
  for (const change of [
    (files) => files.set("extra.txt", "extra"),
    (files) => files.delete("AVISOS.txt"),
    (files) => files.set("apps/web/dist/index.html", "alterado"),
  ])
    expect(() => verifyRelease(example(change).release)).toThrow(/Inventário|interno/);
});
