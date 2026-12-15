import { expect, test } from "vitest";
import { attemptLimit } from "../../apps/api/src/auth";
import { accessPolicy } from "../../apps/api/src/origin";

const host = "arturo.example";
const origin = `https://${host}`;
const site = accessPolicy(3401, true, origin);
const headers = { host, origin, "x-forwarded-proto": "https", "x-arturo": "local" };

test("RN-SEG-03 limita cada conta durante um minuto e preserva o acesso das demais", () => {
  const allow = attemptLimit(true);
  for (let i = 0; i < 10; i++) expect(allow("primeira", i)).toBe(true);
  expect(allow("primeira", 59999)).toBe(false);
  expect(allow("segunda", 59999)).toBe(true);
  expect(allow("primeira", 60000)).toBe(true);
  expect(allow("primeira", 60000)).toBe(false);
});

test("RN-SEG-03 preserva o teto por processo no serviço e no modo pessoal", () => {
  for (const service of [true, false]) {
    const allow = attemptLimit(service);
    for (let i = 0; i < (service ? 60 : 10); i++) expect(allow(`conta${i}`, 0)).toBe(true);
    expect(allow("outra", 59999)).toBe(false);
    expect(allow("outra", 60000)).toBe(true);
  }
});

test("RF-19 o serviço HTTPS aceita a origem cadastrada e isola a sessão", () => {
  expect(site.accepts({ method: "POST", headers })).toBe(true);
  expect(site.accepts({ method: "GET", headers: { host, "x-forwarded-proto": "https" } })).toBe(
    true,
  );
  expect(site.key).toBe("__Host-arturo_session");
  expect(site.html).toContain('data-registration="closed"');
  expect(() => accessPolicy(3401, false, origin)).toThrow();
});

test.each([
  "",
  "http://arturo.example",
  "https://arturo.example/login",
  "https://arturo.example?origem=2",
  "https://arturo.example#ancora",
  "https://visitante@arturo.example",
  "https://arturo.example/",
])("RN-SEG-03 rejeita configuração fora do contrato de origem (%s)", (url) => {
  expect(() => accessPolicy(3401, true, url)).toThrow();
});

test("RN-SEG-03 alterações precisam de origem, host, TLS e cabeçalho do Arturo", () => {
  for (const override of [
    { host: "outro.example" },
    { origin: undefined },
    { origin: "https://outro.example" },
    { "x-arturo": undefined },
    { "x-forwarded-proto": "http" },
    { "x-forwarded-proto": undefined },
    { "x-forwarded-host": "outro.example" },
  ])
    expect(site.accepts({ method: "POST", headers: { ...headers, ...override } })).toBe(false);
});

test("RF-19 o modo pessoal e a preparação do serviço recusam proxy e não compartilham o cookie", () => {
  const local = accessPolicy(3401, false);
  const server = accessPolicy(3401, true);
  const direct = { host: "127.0.0.1:3401" };
  expect(local.key).toBe("arturo_session");
  expect(local.key).not.toBe(server.key);
  expect(server.key).not.toBe(site.key);
  for (const policy of [local, server]) {
    expect(policy.accepts({ method: "GET", headers: direct })).toBe(true);
    for (const extra of [{ forwarded: "proto=https" }, { "x-forwarded-for": "127.0.0.1" }])
      expect(policy.accepts({ method: "GET", headers: { ...direct, ...extra } })).toBe(false);
  }
});
