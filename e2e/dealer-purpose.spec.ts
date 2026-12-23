import { test, expect, fake, dismissCookies, paidAuditSession, ADMIN_STATE } from "./support/fixtures";

const VIN = "WVWZZZ3CZJE123456";

const LOCALES = {
  lv: { dealer: /Dīlera dati/, question: "Kāpēc pārbaudi šo auto?", before: "Pirms pirkuma", own: "Mans auto", order: /PASŪTĪT DĪLERA/ },
  en: { dealer: /Dealer data/i, question: "Why are you checking this car?", before: "Before buying", own: "My own car", order: /ORDER.*DEALER/i },
  ru: { dealer: /Данные дилера/i, question: "Зачем вы проверяете это авто?", before: "Перед покупкой", own: "Моё авто", order: /ЗАКАЗАТЬ/i },
  de: { dealer: /Händlerdaten/i, question: "Warum prüfen Sie dieses Auto?", before: "Vor dem Kauf", own: "Mein Auto", order: /BESTELLEN/i },
} as const;

test.beforeEach(async () => {
  await fake.reset();
});

/** Jautājums mūsu lapā -> Stripe metadati (Nils 23.12). */
for (const [locale, t] of Object.entries(LOCALES)) {
  for (const width of [320, 390, 1280]) {
    test(`dīlera jautājums ${locale} ${width}: viens pieskāriens, vērtība Stripe metadatos`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.goto(`/${locale}`);
      await dismissCookies(page);
      const question = page.getByRole("group", { name: t.question });
      await expect(question, "AUDITS paketē jautājuma nav").toHaveCount(0);
      await page.getByRole("radio", { name: t.dealer }).click();
      await page.getByPlaceholder(/WVWZZZ/).first().fill(VIN);

      const before = question.getByRole("button", { name: t.before });
      const own = question.getByRole("button", { name: t.own });
      await own.click();
      await expect(own).toHaveAttribute("aria-pressed", "true");
      await expect(before).toHaveAttribute("aria-pressed", "false");
      const box = await question.evaluate((el) => {
        const [a, b] = [...el.querySelectorAll("button")].map((x) => x.getBoundingClientRect());
        return { sameRow: a.top === b.top, height: Math.min(a.height, b.height), right: b.right };
      });
      expect(box.sameRow, "abas izvēles vienā rindā").toBe(true);
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.right).toBeLessThanOrEqual(width);
      if (process.env.E2E_SHOTS) {
        await page.locator("[data-hero-order-card]").screenshot({ path: `${process.env.E2E_SHOTS}/jautajums-${locale}-${width}.png` });
      }

      await page.locator("[data-hero-order-card] input[type=checkbox]").check();
      await page.locator("[data-hero-order-card]").getByRole("button", { name: t.order }).click();
      const dialog = page.locator("[role=dialog][aria-modal=true]");
      await dialog.locator("input[type=email]").fill("klients@example.test");
      await dialog.getByRole("button").last().click();
      await page.waitForURL(/\/pay\/cs_test_fake_/);
      const [session] = await fake.sessions();
      expect(session.params["metadata[report_purpose]"]).toBe("own_car");
      expect(session.params["metadata[vin]"]).toBe(VIN);
      expect(session.params["locale"]).toBe(locale);
      expect(Object.keys(session.params).filter((k) => /^custom_fields\[\d+\]\[key\]$/.test(k))).toHaveLength(3);
    });
  }
}

test("bez izvēles (arī noņemtas) pasūtījums iet cauri kā «not_given»", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/lv?plan=dealer");
  await dismissCookies(page);
  await page.getByPlaceholder(/WVWZZZ/).first().fill(VIN);
  const before = page.getByRole("button", { name: "Pirms pirkuma" });
  await before.click();
  await before.click(); // otrs pieskāriens noņem
  await expect(before).toHaveAttribute("aria-pressed", "false");
  await page.locator("[data-hero-order-card] input[type=checkbox]").check();
  await page.getByRole("button", { name: /PASŪTĪT DĪLERA/ }).click();
  await page.locator("[role=dialog][aria-modal=true]").getByRole("button", { name: "Turpināt" }).click();
  await page.waitForURL(/\/pay\/cs_test_fake_/);
  expect((await fake.sessions())[0].params["metadata[report_purpose]"]).toBe("not_given");
});

test.describe("admins", () => {
  test.use({ storageState: ADMIN_STATE });

  test("atbilde pie pasūtījuma datiem; vecam pasūtījumam rindas nav", async ({ page }) => {
    const dealer = (id: string, extra: Record<string, string>) => {
      const s = paidAuditSession(id);
      return { ...s, amount_total: 2499, metadata: { ...s.metadata, checkout_line: "dealer", product_tier: "dealer", ...extra } };
    };
    await fake.seedPaidSession(dealer("cs_test_e2e_merkis", { report_purpose: "own_car" }));
    await fake.seedPaidSession(dealer("cs_test_e2e_merkis_nav", { report_purpose: "not_given" }));
    await fake.seedPaidSession(dealer("cs_test_e2e_vecs", {}));
    for (const [id, text] of [
      ["cs_test_e2e_merkis", "Kāpēc pārbauda: Mans auto"],
      ["cs_test_e2e_merkis_nav", "Kāpēc pārbauda: nav norādīts"],
    ]) {
      await page.goto(`/admin/orders/${id}`);
      await expect(page.locator("[data-report-purpose]")).toHaveText(text);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/admin/orders/cs_test_e2e_merkis");
    await expect(page.locator("[data-amx-product]"), "telefonā redzams uzreiz galvenē").toHaveText("Dīlera dati · 24,99 € · Mans auto");
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/admin/orders/cs_test_e2e_vecs");
    await expect(page.getByPlaceholder("Klienta vārds")).toHaveValue("Janis Berzins");
    await expect(page.locator("[data-report-purpose]")).toHaveCount(0);
  });
});
