import { test } from "node:test";
import assert from "node:assert/strict";
import { check } from "../scripts/guardiao.mjs";

test("RN-GOV-01 recusa arquivos de credenciais antes de preparar um PR", () => {
  const owners = { exemplo: ["apps/"] };
  for (const name of [
    ".env.local", "assinatura.key", "cliente.pem", "certificado.p12", "empresa.PFX",
    "chaves.jks", "app.keystore", "id_rsa", "id_ed25519", ".pgpass", "credentials.json",
  ]) {
    assert.throws(() => check(owners, `apps/api/${name}`, "exemplo"), /Material sensível/);
  }
  assert.equal(check(owners, "apps/api/credentials.ts", "exemplo"), "exemplo");
});
