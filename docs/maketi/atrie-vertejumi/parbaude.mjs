/** Maketa pārbaude: node docs/maketi/atrie-vertejumi/parbaude.mjs (vajag playwright). Neko nesūta un tīklu nelieto. */
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import fs from "node:fs";
const { chromium } = createRequire(import.meta.url)("playwright");
const file = fileURLToPath(new URL("./index.html", import.meta.url));
const url = pathToFileURL(file).href;
let bad = 0;
const ok = (c, t) => { if (!c) { bad++; console.log("KĻŪDA", t); } };
ok(!/[\u2013\u2014]/.test(fs.readFileSync(file, "utf8")), "garā defise");
const VIEWS = ["saraksts", "v/skoda", "v/ford", "v/bmw", "v/volvo", "v/golf", "v/audi", "v/toyota", "v/opel", "v/skoda/avoti", "v/volvo/avoti", "b/rindas"];
const browser = await chromium.launch({ executablePath: process.env.E2E_CHROMIUM_PATH || undefined });
const measure = {};

const audit = (page, name) => page.evaluate((name) => {
  const out = [], vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && !e.closest("[inert]"); };
  if (document.documentElement.scrollWidth > innerWidth) out.push(`${name}: sāniska ritināšana ${document.documentElement.scrollWidth}`);
  for (const e of document.querySelectorAll("button,a,input,textarea,select")) {
    if (!vis(e)) continue;
    const box = (e.closest("label") || e).getBoundingClientRect(), t = (e.getAttribute("aria-label") || e.textContent).trim().slice(0, 30);
    if (box.height < 43.9 || box.width < 43.9) out.push(`${name}: ${t} ${Math.round(box.width)}x${Math.round(box.height)}`);
    if (/INPUT|TEXTAREA|SELECT/.test(e.tagName) && parseFloat(getComputedStyle(e).fontSize) < 16) out.push(`${name}: lauks < 16 px`);
  }
  for (const e of document.querySelectorAll("#app *, #over *")) {
    if (!vis(e)) continue;
    const s = getComputedStyle(e);
    if (s.position === "sticky") out.push(`${name}: sticky`);
    if (parseFloat(s.borderLeftWidth) > 2 && !e.matches(".sp")) out.push(`${name}: bieza kreisā mala`);
    const c = s.color.match(/\d+/g).map(Number);
    if (Math.max(...c.slice(0, 3)) - Math.min(...c.slice(0, 3)) > 12) out.push(`${name}: krāsains teksts ${e.textContent.slice(0, 20)}`);
  }
  return out;
}, name);

async function run(w, h, scheme) {
  const phone = w < 1024;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: phone, hasTouch: phone, colorScheme: scheme });
  const page = await ctx.newPage(), tag = `${w} ${scheme}`;
  page.on("pageerror", (e) => ok(false, `${tag}: ${e.message}`));
  page.on("request", (r) => ok(/^(file|data):/.test(r.url()), `${tag}: tīkls ${r.url()}`));
  const go = async (v) => { await page.goto("about:blank"); await page.goto(`${url}?tirs=1#/${v}`); };
  const click = (s) => page.locator(s).locator("visible=true").first().click();
  for (const v of VIEWS) {
    await go(v);
    for (const m of await audit(page, `${tag} ${v}`)) ok(false, m);
  }
  // Katra lapa no apakšas: atver, pārbauda, aizver ar Escape.
  for (const [v, acts] of [["saraksts", ["rinda", "lvairak"]], ["v/skoda", ["vairak", "km", "siged", "sigjauns", "teikumi", "pied", "sutit"]], ["v/skoda/avoti", ["avots", "tuksie", "arhivs", "vinj", "auto", "probl", "klients", "foto", "eksports", "vest", "autom"]]]) {
    await go(v);
    for (const a of acts) {
      await click(`#app [data-a="${a}"]`);
      ok(await page.locator("[role=dialog]").isVisible(), `${tag}: ${a} neatveras`);
      for (const m of await audit(page, `${tag} lapa ${a}`)) ok(false, m);
      await page.keyboard.press("Escape");
      ok(!(await page.locator("[role=dialog]").count()), `${tag}: ${a} neaizveras`);
    }
  }
  // Ceļš no saraksta līdz nosūtītai atbildei.
  await go("saraksts");
  let clicks = 0;
  const step = async (s) => { clicks++; await click(s); };
  await step('.ord a[href="#/v/skoda"]');
  await page.waitForSelector("#txt");
  measure[tag] = await page.evaluate(() => {
    const y = (s) => { const e = [...document.querySelectorAll(s)].find((x) => x.getBoundingClientRect().height); return e && Math.round(e.getBoundingClientRect().top); };
    const t = document.querySelector("#txt").getBoundingClientRect(), bar = [...document.querySelectorAll(".bar,.act")].find((x) => x.getBoundingClientRect().height).getBoundingClientRect();
    return { nobraukums: y(".km"), signāli: y(".sig"), atbilde: Math.round(t.top), atbildesBeigas: Math.round(t.bottom), poga: Math.round(bar.top), lapa: document.documentElement.scrollHeight };
  });
  await step('[data-a="sutit"]');
  const text = await page.locator("[role=dialog] .quote").innerText();
  const own = text.replace(/https:\S+/, "");
  ok(!/\d/.test(own), `${tag}: ciparu klienta tekstā nedrīkst būt: ${own.match(/.{0,15}\d.{0,15}/)?.[0]}`);
  ok(!/csdd|ltab|autodna|carfax|carvertical|nepirk|pērciet|ekspert/i.test(own), `${tag}: aizliegts vārds klienta tekstā`);
  await step('[data-a="nosutit"]');
  measure[tag].klikšķi = clicks;
  ok(/Atbildēts/.test(await page.locator(".top").innerText()), `${tag}: nav atbildēts`);
  await click('[data-a="nakamais"]');
  ok(await page.locator("h1", { hasText: "Volkswagen Golf" }).waitFor({ timeout: 3000 }).then(() => true, () => false), `${tag}: nākamais`);
  // Aizsargi: km, datums, avots, verdikts, termiņš bloķē sūtīšanu.
  await go("v/skoda");
  for (const s of ["Nobraukums 142 600 km.", "Negadījums 08.02.2024.", "Pēc CSDD datiem.", "Labāk nepirkt.", "Atbildēsim 24 h laikā."]) {
    await page.fill("#txt", s);
    ok(await page.locator('[data-a="sutit"]').locator("visible=true").isDisabled(), `${tag}: netika bloķēts «${s}»`);
  }
  await page.fill("#txt", "Mans teksts bez skaitļiem.");
  await click('[data-a="gen"]');
  await page.waitForSelector(".toast button");
  ok(!/Mans teksts/.test(await page.inputValue("#txt")), `${tag}: Ģenerēt`);
  await page.click(".toast button");
  ok(/Mans teksts/.test(await page.inputValue("#txt")), `${tag}: Atsaukt`);
  // Signāls maina tekstu, kamēr tas nav labots ar roku.
  await go("v/skoda");
  const before = await page.inputValue("#txt");
  await click('[data-a="sig"][data-v="neg"]');
  ok(before !== (await page.inputValue("#txt")), `${tag}: signāls nemaina tekstu`);
  // Neielasīti dati, WhatsApp, 2B.
  await go("v/bmw");
  ok(await page.locator('[data-a="sutit"]').locator("visible=true").isDisabled(), `${tag}: ielasās, bet var sūtīt`);
  await go("v/ford");
  await click('[data-a="sutit"]'); await click('[data-v="WhatsApp"]'); await click('[data-a="waopen"]'); await click('[data-a="nosutit"]');
  ok(/WhatsApp/.test(await page.locator("main").innerText()), `${tag}: WhatsApp`);
  await go("b/uzreiz");
  await click('[data-a="sutit"]'); await page.click(".toast button");
  ok(/Gaida/.test(await page.locator(".top").innerText()), `${tag}: 2B atsaukt`);
  for (const v of ["pirms/saraksts", "pirms/lapa"]) { await go(v); ok(await page.locator(".pirms img").evaluate((i) => i.decode().then(() => i.naturalWidth > 300)), `${tag}: ${v}`); }
  await ctx.close();
}
await Promise.all([[320, 700], [390, 844], [1280, 900]].flatMap(([w, h]) => ["light", "dark"].map((s) => run(w, h, s))));
await browser.close();
console.table(measure);
console.log(bad ? `Kļūdas: ${bad}` : "Viss kārtībā");
process.exit(bad ? 1 : 0);
