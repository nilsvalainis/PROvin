import { defineConfig, devices } from "@playwright/test";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = dirname(fileURLToPath(import.meta.url));
const ADMIN_STATE = join(ROOT, ".artifacts/admin-storage.json");
const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3040";

export default defineConfig({
  testDir: ROOT,
  globalSetup: join(ROOT, "global-setup.ts"),
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: 1,
  workers: 1,
  reporter: [["list"], [join(ROOT, "reporters/audit-reporter.ts")]],
  timeout: 180_000,
  use: {
    baseURL,
    trace: "off",
    video: "off",
  },
  projects: [
    {
      name: "iphone-webkit",
      testMatch: /(public-pages|checkout-flow|00-checkout-flow)\.spec\.ts/,
      use: {
        ...devices["iPhone 15"],
        browserName: "webkit",
      },
    },
    {
      name: "iphone-webkit-admin",
      testMatch: /admin-pages\.spec\.ts/,
      use: {
        ...devices["iPhone 15"],
        browserName: "webkit",
        storageState: ADMIN_STATE,
      },
    },
    {
      name: "desktop-chrome",
      testMatch: /(public-pages|checkout-flow|00-checkout-flow)\.spec\.ts/,
      use: {
        ...devices["Desktop Chrome"],
        browserName: "chromium",
      },
    },
    {
      name: "desktop-chrome-admin",
      testMatch: /admin-pages\.spec\.ts/,
      use: {
        ...devices["Desktop Chrome"],
        browserName: "chromium",
        storageState: ADMIN_STATE,
      },
    },
  ],
});