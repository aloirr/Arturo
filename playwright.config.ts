import { defineConfig } from "@playwright/test";
export default defineConfig({
  webServer: {
    command: "pnpm exec vite preview apps/web --port 3491 --host 127.0.0.1 --strictPort",
    url: "http://127.0.0.1:3491",
    timeout: 10000,
  },
  testDir: "tests/e2e",
  workers: 1,
  timeout: 14000,
  use: {
    browserName: "chromium",
    launchOptions: { executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium" },
  },
});
