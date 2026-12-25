// Fails ir pēdējais pēc alfabēta: šie testi iesilda pasūtījumu saraksta kešu, ko pārbauda admin.spec.ts.
import type { Page } from "@playwright/test";
import { test, expect, fake, paidAuditSession, ADMIN_STATE } from "./support/fixtures";
import { mockVinScan, SCAN_VIN } from "../scripts/admin-ios/vin-scan-mock.mjs";

test.use({ storageState: ADMIN_STATE, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

const row = (page: Page, id: string) => page.locator(`[data-ios-row="${id}"]`).locator("visible=true").first();
const saved = (page: Page, text: string) =>
  page.waitForResponse((r) => r.url().includes("/api/admin/order-draft") && r.request().method() === "PATCH" && r.ok() && (r.request().postData() ?? "").includes(text));

async function openOrder(page: Page, id: string) {
  await fake.seedPaidSession(paidAuditSession(id, { email: "telefons@example.test" }));
  await page.goto(`/admin/orders/${id}`);
  await expect(row(page, "vinscan")).toBeVisible();
}

/** CSDD apakšlapa; tukšs avots pārskatā ir rindā «Bez datiem». */
async function openCsdd(page: Page) {
  await expect(row(page, "vinscan")).toBeVisible();
  if (!(await row(page, "csdd").isVisible())) await row(page, "bez-datiem").click();
  await row(page, "csdd").click();
}

async function toOverview(page: Page) {
  if (!(await row(page, "vinscan").isVisible())) await page.goBack();
  await expect(row(page, "vinscan")).toBeVisible();
}


test.describe("Admin telefonā", () => {
  test("avota teksts nepazūd: «Atpakaļ» uzreiz pēc rakstīšanas, telefona atpakaļ un pārlāde", async ({ page }) => {
    await openOrder(page, "cs_test_e2e_tel_teksts");
    await openCsdd(page);
    const field = page.getByPlaceholder(/Ielīmē šeit visu tekstu no CSDD/).locator("visible=true").first();
    await field.fill("Rinda viens telefonā");
    // Uzreiz atpakaļ ar pogu - negaidot automātisko saglabāšanu.
    const first = saved(page, "Rinda viens telefonā");
    await page.getByRole("button", { name: /^Atpakaļ/ }).locator("visible=true").click();
    await expect(field).toBeHidden();
    await first;

    // Tas pats ar telefona «atpakaļ».
    await toOverview(page);
    await openCsdd(page);
    await expect(field).toHaveValue("Rinda viens telefonā");
    await field.fill("Rinda divi telefonā");
    const second = saved(page, "Rinda divi telefonā");
    await page.goBack();
    await expect(field).toBeHidden();
    expect(new URL(page.url()).pathname).toBe("/admin/orders/cs_test_e2e_tel_teksts");
    await second;

    await page.reload();
    await openCsdd(page);
    await expect(field).toHaveValue("Rinda divi telefonā");
  });

  test("komentāra redaktors: teksts saglabājas pēc «Atpakaļ» un tūlītējas pārlādes", async ({ page }) => {
    await openOrder(page, "cs_test_e2e_tel_kom");
    await row(page, "komentari").click();
    await page.locator('[data-ios-row^="k:"]').locator("visible=true").first().click();
    const box = page.locator('[data-ios-on] [role="textbox"]').locator("visible=true").first();
    await box.click();
    await page.keyboard.type("Komentārs no telefona");
    // Lapu pārlādē uzreiz: nesaglabātais jānosūta, lapai aizveroties.
    await page.goBack();
    await page.reload();
    await row(page, "komentari").click();
    await page.locator('[data-ios-row^="k:"]').locator("visible=true").first().click();
    await expect(page.locator('[data-ios-on] [role="textbox"]').locator("visible=true").first()).toContainText("Komentārs no telefona");
  });

  test("«Atpakaļ» atgriež ritināšanas vietu un aizver tikai augšējo lapu", async ({ page }) => {
    await openOrder(page, "cs_test_e2e_tel_rit");
    await row(page, "klients").scrollIntoViewIfNeeded();
    const y = await page.evaluate(() => window.scrollY);
    expect(y).toBeGreaterThan(200);
    await row(page, "klients").click();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
    await page.goBack();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(y);

    // Lapa no apakšas virs apakšlapas: viens «atpakaļ» = viens slānis.
    await page.getByRole("button", { name: "Vairāk" }).locator("visible=true").first().click();
    await expect(page.getByRole("dialog", { name: "Vairāk" })).toBeVisible();
    await page.goBack();
    await expect(page.getByRole("dialog", { name: "Vairāk" })).toBeHidden();
    await expect(row(page, "klients")).toBeVisible();
    expect(new URL(page.url()).pathname).toBe("/admin/orders/cs_test_e2e_tel_rit");
  });

  test("Ātrā pārbaude: rezultāts atveras pats, avots lapā no apakšas, «atpakaļ» ved uz aizpildītu formu", async ({ page, context }) => {
    await mockVinScan(context);
    await page.goto("/admin/vin-scan");
    await page.getByLabel("VIN vai numurs").fill(SCAN_VIN);
    await page.getByRole("button", { name: "Pārbaudīt", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Volkswagen Passat" })).toBeVisible();
    await expect(page.getByText("81 300 km").first()).toBeVisible();
    await row(page, "avots-carinfo").click();
    await expect(page.getByRole("dialog", { name: /car\.info/ })).toBeVisible();
    await page.goBack();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Volkswagen Passat" })).toBeVisible();
    await page.goBack();
    await expect(page.getByLabel("VIN vai numurs")).toHaveValue(SCAN_VIN);
    expect(new URL(page.url()).pathname).toBe("/admin/vin-scan");
  });

  test("900 px: saturs telefona izkārtojumā, bet sānjoslā ir visas sadaļas", async ({ page }) => {
    await page.setViewportSize({ width: 900, height: 1000 });
    await openOrder(page, "cs_test_e2e_tel_platums");
    await page.getByRole("complementary", { name: "Galvenā izvēlne" }).getByRole("link", { name: "Ātrā pārbaude" }).click();
    await page.waitForURL(/\/admin\/vin-scan/);
    await expect(page.getByLabel("VIN vai numurs")).toBeVisible();
  });
});
