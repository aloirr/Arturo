import type { FastifyRequest } from "fastify";
import { personalKey } from "./auth";

// O serviço continua em loopback. Somente o proxy local termina o TLS.
export function accessPolicy(port: number, service: boolean, configured?: string) {
  const secure = configured !== undefined;
  const site = new URL(configured ?? `http://127.0.0.1:${port}`);
  if (secure && (!service || site.protocol !== "https:" || site.origin !== configured))
    throw Error("Informe uma origem HTTPS canônica, sem caminho, parâmetros ou credenciais.");
  const host = site.host;
  return {
    secure,
    key: secure ? "__Host-arturo_session" : service ? "arturo_service_session" : personalKey,
    html: service
      ? `data-arturo="service" data-registration="${secure ? "closed" : "open"}"`
      : 'data-arturo="local"',
    accepts({ headers, method }: Pick<FastifyRequest, "headers" | "method">) {
      if (headers.host !== host) return false;
      if (secure) {
        if (headers["x-forwarded-proto"] !== "https") return false;
        if (headers["x-forwarded-host"] !== undefined && headers["x-forwarded-host"] !== host)
          return false;
      } else if (
        Object.keys(headers).some((h) => h === "forwarded" || h.startsWith("x-forwarded-"))
      ) {
        return false;
      }
      if (headers.origin !== undefined && headers.origin !== site.origin) return false;
      return (
        method === "GET" ||
        method === "HEAD" ||
        (headers.origin === site.origin && headers["x-arturo"] === "local")
      );
    },
  };
}
