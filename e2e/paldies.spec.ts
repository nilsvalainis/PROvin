import { test, expect, fake, paidAuditSession } from "./support/fixtures";

/**
 * /paldies atkarīga no Stripe sesijas stāvokļa. Viltotais Stripe pēc id prefiksa:
 *   cs_paid_<centi>_x -> apmaksāts, cs_unpaid_x -> atvērta, nav apmaksāta,
 *   cs_down_x -> Stripe atbild 500 (neatbild), citi -> resource_missing.
 */
const PAID_TITLE = "Paldies! Maksājums saņemts";
const UNPAID_TITLE = "Maksājumu šeit neredzam.";
const INVOICE_LINK = "Lejuplādēt rēķinu (PDF)";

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

/** «Vari saņemt ātrāk» (Nils 30.12): atsevišķa piemaksas sesija tam pašam pasūtījumam. */
test.describe("Paldies lapa: «Steidzami» piemaksa pēc apmaksas", () => {
  test.beforeEach(async () => {
    await fake.reset();
  });

  test("telefons 390: poga ved uz Stripe ar 19,99 € un pasūtījuma piesaisti; «Nē, paldies» aizver", async ({ page }) => {
    const id = "cs_test_e2e_addon";
    await page.setViewportSize({ width: 390, height: 844 });
    await fake.seedPaidSession(paidAuditSession(id));
    await page.goto(`/lv/paldies?session_id=${id}`);
    const card = page.locator("[data-urgent-addon=offer]");
    await expect(card.getByRole("heading", { name: "Vari saņemt ātrāk" })).toBeVisible();
    await expect(card.getByText(/^Atskaiti saņemsi (šodien līdz 24:00|līdz rītdienas \d\d:\d\d)\.$/)).toBeVisible();
    await page.screenshot({ path: "e2e-shots/steidzami-paldies-390.png", fullPage: true });

    await card.getByRole("button", { name: "Nē, paldies" }).click();
    await expect(card).toHaveCount(0);
    await page.reload();
    await card.getByRole("button", { name: "Pasūtīt steidzami - 19,99 €" }).click();
    await page.waitForURL(/\/pay\/cs_test_fake_/);

    const sessions = await fake.sessions();
    expect(sessions).toHaveLength(1);
    const p = sessions[0]!.params;
    expect(p["line_items[0][price_data][unit_amount]"]).toBe("1999");
    expect(p["line_items[1][price_data][unit_amount]"]).toBeUndefined();
    expect(p["metadata[fulfillment]"]).toBe("urgent_addon");
    expect(p["metadata[upgrade_of]"]).toBe(id);
    expect(p["customer_email"]).toBe("klients@example.test");
    expect(p["success_url"]).toContain("/lv/paldies?steidzami=1");
  });

  test("jau steidzams vai B2B pasūtījums - piedāvājuma nav; bez sīkdatnes piemaksu nevar atvērt", async ({ page, request }) => {
    const base = paidAuditSession("cs_test_e2e_urgent");
    await fake.seedPaidSession({
      ...base,
      metadata: { ...base.metadata, urgent: "1", urgentPriceCents: "1999", urgentDeadlineIso: "2099-01-01T22:00:00.000Z" },
    });
    await fake.seedPaidSession({ ...base, id: "cs_test_e2e_b2b", metadata: { ...base.metadata, partner_id: "ptr_0123456789abcdef" } });
    for (const id of ["cs_test_e2e_urgent", "cs_test_e2e_b2b"]) {
      await page.goto(`/lv/paldies?session_id=${id}`);
      await expect(page.getByRole("heading", { name: PAID_TITLE })).toBeVisible();
      await expect(page.locator("[data-urgent-addon]")).toHaveCount(0);
    }
    expect((await request.post("/api/checkout/urgent-addon", { data: { locale: "lv", sessionId: "cs_test_e2e_b2b" } })).status()).toBe(401);
    expect(await fake.sessions()).toHaveLength(0);
  });
});
