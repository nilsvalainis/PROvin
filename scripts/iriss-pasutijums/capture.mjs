/**
 * IRISS pasūtījuma lapas ekrāni un pārbaudes pret serve.mjs (izdomāti dati).
 *   node scripts/iriss-pasutijums/capture.mjs <bāze> <mape> <pirms|pec> [platumi] [light,dark]
 */
import fs from "node:fs";
import { createRequire } from "node:module";
import { ORDER, seed } from "./seed.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");

const [base, out, phase = "pec", widths = "320,390,1280", schemes = "light,dark"] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.E2E_CHROMIUM_PATH || undefined });
const stateFile = `${out}/.state.json`;
if (!fs.existsSync(stateFile)) {
  const c = await browser.newContext({ extraHTTPHeaders: { origin: base } });
  const login = await c.request.post(`${base}/api/admin/login`, { data: { username: "e2e-admin", password: "e2e-fake-password-1" } });
  if (!login.ok()) throw new Error("login " + login.status());
  await seed(c, base);
  await c.storageState({ path: stateFile });
}
const report = {};

async function run(w, scheme) {
  const phone = w < 1024;
  const ctx = await browser.newContext({ storageState: stateFile, viewport: { width: w, height: phone ? 844 : 900 }, deviceScaleFactor: 1, colorScheme: scheme, isMobile: phone, hasTouch: phone, locale: "lv-LV" });
  await ctx.route((u) => !["localhost", "127.0.0.1"].includes(u.hostname), (r) => r.abort());
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  page.setDefaultNavigationTimeout(60000);
  const key = `${w} ${scheme}`;
  report[key] = {};
  page.on("pageerror", (e) => ((report[key].kludas ??= []).push(e.message.slice(0, 200))));
  const shot = async (name) => {
    await page.screenshot({ path: `${out}/${phase}-${name}-${w}-${scheme}.png`, fullPage: true });
    report[key][name] = await page.evaluate(() => {
      const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1; };
      const root = document.querySelector("main") ?? document.body;
      const small = [...root.querySelectorAll("button, a, [role=button]")].filter(vis).filter((e) => { const r = e.getBoundingClientRect(); return r.height < 43.5 || r.width < 43.5; });
      const zoom = [...root.querySelectorAll("input, select, textarea")].filter(vis).filter((e) => parseFloat(getComputedStyle(e).fontSize) < 16);
      return { garums: document.documentElement.scrollHeight, parpluds: document.documentElement.scrollWidth - innerWidth, zem44: small.length, zem16: zoom.length, ...(small.length && small.length < 9 ? { mazas: small.map((e) => (e.getAttribute("aria-label") || e.textContent || "").trim().slice(0, 24)) } : {}) };
    });
  };
  for (const name of ["pilns", "dalejs", "tukss", "garais", "rezervets", "neaktivs", "miskaste"]) {
    await page.goto(`${base}/admin/iriss/pasutijumi/${ORDER[name]}`);
    await page.waitForTimeout(900);
    await shot(name);
  }
  await page.goto(`${base}/admin/iriss/pasutijumi/new`);
  await page.waitForTimeout(700);
  await shot("jauns");
  if (phase === "pec") {
    const open = async (order) => { await page.goto(`${base}/admin/iriss/pasutijumi/${order}`); await page.waitForTimeout(900); };
    const back = async () => { if (phone) await page.goBack(); else await page.getByRole("button", { name: "Atpakaļ: Pasūtījums" }).click(); await page.waitForTimeout(300); };
    for (const name of ["pilns", "garais"]) {
      await open(ORDER[name]);
      for (const sub of ["auto", "budget", "tech", "needs", "client", "advance", "tame", "notes", "links", "status"]) {
        await page.locator(`[data-open="${sub}"], [data-ios-row="${sub}"]`).locator("visible=true").first().click();
        await page.waitForTimeout(350);
        await shot(`${name}-${sub}`);
        if (phone) await back();
      }
      for (const view of ["search", "offers", "communication", "documents"]) {
        await (view === "search" ? page.getByRole("button", { name: /^(Skatīt|Meklēt) .*sludināj/ }) : page.locator(`[data-ios-row="${view}"]`)).locator("visible=true").first().click();
        await page.waitForTimeout(500);
        await shot(`${name}-${view}`);
        await back();
      }
    }
    await page.getByRole("button", { name: "Vairāk", exact: true }).first().click();
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${out}/pec-vairak-${w}-${scheme}.png` });
  }
  await ctx.close();
}
await Promise.all(widths.split(",").flatMap((w) => schemes.split(",").map((s) => run(Number(w), s))));
fs.writeFileSync(`${out}/merijumi-${phase}.json`, JSON.stringify(report, null, 1));
for (const [k, v] of Object.entries(report)) for (const [n, m] of Object.entries(v)) if (n === "kludas") console.log(k, "KĻŪDAS", m); else if (m.parpluds > 0 || m.zem44 || m.zem16) console.log(k, n, JSON.stringify(m));
await browser.close();
