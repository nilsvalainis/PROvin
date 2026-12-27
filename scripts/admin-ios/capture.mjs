/**
 * Admina telefona skatu uzņēmumi un mērījumi pret e2e serveri (izdomāti dati).
 *   node scripts/admin-ios/capture.mjs <bāze> <viltotā Stripe bāze> <mape> [pirms|pec] [platumi] [light,dark]
 */
import fs from "node:fs";
import { createRequire } from "node:module";
import { seed, RICH_ID, EMPTY_ID } from "./seed.mjs";
import { mockVinScan, SCAN_VIN } from "./vin-scan-mock.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");

const [base, fake, out, phase = "pec", widths = "390", schemes = "light"] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.E2E_CHROMIUM_PATH || undefined });
const svg = (n) => `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="hsl(${(n * 37) % 360} 15% 60%)"/><text x="200" y="160" font-size="40" text-anchor="middle" fill="#fff">${n}</text></svg>`;

const stateCtx = await browser.newContext({ extraHTTPHeaders: { origin: base } });
const login = await stateCtx.request.post(`${base}/api/admin/login`, { data: { username: "e2e-admin", password: "e2e-fake-password-1" } });
if (!login.ok()) throw new Error("login " + login.status());
await seed(stateCtx, base, fake);
const state = await stateCtx.storageState();
const result = {};

for (const w of widths.split(",").map(Number))
  for (const scheme of schemes.split(",")) {
    const phone = w < 1024;
    const ctx = await browser.newContext({ storageState: state, viewport: { width: w, height: phone ? 844 : 900 }, deviceScaleFactor: 1, colorScheme: scheme, isMobile: phone, hasTouch: phone, locale: "lv-LV" });
    let n = 0;
    await ctx.route((u) => u.hostname !== "localhost" && u.hostname !== "127.0.0.1", (r) => r.abort());
    await ctx.route(/-photo\?.*photoId=/, (r) => r.fulfill({ contentType: "image/svg+xml", body: svg(++n) }));
    await mockVinScan(ctx);
    const page = await ctx.newPage();
    page.on("pageerror", (e) => console.log("PAGEERROR", w, e.message.slice(0, 200)));
    const shot = async (name, full = false) => page.screenshot({ path: `${out}/${name}-${w}-${scheme}.png`, fullPage: full });
    const m = async (name, sel) => {
      result[`${name} ${w} ${scheme}`] = await page.evaluate((sel) => {
        const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
        const ws = sel ? [...document.querySelectorAll(sel)].filter(vis).map((e) => Math.round(e.getBoundingClientRect().width)) : [];
        const bad = [...document.querySelectorAll("main button, main a, main [role=button]")].filter(vis).filter((e) => { const r = e.getBoundingClientRect(); return r.height < 43.5 || r.width < 43.5; });
        return { garums: document.documentElement.scrollHeight, platums: ws.length ? Math.max(...ws) : null, parpluds: document.documentElement.scrollWidth - innerWidth, zem44: bad.length };
      }, sel);
    };
    await page.goto(`${base}/admin/dashboard`);
    await page.waitForTimeout(1200);
    await m("saraksts", phase === "pirms" ? ".amx-list" : "[data-ios-page] [data-orders-group]");
    await shot("saraksts");
    for (const [name, id] of [["tukss", EMPTY_ID], ["bagats", RICH_ID]]) {
      await page.goto(`${base}/admin/orders/${id}`);
      await page.waitForTimeout(3500);
      await m(`pasutijums-${name}`, phase === "pirms" ? "[data-admin-block]" : "[data-ios-page] [data-ios-list]");
      await shot(`pasutijums-${name}`);
      if (phone) await shot(`pasutijums-${name}-pilns`, true);
      if (name === "bagats" && phase === "pec" && phone) {
        const back = async () => { await page.goBack(); await page.waitForTimeout(400); };
        for (const sub of ["csdd", "autodna", "komentari", "klients"]) {
          await page.locator(`[data-ios-row="${sub}"]`).locator("visible=true").first().click();
          await page.waitForTimeout(700);
          await m(`bagats-${sub}`, "[data-ios-on] table, [data-ios-on] textarea, [data-ios-on] [data-ios-list]");
          await shot(`bagats-${sub}`);
          await back();
        }
        for (const [n, label] of [["sutit", "Sūtīt"], ["pdf", "PDF"], ["vairak", "Vairāk"]]) {
          await page.getByRole("button", { name: label, exact: true }).locator("visible=true").first().click();
          await page.waitForTimeout(600);
          await shot(`bagats-lapa-${n}`);
          await back();
        }
      }
      if (name === "bagats" && phase === "pirms" && phone) {
        await page.locator('[data-admin-block]').first().waitFor();
        await page.evaluate(() => document.querySelectorAll('[data-admin-block] [aria-label="Atvērt bloku"]').forEach((b) => b.click()));
        await page.waitForTimeout(2500);
        await m("bagats-viss-atverts", '[data-admin-block="csdd"] table');
        await shot("bagats-csdd-atverts");
        await page.locator('[data-admin-block="csdd"]').first().scrollIntoViewIfNeeded().catch(() => {});
        await shot("bagats-csdd-bloks");
        const cw = await page.evaluate(() => [...document.querySelectorAll('[data-admin-block="csdd"] [contenteditable], [data-admin-block="csdd"] textarea, [data-admin-block="csdd"] table')].map((e) => `${e.tagName}:${Math.round(e.getBoundingClientRect().width)}`));
        result[`csdd-lauki ${w}`] = cw;
      }
    }
    await page.goto(`${base}/admin/vin-scan`);
    await page.waitForTimeout(1200);
    await m("atra", phase === "pirms" ? "main input" : "[data-ios-page] [data-ios-list]");
    await shot("atra");
    await page.locator('input[aria-label="VIN"], input[data-provin-handoff-vin]').locator("visible=true").first().fill(SCAN_VIN);
    await page.getByRole("button", { name: /^Pārbaudīt/ }).locator("visible=true").first().click();
    await page.waitForTimeout(2500);
    await m("atra-rezultats", phase === "pirms" ? "[data-v4-block]" : "[data-atra-result] [data-ios-list]");
    await shot("atra-rezultats");
    if (phone) await shot("atra-rezultats-pilns", true);
    await ctx.close();
  }
fs.writeFileSync(`${out}/merijumi-${phase}.json`, JSON.stringify(result, null, 1));
console.log(JSON.stringify(result, null, 1));
await browser.close();
