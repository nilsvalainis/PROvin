import { test, expect, fake, dismissCookies } from "./support/fixtures";

const VIN = "WVWZZZ3CZJE123456";
const EMAIL = "klients@example.test";

test.beforeEach(async () => {
  await fake.reset();
});

/** Stripe pieprasījuma plakanie parametri -> vērtība pēc atslēgas. */
async function onlySession() {
  const sessions = await fake.sessions();
  expect(sessions, "tieši viena Stripe sesija").toHaveLength(1);
  return sessions[0].params;
}

test.describe("Sākumlapa: pasūtījums līdz Stripe pāradresācijai", () => {
  test("telefons 390: audits - pareiza summa, VIN, valoda un pāradresācija uz Stripe", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/lv");
    await dismissCookies(page);
    await page.getByRole("radio", { name: /PROVIN audits/ }).click();
    await page.getByPlaceholder(/WVWZZZ/).first().fill(VIN.toLowerCase()); // mazie burti jānormalizē
    await page.getByRole("button", { name: /PASŪTĪT PROVIN AUDITU/ }).click();

    const dialog = page.getByRole("dialog");
    await dialog.locator("input[type=email]").fill(EMAIL);
    await dialog.getByRole("button", { name: "Turpināt" }).click();

    await page.waitForURL(/\/pay\/cs_test_fake_/);
    const p = await onlySession();
    expect(p["line_items[0][price_data][unit_amount]"]).toBe("9999");
    expect(p["line_items[1][price_data][unit_amount]"], "bez piemaksas nav otras rindas").toBeUndefined();
    expect(p["metadata[vin]"]).toBe(VIN);
    expect(p["customer_email"]).toBe(EMAIL);
    expect(p["locale"]).toBe("lv");
    expect(p["success_url"]).toContain("/lv/paldies?session_id=");
  });

  test("dators 1280, EN: audits ar «Urgent» piemaksu - 99,99 + 19,99 un EN Stripe valoda", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/en");
    await dismissCookies(page);
    await page.getByRole("radio", { name: /PROVIN audit/ }).click();
    await page.getByPlaceholder(/WVWZZZ/).first().fill(VIN);
    await page.getByRole("radio", { name: /^Urgent/ }).click();
    await expect(page.getByRole("button", { name: /ORDER PROVIN AUDIT/i })).toBeVisible();
    await page.getByRole("button", { name: /ORDER PROVIN AUDIT/i }).click();

    const dialog = page.getByRole("dialog");
    await dialog.locator("input[type=email]").fill(EMAIL);
    await dialog.getByRole("button").filter({ hasText: /continue|proceed/i }).click();

    await page.waitForURL(/\/pay\/cs_test_fake_/);
    const p = await onlySession();
    expect(p["line_items[0][price_data][unit_amount]"]).toBe("9999");
    expect(p["line_items[1][price_data][unit_amount]"], "piemaksa 19,99 €").toBe("1999");
    expect(p["line_items[1][price_data][product_data][name]"]).toMatch(/urgent/i);
    expect(p["metadata[urgent]"]).toBe("1");
    expect(p["metadata[vin]"]).toBe(VIN);
    expect(p["locale"]).toBe("en");
    expect(p["success_url"]).toContain("/en/paldies");
  });

  test("dators 1280: dīlera dati prasa piekrišanu, tad 24,99 € + «Steidzami» 4,99 €", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/lv");
    await dismissCookies(page);
    await page.getByRole("radio", { name: /Dīlera dati/ }).click();
    await page.getByPlaceholder(/WVWZZZ/).first().fill(VIN);
    await page.getByRole("radio", { name: /^Steidzami/ }).click();
    const order = page.getByRole("button", { name: /PASŪTĪT DĪLERA DATUS/ });

    await order.click(); // bez piekrišanas
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(await fake.sessions(), "bez piekrišanas Stripe sesiju neveido").toHaveLength(0);

    await page.locator("[data-hero-order-card] input[type=checkbox]").check();
    await order.click();
    const dialog = page.getByRole("dialog");
    await dialog.locator("input[type=email]").fill(EMAIL);
    await dialog.getByRole("button", { name: "Turpināt" }).click();

    await page.waitForURL(/\/pay\/cs_test_fake_/);
    const p = await onlySession();
    expect(p["line_items[0][price_data][unit_amount]"]).toBe("2499");
    expect(p["line_items[1][price_data][unit_amount]"]).toBe("499");
    expect(p["metadata[dealer_consent]"]).toBeTruthy();
    expect(p["metadata[urgent]"]).toBe("1");
  });

  test("VIN kļūdas: tukšs, par īsu un nederīgs VIN nenoved līdz Stripe", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/lv");
    await dismissCookies(page);
    await page.getByRole("radio", { name: /PROVIN audits/ }).click();
    const vin = page.getByPlaceholder(/WVWZZZ/).first();
    const order = page.getByRole("button", { name: /PASŪTĪT PROVIN AUDITU/ });
    const error = page.getByText(/Ievadi derīgu VIN kodu vai valsts numurzīmi/);

    for (const bad of ["", "12", "WVWZZZ3CZJE12345!"]) {
      // tukšs / pārāk īss / aizliegta zīme
      await vin.fill(bad);
      await order.click();
      await expect(error).toBeVisible();
      await expect(page.getByRole("dialog"), `VIN «${bad}» nedrīkst atvērt e-pasta soli`).toHaveCount(0);
    }
    expect(await fake.sessions()).toHaveLength(0);
    expect(new URL(page.url()).pathname).toBe("/lv");
  });
});
