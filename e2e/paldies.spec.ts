import { test, expect } from "./support/fixtures";

/**
 * /paldies atkarīga no Stripe sesijas stāvokļa. Viltotais Stripe pēc id prefiksa:
 *   cs_paid_<centi>_x -> apmaksāts, cs_unpaid_x -> atvērta, nav apmaksāta,
 *   cs_down_x -> Stripe atbild 500 (neatbild), citi -> resource_missing.
 */
const PAID_TITLE = "Paldies! Maksājums saņemts";
const UNPAID_TITLE = "Maksājumu šeit neredzam.";
const INVOICE_LINK = "Lejupielādēt rēķinu (PDF)";

test.describe("Paldies lapa", () => {
  test("apmaksāta sesija: paldies, soļi un rēķina saite", async ({ page }) => {
    await page.goto("/lv/paldies?session_id=cs_paid_9999_abc");
    await expect(page.getByRole("heading", { name: PAID_TITLE })).toBeVisible();
    await expect(page.getByText("Audits tavā e-pastā")).toBeVisible();
    await expect(page.getByRole("link", { name: INVOICE_LINK })).toBeVisible();
    await expect(page.getByText(UNPAID_TITLE)).toHaveCount(0);
  });

  test("neapmaksāta vai nezināma sesija: «Maksājumu šeit neredzam», bez rēķina", async ({ page }) => {
    for (const id of ["cs_unpaid_abc", "cs_nezinama_abc"]) {
      await page.goto(`/lv/paldies?session_id=${id}`);
      await expect(page.getByRole("heading", { name: UNPAID_TITLE }), id).toBeVisible();
      await expect(page.getByText(PAID_TITLE)).toHaveCount(0);
      await expect(page.getByRole("link", { name: INVOICE_LINK })).toHaveCount(0);
    }
    // Bez session_id un bez sīkdatnes arī nav ko apliecināt.
    await page.goto("/lv/paldies");
    await expect(page.getByRole("heading", { name: UNPAID_TITLE })).toBeVisible();
  });

  test("Stripe neatbild: klientam nesaka «maksājumu neredzam» (apmaksa var būt notikusi)", async ({ page }) => {
    await page.goto("/en/paldies?session_id=cs_down_abc");
    await expect(page.getByRole("heading", { name: "Thank you! Payment received" })).toBeVisible();
    await expect(page.getByText("We don't see a payment here.")).toHaveCount(0);
  });
});
