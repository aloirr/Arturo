import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import {
  changePassword,
  credentials,
  enrollment,
  personalLogin,
  serviceLogin,
  newPassword,
} from "../../packages/contracts/src";
import { hashPassword } from "../../apps/api/src/auth";
import { testAccount } from "../support/account";

const email = "conta@example.test";
const testPassword = (length: number) => `Ç!${randomUUID().slice(0, length - 2)}`;

test("RN-SEG-05 a criação aceita oito e dez caracteres sem exigir algarismo", () => {
  for (const password of [
    testPassword(8),
    testPassword(10),
    `${"á".repeat(7)}!`,
    `${"á".repeat(3)} ${"a".repeat(4)}!`,
    `${"a".repeat(199)}💡`,
  ]) {
    expect(newPassword.safeParse(password).success).toBe(true);
    expect(credentials.safeParse({ username: "exemplo", password }).success).toBe(true);
    expect(enrollment.safeParse({ email, password, confirmation: password }).success).toBe(true);
  }
});

test("RN-SEG-05 conta os caracteres úteis e rejeita espaços nas pontas sem cortar a senha", () => {
  for (const password of [
    testPassword(7),
    `${"ç".repeat(6)}💡`,
    `${"a".repeat(6)}   !`,
    "a".repeat(8),
    `!${"2".repeat(8)}`,
    `${"a".repeat(7)}٢`,
    ` ${testPassword(8)}`,
    `${testPassword(8)}\t`,
    `${"a".repeat(200)}!`,
  ]) {
    expect(newPassword.safeParse(password).success).toBe(false);
  }
});

test("RF-25 o login só normaliza o e-mail e preserva a senha como foi informada", () => {
  for (const password of ["x", " ".repeat(3), testPassword(10), "a".repeat(200)]) {
    const login = serviceLogin.parse({ email: ` ${email.toUpperCase()} `, password });
    expect(login.email).toBe(email);
    expect(login.password === password).toBe(true);
    expect(personalLogin.safeParse({ username: "conta", password }).success).toBe(true);
  }
  for (const input of [
    { email, password: "" },
    { email, password: "a".repeat(201) },
    testAccount("conta"),
    { email: "conta", password: "x" },
    { email, password: "x", admin: true },
  ])
    expect(serviceLogin.safeParse(input).success).toBe(false);
});

test("RF-26 e RF-27 exigem confirmação, senha distinta do e-mail e troca real", () => {
  const password = testPassword(10);
  for (const input of [
    { email, password },
    { email, password, confirmation: `${password}!` },
    { email, password: email.toUpperCase(), confirmation: email.toUpperCase() },
  ])
    expect(enrollment.safeParse(input).success).toBe(false);
  expect(
    changePassword.safeParse({ current: password, password, confirmation: password }).success,
  ).toBe(false);
});

test("RN-SEG-05 a mesma senha recebe sal independente e Argon2id", async () => {
  const password = testPassword(10);
  const first = await hashPassword(password);
  const second = await hashPassword(password);
  expect(first.salt !== second.salt && first.digest !== second.digest).toBe(true);
  expect(/^argon2id:[a-f0-9]{64}$/.test(first.digest)).toBe(true);
});
