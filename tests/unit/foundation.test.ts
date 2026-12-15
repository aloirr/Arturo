import { expect, test } from "vitest";
import { makeApp } from "../../apps/api/src/app";
import { evaluate, percentage } from "../../packages/policies/src";
const valid = { route: "simulator", prompt: "Exemplo", mode: "Manual", agents: ["Claude"] };
test("RN-CUSTO-001 permite somente simulação sem despesa", () => {
  expect(evaluate(valid)).toMatchObject({ allowed: true, extraCostCents: 0 });
});
test.each(["paid", "subscription", "unknown", "", null])("RN-CUSTO-008 bloqueia %s", (route) => {
  expect(evaluate({ ...valid, route }).allowed).toBe(false);
});
test.each([
  { prompt: "  " },
  { prompt: "x".repeat(4001) },
  { agents: [] },
  { agents: ["Claude", "Gemini"] },
  { agents: ["Outro"] },
  { admin: true },
])("RF-01 rejeita tarefa inválida %j", (part) => {
  expect(evaluate({ ...valid, ...part }).allowed).toBe(false);
});
test("RN-UI-01 limita avanço", () => {
  expect([-5, 58.3, 120].map(percentage)).toEqual([0, 58, 100]);
  expect(() => percentage(NaN)).toThrow();
});
test("API valida sem devolver o prompt e sem despachar", async () => {
  const app = makeApp();
  try {
    expect((await app.inject("/health")).json().externalProviders).toBe(false);
    for (const [patch, status] of [
      [{}, 200],
      [{ route: "paid" }, 403],
      [{ prompt: "" }, 400],
    ] as const) {
      const res = await app.inject({
        method: "POST",
        url: "/v1/simulations/validate",
        payload: { ...valid, ...patch },
      });
      expect(res.statusCode).toBe(status);
      expect(res.body).not.toContain(valid.prompt);
    }
  } finally {
    await app.close();
  }
});
