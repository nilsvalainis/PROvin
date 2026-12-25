// 24.12 (Nils): telefona labojumi - kontrasts galvenajai pogai, dīlera pogu kārtība, bez paskaidrojumu tekstiem, tukšas tabulas.
import type { Locator, Page } from "@playwright/test";
import { test, expect, fake, paidAuditSession, ADMIN_STATE } from "./support/fixtures";

test.use({ storageState: ADMIN_STATE, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

const row = (page: Page, id: string) => page.locator(`[data-ios-row="${id}"]`).locator("visible=true").first();

async function openDealerSource(page: Page, id: string, source: string) {
  const s = paidAuditSession(id, { email: "labojumi@example.test", vin: "JTMDJREV10D000007" });
  s.metadata.checkout_line = "dealer";
  await fake.seedPaidSession(s);
  await page.goto(`/admin/orders/${id}`);
  await expect(row(page, "vinscan")).toBeVisible();
  if (!(await row(page, source).isVisible())) await row(page, "bez-datiem").click();
  await row(page, source).click();
}

/** Teksta un fona krāsa nav vienāda (melns uz melna / balts uz balta). */
async function readable(btn: Locator): Promise<boolean> {
  return btn.evaluate((el) => {
    const s = getComputedStyle(el);
    return s.color !== s.backgroundColor;
  });
}

for (const scheme of ["light", "dark"] as const) {
  test(`«Sūtīt klientam» lasāma (${scheme}); viena galvenā poga, pārējais zem «···»; bez statistikas tekstiem`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await openDealerSource(page, `cs_test_e2e_lab_dil_${scheme}`, "auto-records");
    const sub = page.locator("[data-ios-on]").filter({ has: page.locator("[data-dealer-main]") });
    const send = sub.locator("[data-dealer-main]").getByRole("button", { name: "Sūtīt klientam" });
    await expect(send).toBeVisible();
    expect(await readable(send)).toBe(true);
    const box = await send.boundingBox();
    expect(box!.width).toBeGreaterThan(300);
    expect(box!.height).toBeGreaterThanOrEqual(44);

    // Paskaidrojumu un statistikas teksti nav; «Nav nosūtīts» nav; PDF apstiprinājumu nav.
    await expect(sub.getByText(/^Pieredze:/)).toHaveCount(0);
    await expect(sub.getByText(/^Dīlera dati:/)).toHaveCount(0);
    await expect(sub.getByText("Nav nosūtīts", { exact: true })).toHaveCount(0);
    await expect(sub.getByText("PDF apstiprinājumi")).toHaveCount(0);

    // Klienta saite un ārējās saites zem «···» - neviena darbība nepazūd.
    await expect(sub.getByRole("button", { name: "Klienta saite" })).toHaveCount(0);
    await sub.getByRole("button", { name: "Vairāk darbību" }).click();
    await expect(sub.getByRole("button", { name: "Klienta saite" })).toBeVisible();
    await expect(sub.getByRole("link", { name: "CheckThisReg" })).toBeVisible();
    await expect(sub.getByRole("link", { name: "auto-records.com" })).toBeVisible();
  });
}

test("izsoļu arhīvs bez ierakstiem: viena rinda, bez «Sūtīt klientam»; tukšās tabulas tikai ar «+ Rinda»", async ({ page }) => {
  await openDealerSource(page, "cs_test_e2e_lab_izsoles", "cc-vin");
  const sub = page.locator("[data-ios-on]").filter({ has: page.locator("[data-auction-archive-report]") });
  await expect(sub.locator('[data-auction-archive-report="empty"]')).toHaveText(/izsoļu ierakstu nav/);
  await expect(sub.locator("[data-auction-archive-report]").getByRole("button")).toHaveCount(0);

  // Tukša «Fiksētie bojājumi» tabula nav redzama; «+ Rinda» to atver ar kursoru jaunajā rindā.
  const damage = sub.getByLabel("Starptautiskā vēsture - bojājuma vieta 1");
  await expect(damage).toBeHidden();
  const head = sub.locator("div").filter({ hasText: /^Fiksētie bojājumi\s*\+ Rinda$/ }).last();
  await head.getByRole("button", { name: "+ Rinda" }).click();
  await expect(damage).toBeVisible();
  await expect(sub.getByLabel(/^Starptautiskā vēsture - bojājuma datums \d$/).last()).toBeFocused();
});
