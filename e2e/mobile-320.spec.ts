import { test, expect, dismissCookies } from "./support/fixtures";

/** Sākumlapa 320 px platumā: nav horizontālas ritināšanas nevienā no 4 valodām. */
test("sākumlapa 320 px: bez horizontālas ritināšanas LV, EN, DE un RU", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  for (const locale of ["lv", "en", "de", "ru"]) {
    await page.goto(`/${locale}`);
    await expect(page.getByRole("radio").first()).toBeVisible(); // pasūtīšanas kartīte ir ielādēta
    await dismissCookies(page);
    // Ielādē slinkos blokus: noritina līdz lapas beigām.
    await page.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += 600) {
        window.scrollTo(0, y);
        await new Promise((r) => setTimeout(r, 40));
      }
      window.scrollTo(0, 0);
    });
    const m = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      // Pirmie platie elementi, ja kaut kas sprauž ārā (palīdz atrast vainīgo).
      wide: [...document.querySelectorAll("body *")]
        .filter(
          (e) =>
            e.getBoundingClientRect().right >
            document.documentElement.clientWidth + 1,
        )
        .slice(0, 5)
        .map(
          (e) =>
            `${e.tagName.toLowerCase()}${e.id ? "#" + e.id : ""} ${(e.textContent ?? "").trim().slice(0, 30)}`,
        ),
    }));
    expect(
      m.scrollWidth,
      `${locale}: platie elementi: ${m.wide.join(" | ")}`,
    ).toBeLessThanOrEqual(m.clientWidth);
  }
});
