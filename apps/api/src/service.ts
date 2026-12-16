import { makeApp } from "./app";
import { personal } from "./personal";
import { mailSocket } from "./mail";

const url = process.env.ARTURO_DATABASE_URL;
if (!url) throw Error("Defina ARTURO_DATABASE_URL para o serviço.");
const port = Number(process.env.PORT ?? 3401);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error("Porta inválida.");
process.umask(0o077);
const app = makeApp("service");
try {
  // O serviço não herda perfis de CLI nem o motor de IA do computador pessoal.
  await personal(app, port, {
    url,
    origin: process.env.ARTURO_ORIGIN,
    sendCode: mailSocket(process.env.ARTURO_MAIL_SOCKET),
  });
  for (const signal of ["SIGTERM", "SIGINT"] as const)
    process.once(signal, async () => {
      await app.close();
    });
  await app.listen({ port, host: "127.0.0.1" });
  console.log("Arturo em 127.0.0.1", port);
} catch {
  await app.close();
  console.error("O Arturo não iniciou. Confira porta, origem, banco, papéis e migrações.");
  process.exitCode = 1;
}
