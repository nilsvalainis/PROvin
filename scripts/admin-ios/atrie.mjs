/**
 * Ātro vērtējumu attēli un mērījumi pret e2e serveri (izdomāti dati no e2e/support/quick-evals.ts).
 *   node scripts/admin-ios/atrie.mjs <bāze> <mape> [platumi] [light,dark]
 * Pārbauda katrā skatā: sāniska ritināšana, pieskāriens 44 px, ievade 16 px, sticky, konsoles kļūdas.
 */
import fs from "node:fs";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const [base, out, widths = "320,390,1280", schemes = "light,dark"] = process.argv.slice(2);
const ID = (n) => `11111111-0000-4000-8000-00000000000${n}`;
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.E2E_CHROMIUM_PATH || undefined });
const auth = await browser.newContext({ extraHTTPHeaders: { origin: base } });
const login = await auth.request.post(`${base}/api/admin/login`, { data: { username: "e2e-admin", password: "e2e-fake-password-1" } });
if (!login.ok()) throw new Error(`login ${login.status()}`);
const storageState = await auth.storageState();
const problems = [];

async function run(w, scheme) {
  const phone = w < 1024;
  const ctx = await browser.newContext({ storageState, viewport: { width: w, height: phone ? 844 : 900 }, colorScheme: scheme, isMobile: phone, hasTouch: phone, locale: "lv-LV" });
  await ctx.route((u) => !["localhost", "127.0.0.1"].includes(u.hostname), (r) => r.abort());
  const page = await ctx.newPage();
  page.on("pageerror", (e) => problems.push(`${w} ${scheme}: ${e.message.slice(0, 160)}`));
  const check = async (name, full) => {
    await page.waitForTimeout(450);
    const bad = await page.evaluate(() => {
      const root = document.querySelector('[role="dialog"]') ?? document.querySelector("[data-ios-page]");
      const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && getComputedStyle(e).visibility !== "hidden"; };
      const o = [];
      if (document.documentElement.scrollWidth > innerWidth) o.push("sāniska ritināšana");
      for (const e of [...root.querySelectorAll("button,a,[role=tab]")].filter(vis)) { const r = e.getBoundingClientRect(); if (r.height < 43.5 || r.width < 43.5) o.push(`mazs: ${(e.getAttribute("aria-label") || e.textContent).slice(0, 40)} ${Math.round(r.width)}x${Math.round(r.height)}`); }
      for (const e of [...root.querySelectorAll("input,textarea,select")].filter(vis)) if (parseFloat(getComputedStyle(e).fontSize) < 16) o.push(`ievade zem 16 px: ${e.getAttribute("aria-label") || e.id}`);
      for (const e of [...root.querySelectorAll("*")].filter(vis)) { const c = getComputedStyle(e); if (c.position === "sticky") o.push("sticky"); if (parseFloat(c.borderLeftWidth) > 2 && !e.className.toString().includes("backChv")) o.push("bieza kreisā mala"); }
      return o;
    });
    for (const b of bad) problems.push(`${name} ${w} ${scheme}: ${b}`);
    await page.screenshot({ path: `${out}/${name}-${w}-${scheme}.png`, fullPage: Boolean(full) });
  };
  const open = async (path, sel) => { await page.goto(`${base}/admin/atras-vertesanas${path}`); await page.locator(sel).first().waitFor(); };
  const tap = (id) => page.locator(`[data-ios-row="${id}"]`).locator("visible=true").first().click();
  const button = (name) => page.getByRole("button", { name, exact: true }).locator("visible=true").first().click();
  const back = async () => { await page.goBack(); await page.waitForTimeout(250); };

  await open("", "[data-qe-row]");
  await check("saraksts");
  for (const [n, name] of [[1, "gatavs"], [4, "ielasas"], [3, "nav-datu"], [2, "iznemts"], [6, "nosutits"], [7, "nopirka"]]) {
    await open(`/${ID(n)}`, "h1");
    await check(name);
  }
  await open(`/${ID(1)}`, "h1");
  for (const [name, go] of [["lapa-vairak", () => button("Vairāk")], ["lapa-teikumi", () => button("Teikumi")], ["lapa-sutit", () => button("Sūtīt")], ["lapa-piedavajums", () => tap("piedavajums")], ["lapa-nobraukums", () => tap("nobraukums")], ["lapa-signals", () => button("Pievienot")]]) {
    await go();
    await check(name);
    await back();
  }
  await button("Teikumi");
  await page.getByRole("button", { name: /^Labot teikumu/ }).first().click();
  await check("lapa-labot-teikumu");
  await back();
  await back();
  await tap("parejais");
  await check("parejais", true);
  for (const id of ["avots-csdd", "avots-ltab", "avots-autodna_precheck", "bez-datiem", "izsolu-foto", "auto-dati", "problemas", "klients", "foto", "pasutijums", "vesture", "automatika"]) {
    await tap(id);
    await check(`pari-${id}`);
    await back();
  }
  await tap("vinscan");
  await check("vinscan");
  await ctx.close();
}
const jobs = widths.split(",").flatMap((w) => schemes.split(",").map((s) => [Number(w), s]));
await Promise.all(jobs.map(([w, s]) => run(w, s).catch((e) => problems.push(`${w} ${s}: ${e.message.split("\n")[0]}`))));
await browser.close();
console.log(problems.length ? [...new Set(problems)].join("\n") : "Viss kārtībā");
process.exit(problems.length ? 1 : 0);
