import { test, expect, dismissCookies } from "./support/fixtures";

/** Publisko lapu pieejamības labojumi (izskats nemainās): ko redz ekrāna lasītājs un tastatūra. */

test.describe("Publiskās lapas: pieejamie nosaukumi", () => {
  test("sākumlapa dators: valodas poga nosauc redzamo valodu, VIN lauka nosaukumā nav pogas teksta", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/lv");
    await dismissCookies(page);
    // WCAG 2.5.3: redzamais teksts «LV» ir iekšā nosaukumā.
    await expect(page.getByRole("button", { name: /LV/ }).filter({ hasText: "LV" }).first()).toHaveAttribute("aria-haspopup", "true");

    const field = page.getByRole("textbox", { name: "VIN kods vai numurzīme", exact: true });
    await expect(field, "viens lauks ar tīru nosaukumu, bez «Pārbaudīt…» un «LV»").toHaveCount(2); // pasūtīšanas bloks + bezmaksas pārbaude
  });

  test("BUJ: katram atbildes apgabalam ir savs nosaukums (jautājums)", async ({ page }) => {
    await page.goto("/lv/biezi-jautajumi");
    const regions = page.locator('[role="region"][id^="faq-a-"]');
    const count = await regions.count();
    expect(count).toBeGreaterThan(3);
    const names = await regions.evaluateAll((els) =>
      els.map((e) => {
        const id = e.getAttribute("aria-labelledby");
        return (id && document.getElementById(id)?.textContent?.trim()) || "";
      }),
    );
    expect(names.every((n) => n.length > 5)).toBe(true);
    expect(new Set(names).size, "nosaukumi nav vienādi").toBe(names.length);
  });

  test("atsauksmes citās valodās ir atzīmētas kā latviešu teksts, latviešu lapā ne", async ({ page }) => {
    await page.goto("/en");
    const quotes = page.locator('#atsauksmes p[lang="lv"]');
    expect(await quotes.count()).toBeGreaterThan(3);
    await page.goto("/lv");
    await expect(page.locator('#atsauksmes p[lang]')).toHaveCount(0);
  });

  test("pakalpojumi: paraugu saites nosaukumā ir redzamais «PDF», paneļi nav ar neatļautu lomu", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/lv/pakalpojumi");
    const sample = page.locator("a.svc-pdf").first();
    await expect(sample).toHaveAttribute("aria-label", /PDF/);
    const bad = await page.locator('article[role="tabpanel"]').count();
    expect(bad).toBe(0);
  });
});
