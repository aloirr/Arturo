import { expect, test } from "vitest";
import { check } from "../../scripts/guardiao.mjs";
const map = { web: ["apps/web/"], governanca: [".github/"] };
test("caminho do responsável", () =>
  expect(check(map, "apps/web/src/main.tsx", "web")).toBe("web"));
test.each([
  "apps/web/../api/server",
  "apps/web/.env",
  "apps/web/id.key",
  "apps/api/index.ts",
  ".github/workflows/ci.yml",
])("nega %s", (path) => {
  expect(() => check(map, path)).toThrow();
});
test("bloqueia outro dono ou mapa sobreposto", () => {
  expect(() => check(map, "apps/web/src/index.ts", "governanca")).toThrow();
  expect(() => check({ ...map, admin: ["apps/"] }, "apps/web/src/index.ts")).toThrow();
});
