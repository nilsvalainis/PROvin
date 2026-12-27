/**
 * Visu admina telefona skatu apskate (24.12): ekrāns + mērījumi katram skatam, platumam un režīmam. Izdomāti dati.
 *   node e2e/support/stack.mjs &   (pēc `npm run e2e:build`)
 *   node scripts/admin-ios/skati.mjs <mape> 320,390,430 light,dark [filtrs]
 * Katrs skats saglabā savu .json, tāpēc pārtraukta palaišana turpina no vietas.
 */
import fs from "node:fs";
import { createRequire } from "node:module";
const R = new URL("../..", import.meta.url).pathname.replace(/\/$/, "");
const { seed, RICH_ID, EMPTY_ID, DEALER_ID } = await import(R + "/scripts/admin-ios/seed.mjs");
const { mockVinScan, SCAN_VIN } = await import(R + "/scripts/admin-ios/vin-scan-mock.mjs");
const { chromium } = createRequire(R + "/package.json")("playwright");
const [out, widths = "390", schemes = "light", filter = ""] = process.argv.slice(2);
const base = "http://localhost:4600", fake = "http://127.0.0.1:4510";
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.E2E_CHROMIUM_PATH || undefined });
const svg = (n) => `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="hsl(${(n * 37) % 360} 15% 60%)"/></svg>`;
const sc = await browser.newContext({ extraHTTPHeaders: { origin: base } });
const login = await sc.request.post(`${base}/api/admin/login`, { data: { username: "e2e-admin", password: "e2e-fake-password-1" } });
if (!login.ok()) throw new Error("login");
await seed(sc, base, fake);
const state = await sc.storageState();
const SUBS = ["termins","rezultats","maksajums","piezime","bridinajumi","csdd","vinscan","laika-josla","komentari","kopsavilkumi","pielikumi","bojajumu-foto","klients","klienta-komentars","auto","vesture","atsauksme","ltab","auto-records","autodna","carvertical","carfax","cc-vin","sludinajums","asv","tjekbil","carinfo","traficom-fi","estonia","finnik","citi-avoti"];
const V = [];
const P = (name, path, act) => V.push({ name, path, act });
P("saraksts", "/admin/dashboard");
P("pro-tukss", `/admin/orders/${EMPTY_ID}`);
P("pro-bagats", `/admin/orders/${RICH_ID}`);
P("dileris", `/admin/orders/${DEALER_ID}`);
P("dileris-atskaite", `/admin/orders/${DEALER_ID}`, async (p) => { await rowClick(p, "dileris"); });
for (const s of SUBS) P(`pro-bagats-${s}`, `/admin/orders/${RICH_ID}`, async (p) => { await rowClick(p, s); });
for (const s of ["csdd","auto-records","cc-vin","autodna"]) P(`pro-tukss-${s}`, `/admin/orders/${EMPTY_ID}`, async (p) => { await rowClick(p, s); });
for (const b of ["Sūtīt","PDF","Vairāk"]) P(`pro-bagats-josla-${b}`, `/admin/orders/${RICH_ID}`, async (p) => { await p.locator("[data-ios-bar]").getByRole("button", { name: b, exact: true }).first().click(); await p.waitForTimeout(700); });
P("pro-saraksts-vairak", "/admin/dashboard", async (p) => { await p.getByRole("button", { name: /Vairāk|···/ }).locator("visible=true").first().click(); await p.waitForTimeout(600); });
P("atra", "/admin/vin-scan");
P("atra-rezultats", "/admin/vin-scan", async (p) => { await p.locator('input[aria-label="VIN"], input[data-provin-handoff-vin]').locator("visible=true").first().fill(SCAN_VIN); await p.getByRole("button", { name: /^Pārbaudīt/ }).locator("visible=true").first().click(); await p.waitForTimeout(2500); });
for (const r of ["atras-vertesanas","kopsavilkums","statistika","teksti","commission-invoice","izmaksas","partneri","partneri/pieteikumi","partneri/statistika","dilera-dati","izsolu-arhivs","konsultacijas","pro","pretrunu-statistika","agregatu-zinasanas","blogs","b2b-demo"]) P(r.replace("/","-"), `/admin/${r}`);
for (const r of ["iriss","iriss/pasutijumi","iriss/pasutijumi/new","iriss/piedavajumi","iriss/piedavajumi/jauns","iriss/sludinajumi","iriss/logistika","iriss/pavadzimes","iriss/autoparks-v2","iriss/autoparks-v2/cela-bez-logistikas","iriss/scan","iriss/scan/new","iriss/dilera-dati","iriss/izmaksas","iriss/atskaite","iriss/iestatijumi","iriss/iestatijumi/lietotaji"]) P(r.replace(/\//g,"-"), `/admin/${r}`);
async function rowClick(p, id) {
  const r = p.locator(`[data-ios-row="${id}"]`).locator("visible=true").first();
  if (!(await r.isVisible().catch(() => false))) { const b = p.locator(`[data-ios-row="bez-datiem"]`).locator("visible=true").first(); if (await b.isVisible().catch(() => false)) { await b.click(); await p.waitForTimeout(600); } }
  await p.locator(`[data-ios-row="${id}"]`).locator("visible=true").first().click({ timeout: 5000 });
  await p.waitForTimeout(1500);
}
const results = {};
for (const w of widths.split(",").map(Number)) for (const scheme of schemes.split(",")) {
  const ctx = await browser.newContext({ storageState: state, viewport: { width: w, height: 844 }, deviceScaleFactor: 1, colorScheme: scheme, isMobile: true, hasTouch: true, locale: "lv-LV" });
  let n = 0;
  await ctx.route((u) => u.hostname !== "localhost" && u.hostname !== "127.0.0.1", (r) => r.abort());
  await ctx.route(/-photo\?.*photoId=/, (r) => r.fulfill({ contentType: "image/svg+xml", body: svg(++n) }));
  await mockVinScan(ctx);
  const page = await ctx.newPage();
  for (const v of V) {
    if (filter && !v.name.includes(filter)) continue;
    const key = `${v.name}-${w}-${scheme}`;
    if (fs.existsSync(`${out}/${key}.json`)) { results[key] = JSON.parse(fs.readFileSync(`${out}/${key}.json`, "utf8")); continue; }
    const guard = setTimeout(() => { console.log("HANG", key); fs.writeFileSync(`${out}/${key}.json`, JSON.stringify({ kluda: "uzkaras (60 s)" })); process.exit(3); }, 60000);
    try {
      await page.goto(base + v.path, { waitUntil: "load", timeout: 30000 });
      await page.waitForTimeout(v.path.includes("/orders/") ? 2500 : 1200);
      if (v.act) await v.act(page);
      results[key] = await page.evaluate(() => {
        const vis = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.opacity !== "0"; };
        const ctl = [...document.querySelectorAll("button, a[href], [role=button], label:has(> input[type=file])")].filter(vis).filter((e) => !e.closest("[aria-hidden=true]"));
        const small = ctl.filter((e) => { const r = e.getBoundingClientRect(); return (r.height < 43.5 || r.width < 43.5) && !e.closest("p, td, li > span"); }).map((e) => (e.getAttribute("aria-label") || e.textContent || "").trim().slice(0, 28) + `(${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)})`);
        const rgb = (c) => c.match(/[\d.]+/g)?.map(Number) ?? [];
        const solidBg = (e) => { for (let x = e; x; x = x.parentElement) { const b = rgb(getComputedStyle(x).backgroundColor); if (b.length >= 3 && (b[3] ?? 1) > 0.5) return b; } return [255, 255, 255]; };
        const lum = (c) => { const a = c.slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2]; };
        const lowc = ctl.filter((e) => (e.textContent || "").trim()).filter((e) => { const fg = rgb(getComputedStyle(e).color); const bg = solidBg(e); const L1 = lum(fg), L2 = lum(bg); const cr = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05); return cr < 2.2 && !e.disabled; }).map((e) => (e.textContent || "").trim().slice(0, 28));
        const clipped = [...document.querySelectorAll("button, th, td, label, h1, h2, h3")].filter(vis).filter((e) => e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).overflow !== "visible" && !getComputedStyle(e).textOverflow.includes("ellipsis")).map((e) => (e.textContent || "").trim().slice(0, 24));
        return { garums: document.documentElement.scrollHeight, parpluds: document.documentElement.scrollWidth - innerWidth, zem44: small.length, zem44s: small.slice(0, 8), kontrasts: lowc.slice(0, 6), nogriezts: clipped.slice(0, 6), virsraksts: document.querySelector("h1")?.textContent?.trim().slice(0, 40) ?? "" };
      });
      await page.screenshot({ path: `${out}/${key}.png`, fullPage: w === 390 });
      fs.writeFileSync(`${out}/${key}.json`, JSON.stringify(results[key]));
    } catch (e) { results[key] = { kluda: e.message.split("\n")[0].slice(0, 120) }; fs.writeFileSync(`${out}/${key}.json`, JSON.stringify(results[key])); }
    clearTimeout(guard);
  }
  await ctx.close();
}
fs.writeFileSync(`${out}/merijumi.json`, JSON.stringify(results, null, 1));
await browser.close();
console.log("ok", Object.keys(results).length);
