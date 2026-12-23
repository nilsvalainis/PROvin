import type { Page } from "@playwright/test";
import { test, expect, fake, dismissCookies, ADMIN_STATE } from "./support/fixtures";

const VIN = "WVWZZZ3CZJE123456";
const API = "**/api/vin-prieksskats";
const NDJSON = "application/x-ndjson; charset=utf-8";
const FOUND = {
  state: "found",
  items: [
    { type: "mileage", count: 12, from: 2018, to: 2024 },
    { type: "damage", count: 1, from: 2021, to: 2021 },
    { type: "photos", count: 24, from: 2021, to: 2021 },
  ],
};

/** Ekrānattēli apskatei: `E2E_SHOTS=<mape>`. */
async function shot(page: Page, name: string) {
  if (!process.env.E2E_SHOTS) return;
  await page.locator("[data-vin-preview]").evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
  await page.screenshot({ path: `${process.env.E2E_SHOTS}/${name}` });
}

test.beforeEach(async () => {
  await fake.reset();
});

for (const [name, width, height] of [["telefons 390", 390, 844], ["dators 1280", 1280, 900]] as const) {
  test(`${name}: ieraksti, «ierakstu nav» un kļūda`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    let body = `${JSON.stringify(FOUND)}\n`;
    let status = 200;
    await page.route(API, (route) => route.fulfill({ status, contentType: NDJSON, body }));
    await page.goto("/lv?prieksskats");
    await dismissCookies(page);
    await page.getByRole("radio", { name: /PROVIN audits/ }).click();
    const vin = page.getByPlaceholder(/WVWZZZ/).first();
    const panel = page.locator("[data-vin-preview]");

    await vin.fill(VIN);
    await expect(panel).toHaveAttribute("data-vin-preview", "found");
    await expect(panel).toContainText("Izsoļu foto");
    await expect(panel).toContainText("24");
    await shot(page, `lapa-atrasts-${width}.png`);

    // Dīlera datiem šo avotu nav - priekšskats pazūd.
    await page.getByRole("radio", { name: /Dīlera dati/ }).click();
    await expect(panel).toHaveCount(0);
    await page.getByRole("radio", { name: /PROVIN audits/ }).click();

    body = '{"items":[],"state":"empty"}\n';
    await vin.fill("WVWZZZ3CZJE123457");
    await expect(panel).toHaveAttribute("data-vin-preview", "empty");
    await expect(panel).toContainText("Tas nenozīmē, ka auto nav bijis bojājumu.");
    await shot(page, `lapa-nekas-${width}.png`);

    status = 503;
    await vin.fill("WVWZZZ3CZJE123458");
    await expect(panel).toHaveAttribute("data-vin-preview", "loading");
    await expect(panel).toHaveCount(0);
  });
}

test("pasūtīšana negaida priekšskatu, kas iekāries", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route(API, () => undefined); // nekad neatbild
  await page.goto("/lv?prieksskats");
  await dismissCookies(page);
  await page.getByRole("radio", { name: /PROVIN audits/ }).click();
  await page.getByPlaceholder(/WVWZZZ/).first().fill(VIN);
  await expect(page.locator("[data-vin-preview]")).toContainText("Pasūtīt vari jau tagad.");
  await shot(page, `lapa-lens-390.png`);
  await page.getByRole("button", { name: /PASŪTĪT PROVIN AUDITU/ }).click();
  const dialog = page.getByRole("dialog");
  await dialog.locator("input[type=email]").fill("klients@example.test");
  await dialog.getByRole("button", { name: "Turpināt" }).click();
  await page.waitForURL(/\/pay\/cs_test_fake_/);
  expect(await fake.sessions()).toHaveLength(1);
});

async function typeVin(page: Page, url: string) {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(url);
  await dismissCookies(page);
  await page.getByRole("radio", { name: /PROVIN audits/ }).click();
  await page.getByPlaceholder(/WVWZZZ/).first().fill(VIN);
}

test("karogs izslēgts: bez slēdža nav pieprasījuma", async ({ page }) => {
  const calls: string[] = [];
  page.on("request", (r) => r.url().includes("/api/vin-prieksskats") && calls.push(r.url()));
  await typeVin(page, "/lv");
  await page.waitForTimeout(1_000);
  expect(calls).toHaveLength(0);
});

test("karogs izslēgts: slēdzis bez admin sesijas neko nerāda", async ({ page }) => {
  const denied = page.waitForResponse(API);
  await typeVin(page, "/lv?prieksskats");
  expect((await denied).status()).toBe(404);
  await expect(page.locator("[data-vin-preview]")).toHaveCount(0);
});

test.describe("ar admin sesiju", () => {
  test.use({ storageState: ADMIN_STATE });
  test("slēdzis strādā pret īsto maršrutu (tukšs arhīvs = ierakstu nav)", async ({ page }) => {
    const allowed = page.waitForResponse(API);
    await typeVin(page, "/lv?prieksskats");
    expect((await allowed).status()).toBe(200);
    await expect(page.locator("[data-vin-preview]")).toHaveAttribute("data-vin-preview", "empty");
  });
});
