// Carregado apenas pelo ensaio local do executável extraído. Nenhum envio real.
import { randomUUID } from "node:crypto";
globalThis.fetch = async (url, options) => {
  const data = JSON.parse(options.body);
  const code = data.text.match(/\b[0-9]{6}\b/)?.[0];
  if (
    url !== "https://api.resend.com/emails" ||
    options.redirect !== "error" ||
    options.method !== "POST" ||
    !options.headers.Authorization?.startsWith("Bearer ") ||
    data.to.length !== 1 ||
    data.to[0] !== process.env.TEST_RECIPIENT ||
    !code
  )
    return Response.json({}, { status: 400 });
  process.send(code);
  return Response.json({ id: randomUUID() });
};
