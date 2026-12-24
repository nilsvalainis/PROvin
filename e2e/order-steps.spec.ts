import type { Page } from "@playwright/test";
import { test, expect, fake, dismissCookies, paidAuditSession, ADMIN_STATE } from "./support/fixtures";

test.use({ storageState: ADMIN_STATE });

const STEPS = ["open", "vin", "submit", "thanks"];

/** Šīs nedēļas četri skaitļi admina statistikā. */
async function counts(admin: Page): Promise<number[]> {
  await admin.goto("/admin/statistika");
  // šūnā ir skaits un (no otrā soļa) daļa no iepriekšējā: ņem skaitu
  return Promise.all(STEPS.map(async (s) => Number(await admin.locator(`[data-order-step=${s}] td`).first().evaluate((td) => td.firstChild?.textContent ?? ""))));
}

test("soļi no sākumlapas līdz «Paldies»: katrs apmeklējumā vienreiz", async ({ page, context }) => {
  await fake.reset();
  const admin = await context.newPage();
  const before = await counts(admin);
  // Kā aizejot no lapas. Playwright `context.route` pazaudē daļu īstās aiziešanas `sendBeacon`, tāpēc notikumu
  // izsauc, kamēr lapa vēl atvērta; pieprasījuma saturu pārbauda `lib/order-steps.test.tsx`.
  const leave = () => page.evaluate(() => void window.dispatchEvent(new Event("pagehide")));

  await page.bringToFront();
  await page.setViewportSize({ width: 390, height: 844 });
  // Divreiz tajā pašā cilnē (kā pēc «Atcelt» Stripe lapā) - joprojām viens apmeklējums.
  for (let i = 0; i < 2; i++) {
    await page.goto("/lv");
    await dismissCookies(page);
    await page.getByRole("radio", { name: /PROVIN audits/ }).click();
    await page.getByPlaceholder(/WVWZZZ/).first().fill("WVWZZZ3CZJE123456");
    await page.getByRole("button", { name: /PASŪTĪT PROVIN AUDITU/ }).click();
    await leave();
    await page.locator("[role=dialog][aria-modal=true]").getByRole("button", { name: "Turpināt" }).click();
    await page.waitForURL(/\/pay\/cs_test_fake_/);
  }
  const paid = paidAuditSession("cs_test_e2e_soli");
  await fake.seedPaidSession({ ...paid, metadata: { ...paid.metadata, inline_checkout: "true" } });
  await page.goto("/lv/paldies?session_id=cs_test_e2e_soli");
  await expect(page.getByRole("heading", { name: "Paldies! Maksājums saņemts" })).toBeVisible();
  // Virsraksts ir jau servera HTML; solis pierakstās pēc skriptu ielādes.
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem("provin-order-steps"))).toContain("thanks");
  await leave();
  await page.goto("/lv/paldies"); // sīkdatne vēl rāda «Paldies», bet šajā apmeklējumā solis jau skaitīts

  await expect.poll(() => counts(admin)).toEqual(before.map((n) => n + 1));
});
