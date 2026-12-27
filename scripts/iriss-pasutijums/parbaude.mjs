/**
 * IRISS pasūtījuma lapas klikšķu pārbaude pret serve.mjs (izdomāti dati): kartītes, atpakaļ, ritinājums, saglabāšana, jauns pasūtījums.
 *   node scripts/iriss-pasutijums/parbaude.mjs <bāze> <mape ar .state.json no capture.mjs>
 */
import { createRequire } from "node:module";
import { ORDER, id } from "./seed.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");

const [base, dir] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: process.env.E2E_CHROMIUM_PATH || undefined });
let bad = 0;
const check = (name, ok, extra = "") => {
  if (!ok) bad += 1;
  console.log(ok ? "labi " : "SLIKTI", name, ok ? "" : extra);
};
/** Telefona «atpakaļ»; cilvēks nekad nav ātrāks par vēstures ierakstu (setTimeout 0), robots ir. */
async function back(page) {
  await page.waitForFunction(() => (history.state?.iosDepth ?? 0) > 0);
  await page.goBack();
}
async function open(phone) {
  const ctx = await browser.newContext({ storageState: `${dir}/.state.json`, extraHTTPHeaders: { origin: base }, viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 800 }, isMobile: phone, hasTouch: phone, locale: "lv-LV" });
  await ctx.route((u) => !["localhost", "127.0.0.1"].includes(u.hostname), (r) => r.abort());
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  page.on("pageerror", (e) => check("lapas kļūda", false, e.message));
  const get = async (id) => (await (await ctx.request.get(`${base}/api/admin/iriss-pasutijumi/${id}`)).json()).record;
  const goto = async (id) => {
    await page.goto(`${base}/admin/iriss/pasutijumi/${id}`);
    await page.locator('[data-ios-row="line-auto"]').first().waitFor();
    await page.waitForTimeout(700);
  };
  const saved = () => page.locator('[data-save-kind="saved"]').first().waitFor();
  return { ctx, page, get, goto, saved };
}

async function telefons() {
  const { ctx, page, get, goto, saved } = await open(true);
  await goto(ORDER.pilns);
  for (const id of ["auto", "tech", "needs", "condition", "client", "budget", "advance", "total", "notes"]) {
    const tile = page.locator(`[data-ios-row="line-${id}"]`);
    await tile.evaluate((e) => e.scrollIntoView({ block: "center", behavior: "instant" }));
    const y = await page.evaluate(() => Math.round(scrollY));
    await tile.click();
    await page.locator("[data-order-section]").waitFor();
    await back(page);
    await page.locator('[data-ios-row="line-auto"]').first().waitFor();
    await page.waitForTimeout(120);
    const after = await page.evaluate(() => scrollY);
    check(`rinda ${id}: atpakaļ tajā pašā vietā`, Math.abs(after - y) < 3, `${y} -> ${after}`);
  }
  await page.locator('[data-ios-row="trukst"]').click();
  await page.getByRole("button", { name: "Sēdvietas", exact: true }).click();
  await page.locator("[data-order-section]").waitFor();
  await page.waitForTimeout(400);
  check("«Trūkst» aizved līdz laukam", await page.locator('[data-field="seats"]').evaluate((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }));
  await page.getByLabel("Sēdvietas no").fill("5");
  await page.getByLabel("Sēdvietas līdz").fill("7");
  await page.getByRole("button", { name: "Atpakaļ: Pasūtījums" }).click();
  await page.waitForTimeout(150);
  check("tikko ierakstītais uzreiz rindā", (await page.locator('[data-ios-row="line-tech"]').innerText()).replace(/\u2060/g, "").includes("5-7"));
  await page.locator('[data-ios-row="line-notes"]').click();
  await page.getByLabel("Redzamas līgumā").fill("Teksts pirms atpakaļ");
  await back(page);
  await page.locator('[data-ios-row="line-notes"]').click();
  check("nesaglabāts teksts nepazūd", (await page.getByLabel("Redzamas līgumā").inputValue()) === "Teksts pirms atpakaļ");
  await back(page);
  await page.waitForTimeout(1800);
  await saved();
  let r = await get(ORDER.pilns);
  check("serverī saglabāts", r.seatCount === "5-7" && r.notes === "Teksts pirms atpakaļ", JSON.stringify([r.seatCount, r.notes]));
  check("pārējie lauki neskarti", r.brandModel === "VW Sharan" && r.advance.amount === "200" && r.offers.length === 1 && r.communicationEvents.length === 1 && r.agentNotes === "Zvanīt pēc 17.");

  await page.getByRole("button", { name: "Rezervēts", exact: true }).click();
  check("posms Rezervēts", (await page.locator('[aria-current="step"]').innerText()) === "Rezervēts");
  await page.getByRole("button", { name: "Vairāk", exact: true }).click();
  await page.getByRole("button", { name: "Atzīmēt kā neaktīvu" }).click();
  await page.getByText("Neaktīvs", { exact: true }).first().waitFor();
  check("neaktīvam nav «Trūkst»", (await page.getByText("Trūkst").count()) === 0);
  await page.getByRole("button", { name: "Meklējam", exact: true }).click();
  await page.getByRole("switch", { name: "Meklēt jaunus sludinājumus" }).click();
  await page.waitForTimeout(1800);
  await saved();
  r = await get(ORDER.pilns);
  check("posmi un slēdzis saglabāti", r.listStatus === "active" && r.searchOverride === "off" && r.statusHistory.length === 3, JSON.stringify([r.listStatus, r.searchOverride, r.statusHistory?.length]));

  await page.locator('[data-ios-row="search"]').click();
  await page.getByRole("heading", { name: "Sludinājumi" }).waitFor();
  const rows = page.locator("[data-listing-row]");
  await rows.first().waitFor();
  check("sludinājumi redzami uzreiz", (await rows.count()) > 5);
  await rows.first().locator("button").first().click();
  await page.locator("[data-iriss-hit-card]").waitFor();
  await page.locator('[data-ios-row="statuss-interesants"]').click();
  check("sludinājuma lapā statuss un piedāvājums", (await page.getByRole("button", { name: "Sagatavot piedāvājumu" }).count()) === 1);
  await back(page);
  await page.getByRole("button", { name: "Filtri un ielāde" }).click();
  await page.locator('[data-ios-row="ielade"]').click();
  await page.getByText("Pēdējā ielāde").waitFor();
  await back(page);
  await page.getByRole("heading", { name: "Sludinājumi", exact: true }).waitFor();
  await back(page);
  await page.locator('[data-ios-row="documents"]').click();
  await page.locator('[data-ios-row="tame"]').locator("visible=true").first().click();
  await page.getByRole("button", { name: "Atpakaļ: Dokumenti un foto" }).waitFor();
  await back(page);
  await page.getByRole("heading", { name: "Dokumenti un foto" }).waitFor();
  await back(page);
  await page.locator('[data-ios-row="line-auto"]').first().waitFor();
  check("dokumenti -> tāme -> atpakaļ -> atpakaļ", page.url().endsWith(ORDER.pilns));

  await page.getByRole("button", { name: "Vairāk", exact: true }).click();
  await page.getByRole("button", { name: "Dzēst pasūtījumu" }).click();
  await page.getByText("Pārvietot pasūtījumu uz Miskasti?").waitFor();
  await page.getByRole("button", { name: "Atcelt" }).click();
  check("dzēšana prasa apstiprinājumu", (await get(ORDER.pilns)).deletedAt ? false : true);

  await goto(ORDER.miskaste);
  await page.getByRole("button", { name: "Atjaunot" }).click();
  await page.getByText("Atjaunots no miskastes.").waitFor();
  check("atjaunošana", !(await get(ORDER.miskaste)).deletedAt);

  // Raksta un uzreiz iziet no lapas: viens «atpakaļ» aizver sadaļu, saite aizved uz sarakstu, teksts tomēr saglabāts.
  await goto(ORDER.garais);
  await page.locator('[data-ios-row="line-client"]').click();
  await page.getByLabel("E-pasts").fill("atrais@example.test");
  await back(page);
  await page.locator('[data-ios-row="line-auto"]').first().waitFor();
  await page.getByRole("link", { name: "Atpakaļ: Pasūtījumi" }).click();
  await page.waitForURL(/pasutijumi$/);
  await page.waitForTimeout(1200);
  check("izejot uzreiz pēc rakstīšanas, nekas nepazūd", (await get(ORDER.garais)).email === "atrais@example.test");

  await goto(ORDER.dalejs);
  await ctx.setOffline(true);
  await page.locator('[data-ios-row="line-client"]').click();
  await page.getByLabel("Tālrunis").fill("20000009");
  await page.getByText("Nav interneta").first().waitFor();
  await back(page);
  await page.waitForTimeout(3500);
  await page.goBack();
  await page.getByText("Ir nesaglabātas izmaiņas.").waitFor();
  check("bez interneta «atpakaļ» brīdina", true);
  await page.getByRole("button", { name: "Atcelt" }).click();
  await ctx.setOffline(false);
  await page.waitForTimeout(2500);
  await saved();
  check("bez interneta - saglabā, kad tas atgriežas", (await get(ORDER.dalejs)).phone.includes("20000009"));
  await ctx.close();
}

/** Pasūtījumu saraksts: čipi, darbību lapa, posms, slēdzis, piespraušana, dzēšana, pavilkšana. */
async function saraksts(phone) {
  const { ctx, page, get } = await open(phone);
  const kur = phone ? "saraksts telefonā" : "saraksts datorā";
  const ID = phone ? id(17) : id(21);
  const row = page.locator(`[data-order-row="${ID}"]`);
  const menu = async () => { await row.getByRole("button", { name: /^Darbības/ }).click(); await page.locator("[data-ios-sheet]").waitFor(); };
  const label = (await get(ID)).brandModel;
  await page.goto(`${base}/admin/iriss/pasutijumi`);
  await row.waitFor();
  await page.waitForTimeout(900);
  await menu();
  check(`${kur}: zvans tikai telefonā, WhatsApp un kritēriji vienmēr`, (await page.locator('[data-ios-sheet] a[href^="tel:"]').count()) === (phone ? 1 : 0) && (await page.getByRole("link", { name: /WhatsApp/ }).count()) === 1 && (await page.getByText("2018-2021").count()) > 0);
  await page.getByRole("switch", { name: "Meklēt jaunus sludinājumus" }).click();
  await page.waitForTimeout(900);
  await page.locator('[data-ios-row="posms-reserved"]').click();
  await page.waitForTimeout(1200);
  check(`${kur}: posms saglabāts un redzams rindā`, (await get(ID)).listStatus === "reserved" && (await row.innerText()).includes("Rezervēts"));
  await page.getByRole("button", { name: /^Rezervēts/ }).click();
  check(`${kur}: čips atstāj tikai vienu posmu`, (await page.locator("[data-order-row]").count()) < 6 && (await row.count()) === 1);
  await menu();
  await page.getByRole("button", { name: "Piespraust", exact: true }).click();
  await page.getByText("Piespraustie").waitFor();
  await page.waitForTimeout(700);
  check(`${kur}: piesprausts`, Boolean((await get(ID)).pinnedAt));
  await page.getByRole("searchbox").fill(label.slice(0, 7));
  await page.waitForTimeout(300);
  check(`${kur}: meklēšana`, (await page.locator("[data-order-row]").count()) === 1);
  await page.getByRole("searchbox").fill("");
  if (phone) {
    const box = await row.boundingBox();
    const cdp = await ctx.newCDPSession(page);
    const at = (x) => [{ x, y: box.y + 30 }];
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: at(250) });
    for (let x = 240; x >= 60; x -= 20) { await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: at(x) }); await page.waitForTimeout(16); }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await page.waitForTimeout(600);
    check(`${kur}: pavelkot redzams Noņemt un Dzēst, lapa neatveras`, page.url().endsWith("/pasutijumi") && (await row.getByRole("button", { name: "Dzēst" }).isVisible()));
    await row.getByRole("button", { name: "Dzēst" }).click();
  } else {
    await menu();
    await page.getByRole("button", { name: "Dzēst", exact: true }).click();
  }
  await page.getByRole("button", { name: "Pārvietot uz miskasti" }).click();
  await page.waitForTimeout(900);
  check(`${kur}: dzēsts uz miskasti`, Boolean((await get(ID)).deletedAt));
  await page.getByRole("button", { name: /^Miskaste/ }).click();
  await menu();
  await page.getByRole("button", { name: "Atjaunot", exact: true }).click();
  await page.waitForTimeout(900);
  check(`${kur}: atjaunots`, !(await get(ID)).deletedAt);
  await page.getByRole("button", { name: /^Visi/ }).click();
  await row.locator("a").first().click();
  await page.waitForURL(new RegExp(ID));
  check(`${kur}: rinda atver pasūtījumu`, true);
  await ctx.close();
}

/** Kopējā sludinājumu lapa: rinda atver auto, bultas, slēpšana ar atsaukšanu, filtri. */
async function sludinajumi(phone) {
  const { ctx, page } = await open(phone);
  const kur = phone ? "sludinājumi telefonā" : "sludinājumi datorā";
  await page.goto(`${base}/admin/iriss/sludinajumi`);
  const rows = page.locator("[data-listing-row]");
  await rows.first().waitFor();
  await page.waitForTimeout(900);
  const n = await rows.count();
  await rows.first().locator("button").first().click();
  await page.getByRole("button", { name: "Nākamais auto" }).click();
  await page.getByText(`2 / ${n}`).waitFor();
  check(`${kur}: auto logā VIN, radars un piedāvājums`, (await page.getByRole("button", { name: "Kopēt VIN" }).count()) === 1 && (await page.getByRole("button", { name: "Izveidot radaru" }).count()) === 1 && (await page.getByRole("button", { name: "Izveidot piedāvājumu" }).count()) === 1);
  await page.goBack();
  await page.waitForTimeout(500);
  check(`${kur}: atpakaļ aizver logu`, (await page.getByRole("dialog").count()) === 0);
  if (!phone) {
    await rows.first().getByRole("button", { name: "Neder" }).click();
    await page.getByText("Paslēpts").waitFor();
    check(`${kur}: paslēpts`, (await rows.count()) === n - 1);
    await page.getByRole("button", { name: "Atsaukt" }).click();
    await page.waitForTimeout(300);
    check(`${kur}: atsaukts`, (await rows.count()) === n);
  }
  await page.getByRole("button", { name: /^Filtri/ }).click();
  await page.getByLabel("Līdz, €").fill("20000");
  await page.getByLabel("Līdz, €").press("Enter");
  await page.waitForTimeout(900);
  await page.getByRole("button", { name: /^Rādīt \d+ auto/ }).click();
  await page.waitForTimeout(400);
  const less = await rows.count();
  check(`${kur}: cenas filtrs`, less > 0 && less < n, `${less} no ${n}`);
  await page.getByRole("button", { name: "Vairāk", exact: true }).first().click();
  await page.getByRole("button", { name: /^Avotu statuss/ }).click();
  await page.getByRole("dialog", { name: "Avotu statuss" }).waitFor();
  check(`${kur}: avotu statuss`, true);

  // Pasūtījuma sludinājumi: saglabātais pāriet savā čipā, «Neder» - savā.
  await page.goto(`${base}/admin/iriss/pasutijumi/${id(phone ? 10 : 11)}?room=search`);
  await rows.first().waitFor();
  await page.waitForTimeout(700);
  const all = await rows.count();
  await rows.first().locator("button").first().click();
  await page.locator("[data-iriss-hit-card]").getByRole("button", { name: "Saglabāt", exact: true }).click();
  await page.getByRole("button", { name: "Aizvērt", exact: true }).click();
  await page.getByRole("button", { name: /^Saglabāti/ }).click();
  check(`${kur}: saglabātais ir savā čipā`, (await rows.count()) === 1);
  await rows.first().locator("button").first().click();
  await page.locator("[data-iriss-hit-card]").getByRole("button", { name: "Neder", exact: true }).click();
  await page.waitForTimeout(500);
  await page.getByRole("button", { name: /^Neder/ }).first().click();
  check(`${kur}: «Neder» ir savā čipā`, (await rows.count()) === 1);
  await rows.first().locator("button").first().click();
  await page.getByRole("button", { name: "Rādīt atkal", exact: true }).last().click();
  await page.waitForTimeout(500);
  await page.getByRole("button", { name: /^Saglabāti/ }).click();
  await rows.first().locator("button").first().click();
  await page.getByRole("button", { name: "Noņemt no saglabātajiem", exact: true }).last().click();
  await page.getByRole("button", { name: "Aizvērt", exact: true }).click();
  await page.getByRole("button", { name: /^Jauni/ }).click();
  check(`${kur}: atgriezts «Jauni»`, (await rows.count()) === all, `${await rows.count()} no ${all}`);
  await ctx.close();
}

async function jauns(phone) {
  const { ctx, page, get } = await open(phone);
  const kur = phone ? "telefons" : "dators";
  await page.goto(`${base}/admin/iriss/pasutijumi/new`);
  await page.waitForTimeout(700);
  await page.getByLabel("Vārds, uzvārds").click();
  // Lēna rakstīšana ar pauzi: pa vidu notiek automātiskā izveide un pāreja uz [id] lapu.
  await page.keyboard.type("Anna", { delay: 40 });
  await page.waitForURL(/jauns=1/);
  await page.waitForTimeout(700);
  await page.keyboard.type(" Izdomāta", { delay: 60 });
  check(`${kur}: rakstīšana turpinās pēc izveides`, (await page.getByLabel("Vārds, uzvārds").inputValue()) === "Anna Izdomāta", await page.getByLabel("Vārds, uzvārds").inputValue());
  check(`${kur}: paliek ātrā forma bez «Trūkst»`, (await page.getByRole("heading", { name: "Jauns pasūtījums" }).count()) === 1 && (await page.getByText("Trūkst").count()) === 0);
  await page.getByLabel("Tālrunis").fill("+37120000008");
  await page.getByLabel("Marka un modelis").fill("Audi A6");
  await page.getByLabel("Gads no").fill("2016");
  await page.getByLabel("Cena līdz").fill("15000");
  await page.getByRole("button", { name: "Dīzelis" }).click();
  await page.getByRole("button", { name: "Prasības un krāsas" }).click();
  await page.getByLabel("Nevēlamās krāsas").fill("Balta");
  await page.getByRole("button", { name: "Gatavs" }).last().click();
  await page.locator('[data-ios-row="line-auto"]').first().waitFor();
  const newId = new URL(page.url()).pathname.split("/").pop();
  const r = await get(newId);
  check(`${kur}: jaunais pasūtījums saglabāts`, r.brandModel === "Audi A6" && r.clientLastName === "Izdomāta" && r.productionYears === "no 2016" && r.engineType === "Dīzelis" && r.nonPreferredColors === "Balta", JSON.stringify([r.brandModel, r.clientLastName, r.productionYears, r.engineType, r.nonPreferredColors]));
  check(`${kur}: pārskats bez ?jauns`, !page.url().includes("jauns"));
  await ctx.request.delete(`${base}/api/admin/iriss-pasutijumi/${newId}`);

  await page.goto(`${base}/admin/iriss/pasutijumi/new`);
  await page.waitForTimeout(700);
  await page.getByRole("button", { name: "Izveidot pasūtījumu" }).click();
  check(`${kur}: tukšu neizveido`, page.url().endsWith("/new"));
  await page.getByLabel("Marka un modelis").fill("BMW X5");
  await page.getByRole("button", { name: "Izveidot pasūtījumu" }).click();
  await page.locator('[data-ios-row="line-auto"]').first().waitFor();
  check(`${kur}: «Izveidot pasūtījumu» uzreiz atver pārskatu`, !page.url().includes("jauns"), page.url());
  await ctx.request.delete(`${base}/api/admin/iriss-pasutijumi/${new URL(page.url()).pathname.split("/").pop()}`);
  await ctx.close();
}

async function dators() {
  const { ctx, page, get, goto, saved } = await open(false);
  await goto(ORDER.rezervets);
  await page.locator('[data-ios-row="trukst"]').click();
  await page.getByRole("button", { name: "Piezīmes", exact: true }).click();
  await page.waitForTimeout(300);
  check("dators: panelis blakus, kursors laukā", await page.getByLabel("Redzamas līgumā").evaluate((e) => e === document.activeElement && e.getBoundingClientRect().top < innerHeight));
  await page.keyboard.type("No datora");
  check("dators: rinda mainās uzreiz", (await page.locator('[data-ios-row="line-notes"]').innerText()).includes("No datora"));
  await page.locator('[data-ios-row="line-total"]').click();
  await page.getByLabel("Automašīnas cena, €").fill("8000");
  check("dators: rinda «Kopā klientam» pārrēķināta", (await page.locator('[data-ios-row="line-total"]').innerText()).replace(/\s/g, "").includes("9439,90€"), await page.locator('[data-ios-row="line-total"]').innerText());
  await page.waitForTimeout(1800);
  await saved();
  const r = await get(ORDER.rezervets);
  check("dators: saglabāts", r.notes === "No datora" && r.dzintarzemeTameDraft.tameAutoPriceStr === "8000");
  await page.evaluate(() => scrollTo(0, 200));
  const y = await page.evaluate(() => scrollY);
  await page.locator('[data-ios-row="communication"]').click();
  await page.getByRole("tab", { name: /^Dokumenti/ }).click();
  await page.getByRole("button", { name: "Atpakaļ: Pasūtījums" }).click();
  await page.waitForTimeout(150);
  check("dators: atpakaļ tajā pašā vietā", Math.abs((await page.evaluate(() => scrollY)) - y) < 3);
  await ctx.close();
}

// Divos piegājienos: astoņi pārlūki reizē lapas atdzīvina lēnāk, nekā skripts spiež.
const res = [
  ...(await Promise.allSettled([telefons(), jauns(true), saraksts(true), sludinajumi(true)])),
  ...(await Promise.allSettled([dators(), jauns(false), saraksts(false), sludinajumi(false)])),
];
for (const x of res) if (x.status === "rejected") check("scenārijs", false, String(x.reason).slice(0, 400));
await browser.close();
console.log(bad ? `SLIKTI: ${bad}` : "Viss labi");
process.exit(bad ? 1 : 0);
