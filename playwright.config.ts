import { defineConfig } from "@playwright/test";

const APP_PORT = Number(process.env.E2E_APP_PORT || 4600);

/**
 * E2E (galvenie ceļi). Serveris + viltotie Stripe/SMTP startē ar tīru vidi (e2e/support/stack.mjs).
 * Palaišana: `npm run e2e:build` (vienreiz) un `npm run test:e2e`.
 */
export default defineConfig({
  testDir: "./e2e",
  testMatch: /.*\.spec\.ts/,
  globalSetup: "./e2e/support/global-setup.ts",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["github"]] : [["list"]],
  use: {
    baseURL: `http://localhost:${APP_PORT}`,
    trace: "off",
    locale: "lv-LV",
    // Lokāli (mākoņa vidē) var norādīt gatavu Chromium: E2E_CHROMIUM_PATH=/opt/pw-browsers/chromium
    launchOptions: process.env.E2E_CHROMIUM_PATH ? { executablePath: process.env.E2E_CHROMIUM_PATH } : {},
  },
  webServer: {
    command: "node e2e/support/stack.mjs",
    url: `http://localhost:${APP_PORT}/lv`,
    // Vienmēr jauns serveris: admin pieteikšanās limits atmiņā (5 / 15 min) un tīrs stāvoklis.
    reuseExistingServer: false,
    timeout: 120_000,
    // Citādi Playwright beidz ar SIGKILL un e2e dati paliek.
    gracefulShutdown: { signal: "SIGTERM", timeout: 10_000 },
    stdout: "pipe",
  },
});
