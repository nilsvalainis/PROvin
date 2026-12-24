/**
 * Viss IRISS ceļš blakus PRO: saraksts -> pasūtījums -> sludinājumi -> piedāvājumi -> komunikācija -> dokumenti (izdomāti dati).
 *   node scripts/iriss-pasutijums/cels.mjs <bāze> <viltotā Stripe bāze vai -> <mape> <pirms|pec> [platumi] [light,dark] [skati]
 */
import fs from "node:fs";
import { createRequire } from "node:module";
import { drawPhotos } from "./foto.mjs";
import { id, seed, seedRest } from "./seed.mjs";
import { RICH_ID, seed as seedPro } from "../admin-ios/seed.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");

const [base, fake, out, phase = "pec", widths = "390", schemes = "light", only = ""] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.E2E_CHROMIUM_PATH || undefined });
const stateFile = `${out}/.state-${phase}.json`;
if (!fs.existsSync(stateFile)) {
  const c = await browser.newContext({ extraHTTPHeaders: { origin: base } });
  const login = await c.request.post(`${base}/api/admin/login`, { data: { username: "e2e-admin", password: "e2e-fake-password-1" } });
  if (!login.ok()) throw new Error("login " + login.status());
  await seed(c, base);
  await seedRest(c, base);
  if (fake !== "-") await seedPro(c, base, fake);
  await c.storageState({ path: stateFile });
}
const RICH = id(10);
const order = `${base}/admin/iriss/pasutijumi/${RICH}`;
const PAGES = {
  "pro-saraksts": `${base}/admin/dashboard`,
  "pro-pasutijums": `${base}/admin/orders/${RICH_ID}`,
  saraksts: `${base}/admin/iriss/pasutijumi`,
  pasutijums: order,
  sludinajumi: `${order}?room=search`,
  piedavajumi: `${base}/admin/iriss/pasutijumi/${id(1)}`,
  komunikacija: `${base}/admin/iriss/pasutijumi/${id(1)}`,
  dokumenti: `${base}/admin/iriss/pasutijumi/${id(1)}`,
  "visi-sludinajumi": `${base}/admin/iriss/sludinajumi`,
  "visi-piedavajumi": `${base}/admin/iriss/piedavajumi`,
  autoparks: `${base}/admin/iriss/autoparks-v2`,
  logistika: `${base}/admin/iriss/logistika`,
};
const VIEW = { piedavajumi: ["offers", "Piedāvājumi"], komunikacija: ["communication", "Komunikācija"], dokumenti: ["documents", "Dokumenti"] };
const report = {};
for (const w of widths.split(",").map(Number)) {
  await Promise.all(schemes.split(",").map(async (scheme) => {
    const phone = w < 1024;
    const ctx = await browser.newContext({ storageState: stateFile, viewport: { width: w, height: phone ? 844 : 900 }, deviceScaleFactor: 1, colorScheme: scheme, isMobile: phone, hasTouch: phone, locale: "lv-LV" });
    await drawPhotos(ctx);
    const page = await ctx.newPage();
    page.setDefaultTimeout(8000);
    page.setDefaultNavigationTimeout(60000);
    page.on("pageerror", (e) => console.log("KĻŪDA", w, scheme, e.message.slice(0, 200)));
    for (const [name, url] of Object.entries(PAGES)) {
      if (only ? !only.split(",").includes(name) : fake === "-" && name.startsWith("pro-")) continue;
      try {
        await page.goto(url);
        await page.waitForTimeout(name === "pro-pasutijums" ? 3000 : 1300);
        const v = VIEW[name];
        if (v) {
          await (phone ? page.locator(`[data-ios-row="${v[0]}"]`) : page.getByRole("tab", { name: new RegExp(`^${v[1]}`) }).or(page.locator(`[data-ios-row="${v[0]}"]`))).locator("visible=true").first().click();
          await page.waitForTimeout(700);
        }
        await page.screenshot({ path: `${out}/${phase}-${name}-${w}-${scheme}.png` });
        report[`${name} ${w} ${scheme}`] = await page.evaluate(() => {
          const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1; };
          const root = document.querySelector("main") ?? document.body;
          const small = [...root.querySelectorAll("button, a, [role=button]")].filter(vis).filter((e) => { const r = e.getBoundingClientRect(); return r.height < 43.5 || r.width < 43.5; });
          const rows = [...root.querySelectorAll("[data-photo-row],[data-order-row], .iriss-pas-card, [data-listing-row], [data-iriss-hit-card]")].filter(vis).filter((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight - (innerWidth < 1024 ? 76 : 0); });
          return { garums: document.documentElement.scrollHeight, parpluds: document.documentElement.scrollWidth - innerWidth, pogas: [...root.querySelectorAll("button, a")].filter(vis).filter((e) => e.getBoundingClientRect().top < innerHeight).length, rindas: rows.length, zem44: small.length, mazas: small.slice(0, 5).map((e) => (e.getAttribute("aria-label") || e.textContent || "").trim().slice(0, 24)) };
        });
      } catch (e) {
        console.log("NAV", name, w, scheme, String(e.message).split("\n")[0]);
      }
    }
    await ctx.close();
  }));
}
for (const [k, v] of Object.entries(report)) console.log(k, JSON.stringify(v));
fs.writeFileSync(`${out}/cels-${phase}-${widths}.json`, JSON.stringify(report, null, 1));
await browser.close();
