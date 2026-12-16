import { randomUUID } from "node:crypto";
import { expect, test, vi } from "vitest";
import { credentials } from "../../packages/contracts/src";
import { testAccount } from "../support/account";

vi.mock("node:crypto", { spy: true });

test("RN-SEG-01 gera uma senha válida por conta de teste", () => {
  const first = testAccount("alice");
  const second = testAccount("bob");
  expect(first.password === second.password).toBe(false);
  for (const account of [first, second]) expect(credentials.safeParse(account).success).toBe(true);
});

test("RN-SEG-01 atende ao contrato mesmo quando o UUID não tem letras", () => {
  vi.mocked(randomUUID).mockReturnValueOnce("00000000-0000-4000-8000-000000000000");
  const account = testAccount("visitante");
  expect(credentials.safeParse(account).success).toBe(true);
});

test("RN-SEG-05 a criação exige oito caracteres úteis, letra e caractere especial", () => {
  const sample = testAccount("modelo");
  for (const password of [sample.password.slice(0, 7), "123456789012!", "somenteletras"]) {
    expect(credentials.safeParse({ ...sample, password }).success).toBe(false);
  }
});
