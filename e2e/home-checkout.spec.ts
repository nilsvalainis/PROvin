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
    await page.getByRole("checkbox", { name: /^Urgent/ }).check();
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

  test("dators 1280: dīlera dati prasa piekrišanu, tad 24,99 € + «Steidzami» 3,49 € (22:00-09:00 piemaksas nav)", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/lv");
    await dismissCookies(page);
    await page.getByRole("radio", { name: /Dīlera dati/ }).click();
    await page.getByPlaceholder(/WVWZZZ/).first().fill(VIN);
    const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Riga", hour: "2-digit", hourCycle: "h23" }).format(new Date()));
    const open = hour >= 9 && hour < 22;
    await expect(page.getByText("Saņemsi 36 stundu laikā")).toBeVisible();
    const urgent = page.getByRole("checkbox", { name: /^Steidzami/ });
    if (open) await urgent.check();
    else await expect(urgent).toHaveCount(0);
    const order = page.getByRole("button", { name: /PASŪTĪT DĪLERA DATUS/ });

    await order.click(); // bez piekrišanas
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(await fake.sessions(), "bez piekrišanas Stripe sesiju neveido").toHaveLength(0);

    await page.locator("[data-dealer-consent] input").check();
    await order.click();
    const dialog = page.getByRole("dialog");
    await dialog.locator("input[type=email]").fill(EMAIL);
    await dialog.getByRole("button", { name: "Turpināt" }).click();

    await page.waitForURL(/\/pay\/cs_test_fake_/);
    const p = await onlySession();
    expect(p["line_items[0][price_data][unit_amount]"]).toBe("2499");
    expect(p["line_items[1][price_data][unit_amount]"]).toBe(open ? "349" : undefined);
    expect(p["metadata[dealer_consent]"]).toBeTruthy();
    expect(p["metadata[urgent]"]).toBe(open ? "1" : undefined);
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

/** Kartītes «Steidzami» rinda: «i» skaidrojums, kopsumma, 390 px bez horizontālas ritināšanas. Attēli - `e2e-shots/`. */
test.describe("«Steidzami» rinda kartītē", () => {
  for (const [name, width, height] of [["390", 390, 844], ["1280", 1280, 900]] as const) {
    test(`${name}: «i» atver skaidrojumu, poga rāda kopsummu`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto("/lv");
      await dismissCookies(page);
      await page.getByRole("radio", { name: /PROVIN audits/ }).click();
      const row = page.locator("[data-urgent-row]");
      const info = row.getByRole("button", { name: "Vairāk par steidzamu pasūtījumu" });
      const note = row.getByText("Ja nepaspēsim, piemaksu atgriezīsim kontā automātiski.");
      await expect(note).toBeHidden();
      await info.click();
      await expect(info).toHaveAttribute("aria-expanded", "true");
      await expect(note).toBeVisible();
      const box = (await info.boundingBox())!;
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
      await row.getByRole("checkbox", { name: "Steidzami" }).check();
      await expect(page.getByRole("button", { name: /PASŪTĪT PROVIN AUDITU 119,98 €/ })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
      await page.locator("[data-hero-order-card]").first().screenshot({ path: `e2e-shots/steidzami-kartite-audits-${name}.png` });
      await page.getByRole("radio", { name: /Dīlera dati/ }).click();
      await expect(page.getByText("Saņemsi 36 stundu laikā")).toBeVisible();
      await page.locator("[data-hero-order-card]").first().screenshot({ path: `e2e-shots/steidzami-kartite-dileris-${name}.png` });
    });
  }
});

/** CSDD atbildi pārlūkā aizstāj (serverim ārējie izsaukumi e2e vidē ir bloķēti). */
test.describe("VIN pirms apmaksas: CSDD apstiprinājums, nekad neaiztur (Nils 23.12)", () => {
  const CSDD = "**/api/checkout/mini-csdd";
  const found = { variant: "normal", csdd: { status: "found", vehicle: "BMW 530D" } };

  test("telefons 390: CSDD marka un modelis zem VIN un apmaksas logā; mainot VIN, vecais auto pazūd", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    let calls = 0;
    await page.route(CSDD, async (r) => {
      calls += 1;
      const { vin } = r.request().postDataJSON() as { vin: string };
      await r.fulfill({ json: vin === VIN ? found : { variant: "warning", csdd: { status: "not_found", vehicle: "" } } });
    });
    await page.goto("/lv");
    await dismissCookies(page);
    await page.getByRole("radio", { name: /PROVIN audits/ }).click();
    const input = page.getByPlaceholder(/WVWZZZ/).first();
    await input.fill(VIN);
    await expect(page.locator('[data-vin-notice="confirm"]')).toHaveText("CSDD reģistrā: BMW 530D");
    await page.getByRole("button", { name: /PASŪTĪT PROVIN AUDITU/ }).click();
    await expect(page.locator("[role=dialog][aria-modal=true]")).toContainText("CSDD reģistrā: BMW 530D");
    expect(calls, "viens VIN - viens pieprasījums").toBe(1);
    await page.keyboard.press("Escape");

    await input.fill("WVWZZZ3CZJE999999"); // ievests auto: CSDD nav - nekāda brīdinājuma
    await expect(page.locator("[data-vin-notice]")).toHaveCount(0);
    await expect.poll(() => calls).toBe(2);
    await expect(page.locator("[data-vin-notice]")).toHaveCount(0);
  });

  test("dators 1280, EN: CSDD karājas vai kļūdās - pasūtīšana turpinās uzreiz, bez teksta", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.route(CSDD, () => undefined); // nekad neatbild
    await page.goto("/en");
    await dismissCookies(page);
    await page.getByRole("radio", { name: /PROVIN audit/ }).click();
    await page.getByPlaceholder(/WVWZZZ/).first().fill(VIN);
    await page.getByRole("button", { name: /ORDER PROVIN AUDIT/i }).click();
    const dialog = page.locator("[role=dialog][aria-modal=true]"); // ne sīkdatņu josla
    await expect(dialog).toBeVisible({ timeout: 2_000 });
    await expect(dialog).not.toContainText("CSDD");
    await dialog.getByRole("button").filter({ hasText: /continue|proceed/i }).click();
    await page.waitForURL(/\/pay\/cs_test_fake_/);
    expect((await onlySession())["metadata[vin]"]).toBe(VIN);
  });

  test("acīmredzama VIN kļūda: viens neitrāls teikums, CSDD nejautā", async ({ page }) => {
    let calls = 0;
    await page.route(CSDD, (r) => ((calls += 1), r.fulfill({ json: found })));
    await page.goto("/lv");
    await dismissCookies(page);
    await page.getByRole("radio", { name: /PROVIN audits/ }).click();
    const input = page.getByPlaceholder(/WVWZZZ/).first();
    await input.fill("WVWZZZ3CZJE12345O");
    await expect(page.locator('[data-vin-notice="warn"]')).toHaveText("VIN kodā nav burtu I, O un Q.");
    await input.fill("WVWZZZ3CZJE12345");
    await expect(page.locator("[data-vin-notice]"), "kamēr raksta, par garumu neko nesaka").toHaveCount(0);
    await input.blur();
    await expect(page.locator('[data-vin-notice="warn"]')).toContainText("17 zīmēm");
    expect(calls).toBe(0);
  });
});
