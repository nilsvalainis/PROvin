// Riskantie ceļi telefonā: saglabāšana ap «Atpakaļ», divas cilnes, sūtīšana, PDF, FLASH MAX, VIN SCAN, pielikumi.
import type { Page, Request } from "@playwright/test";
import { test, expect, fake, paidAuditSession, ADMIN_STATE } from "./support/fixtures";

test.use({ storageState: ADMIN_STATE, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

const row = (page: Page, id: string) => page.locator(`[data-ios-row="${id}"]`).locator("visible=true").first();
const sheet = (page: Page, name: string) => page.getByRole("dialog", { name, exact: true });
const bar = (page: Page, name: string) => page.locator("[data-ios-bar]").getByRole("button", { name, exact: true });
const isDraftPatch = (r: Request) => r.url().includes("/api/admin/order-draft") && r.method() === "PATCH";
const csddField = (page: Page) => page.getByPlaceholder(/Ielīmē šeit visu tekstu no CSDD/).locator("visible=true").first();

async function openOrder(page: Page, id: string, over: Parameters<typeof paidAuditSession>[1] & { line?: string } = {}) {
  const s = paidAuditSession(id, { email: "telefons@example.test", ...over });
  if (over.line) s.metadata.checkout_line = over.line;
  await fake.seedPaidSession(s);
  await page.goto(`/admin/orders/${id}`);
  await expect(row(page, "vinscan")).toBeVisible();
}

async function openSource(page: Page, id: string) {
  await expect(row(page, "vinscan")).toBeVisible();
  if (!(await row(page, id).isVisible())) await row(page, "bez-datiem").click();
  await row(page, id).click();
}

async function toOverview(page: Page) {
  for (let i = 0; i < 3 && !(await row(page, "vinscan").isVisible()); i++) {
    await page.goBack();
    await page.waitForTimeout(200);
  }
  await expect(row(page, "vinscan")).toBeVisible();
}

test("«Atpakaļ» bez izmaiņām neko neraksta serverī; ar izmaiņām saglabā uzreiz", async ({ page }) => {
  await openOrder(page, "cs_test_e2e_celi_saglaba");
  await page.waitForTimeout(5000); // sākuma automātiskā saglabāšana ir beigusies
  const writes: Request[] = [];
  page.on("request", (r) => void (isDraftPatch(r) && writes.push(r)));
  await row(page, "klients").click();
  await page.goBack();
  await row(page, "laika-josla").click();
  await page.goBack();
  await page.waitForTimeout(4500);
  expect(writes.length, "atvēršana un aizvēršana nav labojums").toBe(0);

  await openSource(page, "csdd");
  await csddField(page).fill("Labojums pirms atpakaļ");
  const t0 = Date.now();
  const saved = page.waitForRequest((r) => isDraftPatch(r) && (r.postData() ?? "").includes("Labojums pirms atpakaļ"));
  await page.goBack();
  await saved;
  expect(Date.now() - t0, "nav jāgaida automātiskā saglabāšana (3,5 s)").toBeLessThan(2500);
});

test("divas cilnes: vecākā ar «Atpakaļ» nepārraksta jaunāko, abu labojumi paliek", async ({ page, context }) => {
  const id = "cs_test_e2e_celi_cilnes";
  await openOrder(page, id);
  const stale = await context.newPage();
  await stale.goto(`/admin/orders/${id}`);
  await expect(row(stale, "vinscan")).toBeVisible();
  await stale.waitForTimeout(5000);

  await openSource(page, "csdd");
  await csddField(page).fill("Jaunākais teksts no A");
  const a = page.waitForResponse((r) => isDraftPatch(r.request()) && r.ok() && (r.request().postData() ?? "").includes("Jaunākais teksts no A"));
  await page.goBack();
  await a;

  // Vecākā cilne tikai pastaigā pa apakšlapām, tad labo citu lauku.
  await row(stale, "laika-josla").click();
  await stale.goBack();
  await row(stale, "klients").click();
  await stale.getByPlaceholder("Klienta vārds").locator("visible=true").first().fill("Vārds no B");
  await stale.goBack();
  await stale.waitForTimeout(6000);

  await page.goto(`/admin/orders/${id}`);
  await openSource(page, "csdd");
  await expect(csddField(page)).toHaveValue("Jaunākais teksts no A");
  await toOverview(page);
  await row(page, "klients").click();
  await expect(page.getByPlaceholder("Klienta vārds").locator("visible=true").first()).toHaveValue("Vārds no B");
});

test("«Sūtīt»: audita forma ar pareizo adresātu; «atpakaļ» aizver tikai logu; nekas netiek nosūtīts", async ({ page }) => {
  await openOrder(page, "cs_test_e2e_celi_sutit", { email: "telefons-en@example.test", locale: "en", vin: "WAUZZZ8K9BA123456" });
  await bar(page, "Sūtīt").click();
  await sheet(page, "Sūtīt").locator('[data-ios-row="send-report"]').click();
  const dialog = page.getByRole("dialog").filter({ hasText: "Kam: telefons-en@example.test" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("tab", { name: "EN" })).toHaveAttribute("aria-selected", "true");
  // WhatsApp kanālā adresāts ir pasūtījuma tālrunis, nevis e-pasts.
  await dialog.getByText("WhatsApp", { exact: true }).first().click();
  const wa = page.getByRole("dialog").filter({ hasText: "WAUZZZ8K9BA123456" });
  await expect(wa).toContainText(/371\s?20\s?000\s?000/);
  await page.goBack();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(row(page, "vinscan")).toBeVisible();
  expect(new URL(page.url()).pathname).toBe("/admin/orders/cs_test_e2e_celi_sutit");

  await bar(page, "Sūtīt").click();
  await sheet(page, "Sūtīt").locator('[data-ios-row="notify"]').click();
  const notify = page.getByRole("dialog").filter({ hasText: "Nosūtīt klientam e-pastu" });
  await expect(notify.getByText("telefons-en@example.test")).toBeVisible();
  await page.goBack();
  await expect(notify).toBeHidden();
  await expect(row(page, "vinscan")).toBeVisible();
  // Citu testu vēstules (piem. partnera pirkums) neskaita - tikai šī pasūtījuma adresāts.
  expect((await fake.mails()).filter((m) => m.to.some((x) => x.includes("telefons-en@example.test")))).toHaveLength(0);
});

test("dīlera pasūtījums: «Sūtīt» piedāvā dīlera datus un atver to logu", async ({ page }) => {
  await openOrder(page, "cs_test_e2e_celi_dileris", { line: "dealer" });
  await bar(page, "Sūtīt").click();
  await expect(sheet(page, "Sūtīt").locator("[data-ios-row]")).toHaveCount(3);
  await sheet(page, "Sūtīt").locator('[data-ios-row="dealer"]').click();
  await expect(page.getByRole("dialog").filter({ hasText: "telefons@example.test" })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(new URL(page.url()).pathname).toBe("/admin/orders/cs_test_e2e_celi_dileris");
});

test("PDF: priekšskats atveras telefonā un «atpakaļ» to aizver", async ({ page }) => {
  await openOrder(page, "cs_test_e2e_celi_pdf");
  await bar(page, "PDF").click();
  await sheet(page, "Ģenerēt PDF").locator('[data-ios-row="pdf-preview"]').click();
  const dialog = page.getByRole("dialog").filter({ hasText: "Priekšskats" });
  await expect(dialog.frameLocator("iframe").getByText("Transportlīdzekļa audits")).toBeVisible({ timeout: 20_000 });
  await page.goBack();
  await expect(dialog).toBeHidden();
  await expect(row(page, "vinscan")).toBeVisible();
});

test("VIN SCAN no joslas un pielikums no telefona", async ({ page, context }) => {
  const scans: string[] = [];
  await context.route(/\/api\/admin\/order-vin-scan(\?|$)/, async (r) => {
    if (r.request().method() !== "POST") return r.fallback();
    scans.push(r.request().postData() ?? "");
    await r.fulfill({ status: 503, contentType: "application/json", body: "{}" });
  });
  await openOrder(page, "cs_test_e2e_celi_scan");
  await bar(page, "VIN SCAN").click();
  await expect.poll(() => scans.length).toBeGreaterThan(0);
  expect(scans[0]).toContain("cs_test_e2e_celi_scan");

  await toOverview(page);
  await row(page, "pielikumi").click();
  await page.locator('[data-ios-on] input[type="file"]').first().setInputFiles({ name: "paraugs.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n%%EOF") });
  await expect(page.getByText("paraugs.pdf").locator("visible=true").first()).toBeVisible();
  await page.goBack();
  await expect(row(page, "pielikumi")).toContainText("1");
});

test("FLASH MAX: atveras izvēle ar skaitu, «Ģenerēt» nosūta izvēlēto, «atpakaļ» aizver", async ({ page, context }) => {
  const calls: string[] = [];
  await context.route(/\/api\/admin\/(ai|bg-jobs|flash)/, async (r) => {
    if (r.request().method() !== "POST") return r.fallback();
    calls.push(r.request().url());
    await r.fulfill({ status: 503, contentType: "application/json", body: '{"error":"tests"}' });
  });
  await openOrder(page, "cs_test_e2e_celi_flash");
  await bar(page, "Vairāk").click();
  await sheet(page, "Vairāk").locator('[data-ios-row="flash"]').click();
  await expect(sheet(page, "FLASH MAX")).toBeVisible();
  await page.goBack();
  await expect(sheet(page, "FLASH MAX")).toBeHidden();
  await bar(page, "Vairāk").click();
  await sheet(page, "Vairāk").locator('[data-ios-row="flash"]').click();
  await sheet(page, "FLASH MAX").getByRole("button", { name: /^Ģenerēt \d+/ }).click();
  await expect.poll(() => calls.length, { timeout: 15_000 }).toBeGreaterThan(0);
});
