import { z } from "zod";

export const passwordMin = 8;
export const passwordMax = 200;
export const codeMinutes = 10;
export const resendSeconds = 60;
export const idleSeconds = 3600;
export const passwordRules = [
  {
    text: `${passwordMin} caracteres sem contar espaços`,
    valid: (s: string) => [...s.replace(/\s/g, "")].length >= passwordMin,
  },
  { text: "Uma letra", valid: (s: string) => /\p{L}/u.test(s) },
  { text: "Um caractere especial", valid: (s: string) => /[^\p{L}\p{N}\s]/u.test(s) },
];

export const email = z.string().trim().toLowerCase().max(254).pipe(z.email());
const enteredPassword = z
  .string()
  .min(1)
  .refine((s) => [...s].length <= passwordMax, {
    message: `A senha pode ter até ${passwordMax} caracteres.`,
  });
export const newPassword = enteredPassword.superRefine((s, ctx) => {
  if (s !== s.trim())
    ctx.addIssue({ code: "custom", message: "Retire os espaços do início e do fim da senha." });
  for (const rule of passwordRules)
    if (!rule.valid(s)) ctx.addIssue({ code: "custom", message: rule.text });
});

export const personalLogin = z.strictObject({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9][a-z0-9_.-]{2,31}$/),
  password: enteredPassword,
});
export const credentials = personalLogin.extend({ password: newPassword });
export const serviceLogin = z.strictObject({ email, password: enteredPassword });
const chosen = z.strictObject({ password: newPassword, confirmation: enteredPassword });
function matches(input: z.infer<typeof chosen>, ctx: z.RefinementCtx) {
  if (input.password !== input.confirmation)
    ctx.addIssue({ code: "custom", path: ["confirmation"], message: "As senhas não coincidem." });
}
export const enrollment = chosen.extend({ email }).superRefine((input, ctx) => {
  matches(input, ctx);
  if (input.email === input.password.toLowerCase())
    ctx.addIssue({
      code: "custom",
      path: ["password"],
      message: "A senha não pode ser igual ao e-mail.",
    });
});
export const confirmAccess = z.strictObject({ code: z.string().regex(/^[0-9]{6}$/) });
export const changePassword = chosen
  .extend({ current: enteredPassword })
  .superRefine((input, ctx) => {
    matches(input, ctx);
    if (input.password === input.current)
      ctx.addIssue({
        code: "custom",
        path: ["password"],
        message: "A nova senha precisa ser diferente da atual.",
      });
  });
export type LoginResult = { firstAccess: true } | { username: string };
export type SessionTime = { idle: number; remaining: number };
