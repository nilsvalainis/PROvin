import fs from "node:fs";
import path from "node:path";
import { test, expect, dismissCookies, fake } from "./support/fixtures";
import { seedQuickEvals } from "./support/quick-evals";

const OUT = path.join(__dirname, "..", "e2e-shots");
const INDEX = path.join(__dirname, "..", ".data", "listing-peeks", "index.json");
const VIN = "WVWZZZ3CZJE123456";
const LISTING = "https://www.ss.lv/msg/lv/transport/cars/volkswagen/passat/paraugs.html";

test.afterEach(() => fs.rmSync(INDEX, { force: true }));

for (const size of [
  { w: 390, h: 844, mobile: true, plan: "dealer" as const },
  { w: 1440, h: 900, mobile: false, plan: "audits" as const },
]) {
  test.describe(`bezmaksas vērtējums rindas laikā ${size.w}`, () => {
    test.use({ viewport: { width: size.w, height: size.h }, isMobile: size.mobile, hasTouch: size.mobile });

    test("no VIN rīka uz atvērtu formu, brīdinājums, nosūtīšana un pasūtījums ar to pašu auto", async ({ page }) => {
      await fake.reset();
      seedQuickEvals(); // 6 neatbildēti
      await new Promise((r) => setTimeout(r, 3100));
      fs.mkdirSync(OUT, { recursive: true });
      await page.goto(`/lv?vin=${VIN}&listing=${encodeURIComponent(LISTING)}#bezmaksas-novertejums`);
      await dismissCookies(page);

      const form = page.locator('[data-free-eval="form"]');
      await expect(form.getByText(/Šobrīd ir rinda/)).toBeVisible();
      await expect(form.getByLabel("VIN kods")).toHaveValue(VIN);
      await expect(form.getByRole("link", { name: /PROVIN audits · 99,99/ })).toBeVisible();
      await expect(form.getByRole("link", { name: /Dīlera dati · 24,99/ })).toBeVisible();
      await form.screenshot({ path: path.join(OUT, `40-rinda-forma-${size.w}.png`) });

      await form.getByLabel("Tavs e-pasts").fill("jauns-klients@example.test");
      await form.getByLabel("Tālrunis").fill("+371 20000077");
      await form.getByLabel("Kur uzzināji par mums?").selectOption("google");
      await form.getByRole("button", { name: "Saņemt novērtējumu" }).click();

      const thanks = page.locator('[data-free-eval="success"]');
      await expect(thanks.getByRole("heading", { name: "Paldies! Saite ir saņemta." })).toBeVisible();
      await expect(thanks.getByText(/var pienākt pēc vairākām dienām/)).toBeVisible();
      await page.waitForTimeout(900);
      await page.screenshot({ path: path.join(OUT, `41-rinda-paldies-${size.w}.png`) });
      await expect(thanks.getByRole("heading", { name: "Paldies! Saite ir saņemta." })).toBeInViewport();

      await thanks.getByRole("link", { name: size.plan === "dealer" ? /Dīlera dati/ : /PROVIN audits/ }).click();
      await expect(page.getByRole("radio", { name: size.plan === "dealer" ? /Dīlera dati/ : /PROVIN audits/ })).toBeChecked();
      await expect(page.getByPlaceholder(/WVWZZZ/).first()).toHaveValue(VIN);
      await page.waitForTimeout(900);
      await page.screenshot({ path: path.join(OUT, `42-rinda-pasutijums-${size.w}.png`) });
    });
  });
}
