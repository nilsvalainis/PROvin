/**
 * Skatu salīdzinājums pirms / pēc, pikseļi: datoram un pavadzīmju lapai jāpaliek nemainīgiem.
 *   node scripts/admin-ios/salidzini.mjs <bāze pirms> <bāze pēc> <mape>   (abi serveri jau ar datiem no seed.mjs)
 */
import fs from "node:fs";
import { createRequire } from "node:module";
import { seed, RICH_ID, EMPTY_ID, DEALER_ID } from "./seed.mjs";
import { mockVinScan, SCAN_VIN } from "./vin-scan-mock.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const [a, b, out, only = ""] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.E2E_CHROMIUM_PATH || undefined });
const VIEWS = [
  ["saraksts-1280", "/admin/dashboard", 1280],
  ["pasutijums-1280", `/admin/orders/${RICH_ID}`, 1280],
  ["pasutijums-tukss-1280", `/admin/orders/${EMPTY_ID}`, 1280],
  ["dileris-1280", `/admin/orders/${DEALER_ID}`, 1280],
  ["atra-1280", "/admin/vin-scan", 1280],
  ["atra-rezultats-1280", "/admin/vin-scan#rez", 1280],
  ["robeza-saraksts-1024", "/admin/dashboard", 1024],
  ["robeza-pasutijums-1024", `/admin/orders/${RICH_ID}`, 1024],
  ["robeza-atra-1024", "/admin/vin-scan", 1024],
  ["konsultacijas-1280", "/admin/konsultacijas", 1280],
  ["konsultacijas-390", "/admin/konsultacijas", 390],
  ["kopsavilkums-390", "/admin/kopsavilkums", 390],
  ["pavadzimes-390", "/admin/iriss/pavadzimes", 390],
  ["pavadzimes-1280", "/admin/iriss/pavadzimes", 1280],
];
const NOW = new Date();
async function login(base) {
  const c = await browser.newContext({ extraHTTPHeaders: { origin: base } });
  const r = await c.request.post(`${base}/api/admin/login`, { data: { username: "e2e-admin", password: "e2e-fake-password-1" } });
  if (!r.ok()) throw new Error("login " + r.status());
  if (process.env.SEED !== "0") await seed(c, base, `http://127.0.0.1:${Number(new URL(base).port) + 10}`);
  return c.storageState();
}
async function shots(base) {
  const state = await login(base);
  const res = {};
  await Promise.all(["light", "dark"].map(async (scheme) => {
    for (const [name, path, w] of VIEWS.filter((v) => v[0].includes(only))) {
      const ctx = await browser.newContext({ storageState: state, viewport: { width: w, height: 900 }, colorScheme: scheme, isMobile: w < 1024, hasTouch: w < 1024, locale: "lv-LV", reducedMotion: "reduce" });
      await ctx.route((u) => u.hostname !== "localhost" && u.hostname !== "127.0.0.1", (r) => r.abort());
      await ctx.route(/-photo\?.*photoId=/, (r) => r.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="30"><rect width="40" height="30" fill="#999"/></svg>' }));
      await mockVinScan(ctx);
      // Mainīgie paziņojumi (melnraksta krātuve, cits pārlūks) nav izkārtojuma daļa.
      await ctx.route(/draft-health|persistence|presence/, (r) => r.abort());
      const page = await ctx.newPage();
      await page.clock.setFixedTime(NOW);
      await page.goto(base + path);
      await page.getByText("Ielādē pasūtījuma darba zonu").waitFor({ state: "hidden", timeout: 40000 }).catch(() => {});
      // Sānu joslas skaitlis atšķiras apzināti (paraugus vairs neskaita).
      await page.addStyleTag({ content: '[class*="am-badge"], [data-order-edit-presence], aside, nav[aria-label*="izvēln"] { visibility: hidden !important; }' });
      await page.waitForTimeout(4500);
      if (path.endsWith("#rez")) {
        await page.locator("input[data-provin-handoff-vin]").first().fill(SCAN_VIN);
        await page.getByRole("button", { name: /^Pārbaudīt/ }).first().click();
        await page.waitForTimeout(2500);
      }
      res[`${name}-${scheme}`] = (await page.screenshot({ fullPage: true })).toString("base64");
      await ctx.close();
    }
  }));
  return res;
}
const [x, y] = await Promise.all([shots(a), shots(b)]);
const page = await browser.newPage();
const report = {};
for (const k of Object.keys(x).sort()) {
  report[k] = await page.evaluate(async ([p, q]) => {
    const load = async (d) => { const i = new Image(); i.src = "data:image/png;base64," + d; await i.decode(); const c = document.createElement("canvas"); c.width = i.width; c.height = i.height; const g = c.getContext("2d"); g.drawImage(i, 0, 0); return [i.width, i.height, g.getImageData(0, 0, i.width, i.height).data]; };
    const [w, h, m] = await load(p), [w2, h2, n] = await load(q);
    let diff = 0, top = -1, bottom = -1;
    const H = Math.min(h, h2);
    for (let i = 0; i < w * H * 4; i += 4) if (Math.abs(m[i] - n[i]) + Math.abs(m[i + 1] - n[i + 1]) + Math.abs(m[i + 2] - n[i + 2]) > 30) { diff++; const r = Math.floor(i / 4 / w); if (top < 0) top = r; bottom = r; }
    return { izmers: `${w}x${h}` + (w === w2 && h === h2 ? "" : ` -> ${w2}x${h2}`), atskiras: diff, rindas: diff ? `${top}-${bottom}` : "" };
  }, [x[k], y[k]]);
  if (report[k].atskiras || report[k].izmers.includes("->")) for (const [s, d] of [["pirms", x], ["pec", y]]) fs.writeFileSync(`${out}/${k}-${s}.png`, Buffer.from(d[k], "base64"));
}
console.table(report);
fs.writeFileSync(`${out}/salidzinajums.json`, JSON.stringify(report, null, 1));
await browser.close();
