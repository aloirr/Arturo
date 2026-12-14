import Fastify from "fastify";
import { evaluate } from "@arturo/policies";
export function makeApp(local: boolean | "service" = false) {
  const app = Fastify({ logger: false, bodyLimit: 32768 });
  app.get("/health", async () => ({
    status: "ok",
    mode: local === "service" ? "service" : local ? "local" : "demo",
    externalProviders: false,
  }));
  app.post("/v1/simulations/validate", async (req, reply) => {
    const result = evaluate(req.body);
    return reply.code(result.allowed ? 200 : result.reason === "invalid" ? 400 : 403).send(result);
  });
  return app;
}
