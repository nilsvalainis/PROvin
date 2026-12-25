/**
 * Pogu un lauku uzskaite telefonā (390 px): atver visu, savāc nosaukumus un salīdzina pirms / pēc.
 *   node scripts/admin-ios/pogas.mjs <bāze> <viltotā Stripe bāze> <izvades fails.json> pirms|pec
 */
import fs from "node:fs";
import { createRequire } from "node:module";
import { seed, RICH_ID, DEALER_ID } from "./seed.mjs";
import { mockVinScan, SCAN_VIN } from "./vin-scan-mock.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const [base, fake, out, phase] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: process.env.E2E_CHROMIUM_PATH || undefined });
const ctx = await browser.newContext({ extraHTTPHeaders: {}, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: "lv-LV" });
const login = await ctx.request.post(`${base}/api/admin/login`, { headers: { origin: base }, data: { username: "e2e-admin", password: "e2e-fake-password-1" } });
if (!login.ok()) throw new Error("login " + login.status());
const seedCtx = await browser.newContext({ extraHTTPHeaders: { origin: base }, storageState: await ctx.storageState() });
await seed(seedCtx, base, fake);
await ctx.route((u) => u.hostname !== "localhost" && u.hostname !== "127.0.0.1", (r) => r.abort());
await mockVinScan(ctx);
const grab = (page) =>
  page.evaluate(() => {
    const name = (e) =>
      (e.getAttribute("aria-label") || e.getAttribute("placeholder") || (/^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName) ? e.labels?.[0]?.textContent : e.textContent) || e.getAttribute("title") || e.id || "")
        .replace(/\s+/g, " ").trim().slice(0, 70);
    return [...document.querySelectorAll("button, a[href], input, select, textarea, [role=textbox], [role=button], label:has(input[type=file])")].map(name).filter(Boolean);
  });
async function collect(path, walk) {
  const page = await ctx.newPage();
  const set = new Set();
  const add = async () => (await grab(page)).forEach((n) => set.add(n));
  await page.goto(base + path);
  await page.locator(path.includes("orders/") ? (phase === "pirms" ? "[data-admin-block]" : '[data-ios-row="csdd"]') : "main button").first().waitFor({ state: "attached", timeout: 45000 }).catch(() => {});
  await page.waitForTimeout(2500);
  await add();
  await walk(page, add).catch((e) => console.log(path, e.message.split("\n")[0]));
  await page.close();
  return [...set].sort();
}
/** Pirms: atver visus blokus, cilnes un «Vairāk». */
const walkOld = async (page, add) => {
  for (const sel of ['[aria-label="Atvērt bloku"]', '[aria-expanded="false"]']) {
    await page.evaluate((s) => document.querySelectorAll(`main ${s}`).forEach((b) => b.click()), sel);
    await page.waitForTimeout(1500);
    await add();
  }
  for (const t of ["Komentāri", "Kopsavilkumi", "Dati"]) {
    const tab = page.getByRole("tab", { name: t }).locator("visible=true").first();
    if (await tab.count()) { await tab.click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(700); await add(); }
  }
  for (const t of ["Vairāk", "PDF", "Sūtīt"]) {
    await page.keyboard.press("Escape");
    const b = page.getByRole("button", { name: t }).locator("visible=true").last();
    if (await b.count()) { await b.click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(700); await add(); }
  }
};
/** Pēc: atver katru rindu (arī apakšlapu rindas) un katru lapu no apakšas. */
const SKIP = new Set(["scan", "atsaukums", "dzest"]);
const walkNew = async (page, add) => {
  /** Augšējā slāņa rindas (lapa no apakšas, ja tāda atvērta). */
  const ids = () => page.evaluate(() => {
    const layers = document.querySelectorAll("[data-wbios-layer]");
    const root = layers.length ? layers[layers.length - 1] : document;
    return [...root.querySelectorAll("button[data-ios-row]")].filter((e) => e.getClientRects().length && !e.disabled && e.querySelector('[class*="chv"]')).map((e) => e.dataset.iosRow);
  });
  const state = () => page.evaluate(() => `${document.querySelectorAll("[data-wbios-layer]").length}|${document.querySelector("[data-ios-sub][data-ios-on]")?.dataset.iosSub ?? ""}|${document.querySelector("[data-atra-result]")?.hidden}`);
  const seen = new Set();
  const visit = async (depth) => {
    for (const id of await ids()) {
      if (seen.has(id) || SKIP.has(id)) continue;
      seen.add(id);
      const before = await state();
      await page.evaluate((id) => {
        const layers = document.querySelectorAll("[data-wbios-layer]");
        const root = layers.length ? layers[layers.length - 1] : document;
        [...root.querySelectorAll(`button[data-ios-row="${id}"]`)].find((e) => e.getClientRects().length)?.click();
      }, id);
      await page.waitForTimeout(300);
      await add();
      if ((await state()) === before) continue;
      if (depth < 3) await visit(depth + 1);
      await page.goBack();
      await page.waitForTimeout(200);
    }
  };
  await visit(0);
  for (const t of ["Vairāk", "PDF", "Sūtīt"]) {
    const b = page.getByRole("button", { name: t, exact: true }).locator("visible=true").first();
    if (await b.count()) { await b.click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(500); await add(); await visit(1); await page.goBack(); await page.waitForTimeout(400); }
  }
};
const walk = phase === "pirms" ? walkOld : walkNew;
const scan = async (page, add) => {
  await page.locator('input[aria-label="VIN"], input[data-provin-handoff-vin]').locator("visible=true").first().fill(SCAN_VIN);
  await page.getByRole("button", { name: /^Pārbaudīt/ }).locator("visible=true").first().click();
  await page.waitForTimeout(2500);
  await add();
  await walk(page, add);
  const dealer = page.getByRole("tab", { name: "Dīlera dati" }).locator("visible=true").first();
  if (phase === "pec") await page.goBack();
  await page.waitForTimeout(300);
  if (await dealer.count()) { await dealer.click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(1200); await add(); if (phase === "pec") await walk(page, add); }
};
const [pasutijums, dileris, saraksts, atra] = await Promise.all([
  collect(`/admin/orders/${RICH_ID}`, walk),
  collect(`/admin/orders/${DEALER_ID}`, walk),
  collect("/admin/dashboard", walk),
  collect("/admin/vin-scan", scan),
]);
fs.writeFileSync(out, JSON.stringify({ pasutijums, dileris, saraksts, atra }, null, 1));
console.log({ pasutijums: pasutijums.length, dileris: dileris.length, saraksts: saraksts.length, atra: atra.length });
await browser.close();
