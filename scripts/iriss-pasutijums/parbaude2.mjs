/**
 * Piedāvājumu saraksts, Autoparks, Loģistika: klikšķu pārbaude pret serve.mjs (izdomāti dati).
 *   node scripts/iriss-pasutijums/parbaude2.mjs <bāze> <mape ar .state.json> <platums>
 */
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const [base, dir, width] = process.argv.slice(2);
const w = Number(width);
const phone = w < 1024;
const browser = await chromium.launch({ executablePath: process.env.E2E_CHROMIUM_PATH || undefined });
let bad = 0;
const check = (name, ok, extra = "") => { if (!ok) bad += 1; console.log(ok ? "labi " : "SLIKTI", w, name, ok ? "" : extra); };
const ctx = await browser.newContext({ storageState: `${dir}/.state.json`, extraHTTPHeaders: { origin: base }, viewport: { width: w, height: phone ? 844 : 900 }, isMobile: phone, hasTouch: phone, locale: "lv-LV", permissions: ["clipboard-read", "clipboard-write"] });
await ctx.route((u) => !["localhost", "127.0.0.1"].includes(u.hostname), (r) => r.abort());
const page = await ctx.newPage();
page.setDefaultTimeout(12000);
page.on("pageerror", (e) => check("lapas kļūda", false, e.message));
const rows = page.locator("[data-photo-row]");
const sheet = page.locator("[data-ios-sheet]");
const back = async () => { await page.waitForFunction(() => (history.state?.iosDepth ?? 0) > 0); await page.goBack(); await sheet.waitFor({ state: "detached" }); };
const menu = async (row) => { await row.getByRole("button", { name: /^Darbības/ }).click(); await sheet.waitFor(); await page.waitForTimeout(250); };
const noScroll = async (name) => check(`${name}: nav sāniskas ritināšanas`, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
const small = async (name) => { if (phone) { const s = await page.evaluate(() => [...document.querySelectorAll("[data-ios-page] button, [data-ios-page] a")].filter((e) => e.offsetParent && e.getBoundingClientRect().height < 43.5).map((e) => e.ariaLabel || e.textContent)); check(`${name}: pogas vismaz 44 px`, s.length === 0, s.join("|")); } };
const json = async (url, key) => (await (await ctx.request.get(base + url)).json())[key];

async function piedavajumi() {
  const url = `${base}/admin/iriss/piedavajumi`;
  await page.goto(url);
  await rows.first().waitFor();
  await page.waitForTimeout(700);
  const all = await rows.count();
  await noScroll("piedāvājumi");
  await small("piedāvājumi");
  await page.getByRole("button", { name: /^Nosūtīts/ }).click();
  const sent = rows.first();
  check("čips «Nosūtīts» filtrē", (await rows.count()) < all && (await sent.innerText()).includes("Nosūtīts"));
  await menu(sent);
  await page.locator('[data-ios-row="galvena"]').click();
  await page.getByText("Saite nokopēta").locator("visible=true").first().waitFor();
  check("saite nokopēta", /\/p\/d\//.test(await page.evaluate(() => navigator.clipboard.readText())));
  await page.locator('[data-ios-row="vin"]').click();
  await page.waitForTimeout(200);
  check("VIN nokopēts", (await page.evaluate(() => navigator.clipboard.readText())).startsWith("ZZZ"));
  await back();
  check("«atpakaļ» aizver izvēlni, filtrs paliek", page.url() === url && (await rows.count()) < all);
  await page.getByRole("button", { name: /^Visi/ }).click();
  await page.getByRole("searchbox").fill("tucson");
  await page.waitForTimeout(200);
  check("meklēšana", (await rows.count()) > 0 && (await rows.count()) < 4);
  await page.getByRole("searchbox").fill("");
  await page.getByRole("button", { name: "Filtri" }).click();
  await sheet.waitFor();
  await page.getByRole("button", { name: "Auto1", exact: true }).click();
  await page.getByText("Pēc šiem filtriem nekas nav atrasts.").waitFor();
  await page.getByRole("button", { name: "Notīrīt filtrus" }).click();
  check("avota filtrs un notīrīšana", (await rows.count()) === all);
  const last = rows.filter({ hasText: "Melnraksts" }).last();
  const pid = await last.getAttribute("data-photo-row");
  await menu(last);
  await page.locator('[data-ios-row="dzest"]').click();
  await page.getByText("Šo nevar atsaukt").waitFor();
  await page.waitForTimeout(300);
  await page.getByRole("button", { name: "Atcelt", exact: true }).click();
  await sheet.waitFor({ state: "detached" });
  check("«Atcelt» neko nedzēš", (await json("/api/admin/iriss-piedavajumi", "rows")).some((x) => x.id === pid));
  await menu(last);
  await page.locator('[data-ios-row="dzest"]').click();
  await page.waitForTimeout(400);
  await page.getByRole("button", { name: "Dzēst", exact: true }).click();
  await page.locator(`[data-photo-row="${pid}"]`).waitFor({ state: "detached" });
  check("dzēsts", !(await json("/api/admin/iriss-piedavajumi", "rows")).some((x) => x.id === pid));
  // Cilvēks nav ātrāks par vēstures ierakstu, robots ir (sk. parbaude.mjs).
  await page.waitForTimeout(400);
  if (!phone) {
    await rows.first().getByRole("link", { name: "Aizpildīt" }).click();
    await page.waitForURL(/piedavajumi\/[0-9a-f-]{36}/);
    check("datorā poga rindā atver piedāvājumu", true);
    await page.goBack();
    await rows.first().waitFor();
  }
  await rows.first().locator("a").first().click();
  await page.waitForURL(/piedavajumi\/[0-9a-f-]{36}/);
  await page.goBack();
  await rows.first().waitFor();
  check("rinda atver, «atpakaļ» uz sarakstu", (await rows.count()) === all - 1);
}

async function autoparks() {
  const url = `${base}/admin/iriss/autoparks-v2`;
  await page.goto(url);
  await rows.first().waitFor();
  await page.waitForTimeout(700);
  const all = await rows.count();
  await noScroll("autoparks");
  await small("autoparks");
  // Katrs platums ņem savu auto, lai pārbaudes var iet paralēli.
  const row = rows.nth({ 320: 3, 390: 6, 1280: 9 }[w] ?? 12);
  const carId = await row.getAttribute("data-photo-row");
  const mine = page.locator(`[data-photo-row="${carId}"]`);
  const status = async () => (await json("/api/admin/iriss-autoparks-v2/pamatdati", "cars")).find((c) => c.id === carId)?.status;
  if (phone) {
    await menu(mine);
    await page.locator('[data-ios-row="statuss-prep_waiting"]').click();
    await page.waitForTimeout(200);
    await page.locator('[data-ios-row="statuss-in_service"]').click();
    await page.waitForTimeout(900);
    await back();
  } else {
    await mine.locator("select").selectOption("prep_waiting");
    await page.waitForTimeout(700);
    await mine.locator("select").selectOption("in_service");
    await page.waitForTimeout(900);
  }
  check("statuss saglabāts serverī un rindā", (await status()) === "in_service" && (phone ? (await mine.innerText()).includes("Servisā") : (await mine.locator("select").inputValue()) === "in_service"), await status());
  await page.getByRole("button", { name: /^Servisā/ }).click();
  check("statusa čips filtrē", (await rows.count()) < all && (await mine.count()) === 1);
  await page.getByRole("button", { name: /^Visi/ }).click();
  await page.getByRole("button", { name: "Filtri un kārtošana" }).click();
  await page.locator('[data-ios-row="ipasnieks-DZA"]').click();
  await page.locator('[data-ios-row="kartot-make"]').click();
  await back();
  const first = await rows.first().innerText();
  check("īpašnieks un kārtošana", (await rows.count()) < all && first.includes("BMW") && (await page.getByText(/^Dzintarzeme · \d+ auto/).count()) === 1, first);
  await page.getByRole("searchbox").fill("neesoss");
  await page.getByRole("button", { name: "Notīrīt filtrus" }).click();
  check("notīrīt filtrus", (await rows.count()) >= all);
  await page.getByRole("button", { name: "Jauns auto" }).click();
  await page.getByRole("button", { name: "Saglabāt" }).click();
  await page.getByText("Ievadi marku, modeli vai VIN").waitFor();
  check("tukšu auto nesaglabā", true);
  check("ievade vismaz 16 px", await page.getByLabel("Marka", { exact: true }).evaluate((e) => parseFloat(getComputedStyle(e).fontSize) >= 16));
  await page.getByLabel("Marka", { exact: true }).fill("Paraugs");
  await page.getByLabel("Modelis", { exact: true }).fill(`Tests ${w}`);
  await page.getByRole("button", { name: "Saglabāt" }).click();
  await page.waitForURL(/autoparks-v2\/ap-/);
  check("jauns auto atver kabinetu", true);
}

async function logistika() {
  await page.goto(`${base}/admin/iriss/logistika`);
  const cars = page.locator(".iriss-log-cargo-row");
  await cars.first().waitFor();
  await page.waitForTimeout(700);
  await noScroll("loģistika");
  if (!phone) return check("datorā karte un kravu plāns kā bija", (await page.locator(".iriss-log-desk .iriss-log-head").isVisible()) && !(await page.locator(".iriss-log-phone-head").isVisible()));
  await small("loģistika");
  const n = await cars.count();
  await page.getByRole("button", { name: /^Termiņš/ }).click();
  await page.waitForTimeout(300);
  check("čips «Termiņš» filtrē", (await cars.count()) < n);
  await page.getByRole("button", { name: /^Vietas/ }).click();
  await page.getByPlaceholder("Punkts, pilsēta").waitFor();
  await page.getByRole("button", { name: /^Iestatījumi/ }).click();
  await page.getByText("Izsoļu avoti").waitFor();
  await page.getByRole("button", { name: /^Visi auto/ }).click();
  await cars.first().waitFor();
  check("sadaļas čipos un atpakaļ", (await cars.count()) === n);
  await page.locator(".iriss-log-phone-head").getByRole("button", { name: "Vairāk" }).click();
  await page.getByRole("switch", { name: "Nosaukumi kartē" }).click();
  check("slēdzis «Nosaukumi»", (await page.getByRole("switch", { name: "Nosaukumi kartē" }).getAttribute("aria-checked")) === "true");
  await back();
  await page.getByRole("button", { name: "Kārtot" }).click();
  const title = (await cars.last().locator(".iriss-log-cargo-title").innerText()).trim();
  await cars.last().getByRole("button", { name: "Pārvietot uz kravu" }).click();
  await page.getByRole("menuitem", { name: "Aiznākošā krava", exact: true }).click();
  await page.getByRole("button", { name: "Atsaukt", exact: true }).waitFor();
  check("pārvietots uz kravu", (await page.locator("section", { hasText: "Aiznākošā krava" }).last().innerText()).includes(title));
  await page.getByRole("button", { name: "Atsaukt", exact: true }).click();
  await page.waitForTimeout(500);
  await page.getByRole("button", { name: "Gatavs" }).click();
  await cars.last().locator(".iriss-log-cargo-title").click();
  await page.getByRole("button", { name: "Aizvērt kabinetu" }).click();
  await cars.first().waitFor();
  check("rinda atver auto kabinetu un aizver", (await cars.count()) === n);
}

for (const step of [piedavajumi, autoparks, logistika]) {
  try {
    await step();
  } catch (e) {
    check(step.name, false, e.message.slice(0, 500));
    await page.screenshot({ path: `${dir}/kluda-${step.name}-${w}.png` });
  }
}
await browser.close();
console.log(bad ? `Kļūdas: ${bad}` : `${w}: viss labi`);
process.exit(bad ? 1 : 0);
