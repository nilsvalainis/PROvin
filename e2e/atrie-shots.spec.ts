import fs from "node:fs";
import path from "node:path";
import type { Page } from "@playwright/test";
import { test, expect, fake, ADMIN_STATE } from "./support/fixtures";
import { QE, quickEvalOrder, seedQuickEvals } from "./support/quick-evals";

/**
 * Ātro vērtējumu ekrāni 390 un 1280 px ar izdomātiem datiem: ekrānuzņēmumi `e2e-shots/` (CI artefakts) + mērījumi
 * (sāniska ritināšana, pieskāriena laukumi < 44 px, lapas garums). Pārbaude ar acīm - attēlus apskata cilvēks.
 */
const OUT = path.join(__dirname, "..", "e2e-shots");
const SIZES = [
  { w: 390, h: 844, mobile: true },
  { w: 1280, h: 900, mobile: false },
] as const;

for (const size of SIZES) {
  test.describe(`ekrāni ${size.w}`, () => {
    test.use({ storageState: ADMIN_STATE, viewport: { width: size.w, height: size.h }, isMobile: size.mobile, hasTouch: size.mobile });

    test.beforeEach(async () => {
      await fake.reset();
      await fake.seedPaidSession(quickEvalOrder());
      seedQuickEvals();
      await new Promise((r) => setTimeout(r, 3100));
      fs.mkdirSync(OUT, { recursive: true });
    });

    const shot = async (page: Page, name: string, full = true) => {
      await page.waitForTimeout(400);
      await page.screenshot({ path: path.join(OUT, `${name}-${size.w}.png`), fullPage: full });
      const m = await page.evaluate(() => {
        const small: string[] = [];
        for (const el of Array.from(document.querySelectorAll<HTMLElement>("button, a[href], input, textarea, [role=tab], [role=checkbox]"))) {
          const r = el.getBoundingClientRect();
          if (r.width === 0 || r.height === 0 || getComputedStyle(el).visibility === "hidden") continue;
          if (r.height < 44 - 0.5 && r.width < 44 - 0.5) small.push(`${el.tagName.toLowerCase()} ${(el.getAttribute("aria-label") || el.textContent || "").trim().slice(0, 30)} ${Math.round(r.width)}x${Math.round(r.height)}`);
        }
        return { scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth, height: document.documentElement.scrollHeight, small: small.slice(0, 15) };
      });
      fs.appendFileSync(path.join(OUT, "mērījumi.txt"), `${name}-${size.w}: ${JSON.stringify(m)}\n`);
      expect(m.scrollW, `${name}: sāniska ritināšana`).toBeLessThanOrEqual(m.innerW + 1);
    };
    const page_ = (id: string) => `/admin/atras-vertesanas/${id}`;

    test("pasūtījumu saraksts ar cilni «Ātrie», ātro saraksts", async ({ page }) => {
      await page.goto("/admin/dashboard");
      await expect(page.getByRole(size.mobile ? "button" : "tab", { name: /^Ātrie\s*6/ })).toBeVisible();
      await shot(page, "01-pasutijumi-cilne", false);
      await page.goto("/admin/atras-vertesanas");
      await expect(page.locator("[data-qe-row]").first()).toBeVisible();
      await shot(page, "02-atrie-saraksts");
      await page.goto("/admin/atras-vertesanas?tab=all");
      await shot(page, "03-atrie-visi");
    });

    test("vērtējumi: ar datiem, bez datiem, ielasās, izņemts, melnraksts", async ({ page }) => {
      for (const [name, id] of [
        ["10-ar-datiem", QE.ready],
        ["11-bez-datiem", QE.empty],
        ["12-ielasas", QE.loading],
        ["13-iznemts", QE.removed],
        ["14-melnraksts", QE.draft],
        ["15-nosutits", QE.sent],
        ["16-nopirka", QE.bought],
      ] as const) {
        await page.goto(page_(id));
        await expect(page.getByRole("heading").first()).toBeVisible();
        await shot(page, name);
      }
    });

    test("lapas no apakšas: Teikumi, Sūtīt, Pabeigts, Atgādināt, Avoti", async ({ page }) => {
      await page.goto(page_(QE.ready));
      await page.getByRole("button", { name: "Teikumi", exact: true }).locator("visible=true").first().click();
      await expect(page.getByRole("dialog", { name: "Teikumi" })).toBeVisible();
      await shot(page, "20-teikumi", false);
      await page.goto(page_(QE.ready));
      await page.getByRole("button", { name: "Sūtīt", exact: true }).locator("visible=true").first().click();
      await expect(page.locator('[data-qe-preview="email"]')).toBeVisible();
      await shot(page, "21-sutit-priekskats", false);
      await page.goto(page_(QE.plain));
      await page.getByRole("button", { name: "Vairāk", exact: true }).locator("visible=true").first().click();
      await shot(page, "22-vairak", false);
      await page.locator('[data-ios-row="pabeigt"]').locator("visible=true").first().click();
      await expect(page.getByRole("dialog", { name: "Kāpēc bez atbildes" })).toBeVisible();
      await shot(page, "23-pabeigts-iemesls", false);
      await page.goto(page_(QE.remind));
      await shot(page, "24-atgadinat-poga");
      await page.getByRole("button", { name: "Atgādināt", exact: true }).locator("visible=true").first().click();
      await expect(page.locator('[data-qe-preview="reminder"]')).toBeVisible();
      await shot(page, "25-atgadinat-lapa", false);
      await page.goto(page_(QE.ready));
      await page.locator('[data-ios-row="parejais"]').locator("visible=true").first().click();
      await shot(page, "26-avoti-un-parejais");
    });
  });
}
