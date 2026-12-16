import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import {
  changePassword,
  codeMinutes,
  confirmAccess,
  credentials,
  enrollment,
  personalLogin,
  serviceLogin,
} from "@arturo/contracts";
import { attemptLimit, authenticate, endSession, replacePassword, session } from "./auth";
import { activationKey, confirmCode, requestCode } from "./activation";
import type { Database } from "./database";
import { mailSocket, type Deliver } from "./mail";

const invalid = { message: "Revise os dados informados." };
const forbidden = { message: "Entre novamente para acessar este espaço." };
const invalidCode = {
  message:
    "Confira o código. Se ele expirou ou você esgotou as tentativas, volte ao login e reinicie o primeiro acesso.",
};
function limit(res: FastifyReply, seconds = 60) {
  return res
    .code(429)
    .header("Retry-After", seconds)
    .send({
      message:
        seconds > 60
          ? "Limite de tentativas atingido. Tente novamente em 15 minutos."
          : "Aguarde um minuto antes de tentar novamente.",
    });
}
export function accessRoutes(
  app: FastifyInstance,
  db: Database,
  key: string,
  service: boolean,
  secure: boolean,
  send: Deliver = mailSocket(),
) {
  const token = (req: FastifyRequest) => req.cookies[key] ?? "";
  const browser = (req: FastifyRequest) => req.cookies[activationKey] ?? "";
  const cookie = {
    path: secure ? "/" : "/v1",
    secure,
    httpOnly: true,
    sameSite: "strict" as const,
  };
  function grant(res: FastifyReply, result: { username: string; token: string; maxAge: number }) {
    res.setCookie(key, result.token, { ...cookie, maxAge: result.maxAge });
    return { username: result.username };
  }

  const allowAttempt = attemptLimit(service);
  for (const action of ["register", "login"]) {
    app.post(`/v1/${action}`, async (req, res) => {
      const create = action === "register";
      if (secure && create)
        return res.code(403).send({ message: "O cadastro pelo site está desativado." });
      const contract = service
        ? create
          ? enrollment
          : serviceLogin
        : create
          ? credentials
          : personalLogin;
      const parsed = contract.safeParse(req.body);
      if (!parsed.success) return res.code(400).send(invalid);
      const account = parsed.data;
      const identity = "email" in account ? account.email : account.username;
      if (!allowAttempt(identity)) return limit(res);
      const result = await authenticate(db, identity, account.password, create, token(req), key);
      if (result === "first" && secure) return res.code(202).send({ firstAccess: true });
      if (result === "blocked") return limit(res, 900);
      if (typeof result === "string")
        return res.code(401).send({
          message: service
            ? "E-mail ou senha inválidos."
            : create
              ? "Nome indisponível. Escolha outro."
              : "Usuário ou senha inválidos.",
        });
      return grant(res, result);
    });
  }
  app.post("/v1/logout", async (req, res) => {
    await endSession(db, token(req), key);
    res.clearCookie(key, cookie);
    return { ok: true };
  });
  if (!service) return;
  const allowChange = attemptLimit(true);
  app.post("/v1/password", async (req, res) => {
    const user = await session(db, token(req), key);
    if (!user || user.username !== req.headers["x-arturo-user"])
      return res.code(401).send(forbidden);
    if (!allowChange(user.id)) return limit(res);
    const data = changePassword.safeParse(req.body);
    if (!data.success) return res.code(400).send(invalid);
    const result = await replacePassword(
      db,
      user,
      token(req),
      key,
      data.data.current,
      data.data.password,
    );
    if (result === "blocked") return limit(res, 900);
    if (result === "invalid")
      return res.code(400).send({ message: "Escolha uma senha diferente do e-mail." });
    if (result === "denied") return res.code(400).send({ message: "Confira a senha atual." });
    return grant(res, result);
  });
  app.route({
    method: ["GET", "POST"],
    url: "/v1/session",
    handler: async (req, res) => {
      const user = await session(
        db,
        token(req),
        key,
        req.method === "POST" ? req.headers["x-arturo-user"] : undefined,
      );
      if (!user || user.username !== req.headers["x-arturo-user"])
        return res.code(401).send(forbidden);
      return { idle: user.idle, remaining: user.remaining };
    },
  });

  if (!secure) return;
  const allowCode = attemptLimit(true);
  for (const resend of [false, true]) {
    app.post(resend ? "/v1/first-access/resend" : "/v1/first-access", async (req, res) => {
      if (!allowCode("request")) return limit(res);
      const data = resend
        ? { success: true as const, data: undefined }
        : enrollment.safeParse(req.body);
      if (!data.success) return res.code(400).send(invalid);
      const result = await requestCode(db, data.data, send, browser(req));
      if (result === "invalid")
        return res
          .code(400)
          .send({ message: "Volte ao login e inicie o primeiro acesso novamente." });
      if (result === "unavailable")
        return res
          .code(503)
          .send({ message: "Não foi possível enviar o código. Tente novamente mais tarde." });
      if ("retry" in result) return limit(res, result.retry);
      res.setCookie(activationKey, result.browser, { ...cookie, maxAge: codeMinutes * 60 });
      return { ok: true };
    });
  }
  app.post("/v1/first-access/confirm", async (req, res) => {
    if (!allowCode("confirm")) return limit(res);
    const data = confirmAccess.safeParse(req.body);
    if (!data.success) return res.code(400).send(invalidCode);
    const result = await confirmCode(db, browser(req), data.data.code, token(req), key);
    if (!result) return res.code(400).send(invalidCode);
    res.clearCookie(activationKey, cookie);
    return grant(res, result);
  });
}
