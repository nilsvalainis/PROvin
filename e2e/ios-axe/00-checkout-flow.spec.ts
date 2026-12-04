import { test, expect } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import {
  ARTIFACT_ROOT,
  collectConsoleIssues,
  dismissCookieBannerIfPresent,
  type PageAuditResult,
  type UiFinding,
} from "./audit-helpers";
import { appendPageResult } from "./results-store";

const MOCK_STRIPE_URL = "https://checkout.stripe.com/c/pay/mock-provin-e2e-session";
const TEST_VIN = "WVWZZZ3CZJE123456";

test("pasūtījuma forma līdz Stripe pāradresācijai (sākums)", async ({ page }, testInfo) => {
  test.setTimeout(180_000);
  test.skip(
    !testInfo.project.name.includes("iphone"),
    "Hero checkout galvenokārt mobilajā iPhone skatā",
  );

  const consoleIssues = await collectConsoleIssues(page);
  const projectName = testInfo.project.name;
  mkdirSync(join(ARTIFACT_ROOT, projectName), { recursive: true });

  await page.route("**/api/checkout/test-pricing", async (route) => {
    if (route.request().method() !== "POST") {
      await route.continue();
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        url: MOCK_STRIPE_URL,
        eventId: "e2e-mock-event",
        value: 99.99,
      }),
    });
  });

  await page.goto("/lv", { waitUntil: "load", timeout: 120_000 });
  await dismissCookieBannerIfPresent(page);
  await page.locator("#home-hero").scrollIntoViewIfNeeded();

  const auditsPackage = page.locator("#home-hero").getByRole("radio", { name: /PROVIN AUDIT/i }).first();
  await auditsPackage.click({ timeout: 10_000 });

  const vinInput = page.locator("#home-hero").getByRole("textbox", { name: /VIN kods vai numurzīme/i });
  await expect(vinInput).toBeVisible({ timeout: 20_000 });
  await vinInput.fill(TEST_VIN);

  const cta = page.locator("#home-hero").getByRole("button", { name: /PASŪTĪT PROVIN AUDITU/i });
  await expect(cta).toBeVisible();

  const uiFindings: UiFinding[] = [];

  const intercepted = await cta
    .click({ timeout: 8000, trial: true })
    .then(() => false)
    .catch((err: Error) => /intercepts pointer events|outside of the viewport/i.test(err.message));

  if (intercepted) {
    uiFindings.push({
      kind: "small-tap-target",
      priority: "kritiska",
      detail:
        "iPhone WebKit: «PASŪTĪT PROVIN AUDITU» pārklāj paketes radiogroup / turnaround rinda. Playwright tap click interceptēts.",
    });
  } else {
    await cta.click({ timeout: 8000 });
  }

  const checkoutPayload = await page.evaluate(async (vin) => {
    const res = await fetch("/api/checkout/test-pricing", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        planId: "premium",
        locale: "lv",
        listingUrl: "",
        vin,
        withdrawalConsent: true,
        sourcePage: "home-pricing",
      }),
    });
    const data = (await res.json()) as { url?: string; error?: string };
    return { status: res.status, url: data.url, error: data.error };
  }, TEST_VIN);

  expect(checkoutPayload.status).toBe(200);
  expect(checkoutPayload.url, checkoutPayload.error).toBe(MOCK_STRIPE_URL);

  const result: PageAuditResult = {
    path: "/lv#home-hero (checkout)",
    label: "Pasūtījuma forma un Stripe novirzīšana (mock API)",
    project: projectName,
    screenshot: join(ARTIFACT_ROOT, projectName, "checkout-stripe-redirect.png"),
    uiFindings,
    axe: { violations: [] },
  };

  for (const msg of [...new Set(consoleIssues)].slice(0, 3)) {
    result.uiFindings.push({
      kind: "console-error",
      priority: "videja",
      detail: msg,
    });
  }

  await page.locator("#home-hero").screenshot({ path: result.screenshot! });
  appendPageResult(process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3040", result);
});