import type { Page } from "@playwright/test";
import { test, expect, fake, mailText, ADMIN_STATE } from "./support/fixtures";
import { LISTING_PEEK_COMMENT_CLOSER, listingPeekPhraseById } from "../lib/listing-peek-comment-presets";
import { QE, QE_ORDER, quickEvalOrder, seedQuickEvals } from "./support/quick-evals";

test.use({ storageState: ADMIN_STATE, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

const url = (id: string) => `/admin/atras-vertesanas/${id}`;
const answer = (page: Page) => page.getByRole("textbox", { name: "Atbilde klientam" });
const btn = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).locator("visible=true").first();
const row = (page: Page, id: string) => page.locator(`[data-ios-row="${id}"]`).locator("visible=true").first();
const sheet = (page: Page, title: string) => page.getByRole("dialog", { name: title });
const saved = (page: Page, part: string) => page.waitForResponse((r) => r.url().includes("/api/admin/quick-evals") && r.ok() && (r.request().postData() ?? "").includes(part));

test.beforeEach(async () => {
  await fake.seedPaidSession(quickEvalOrder());
  seedQuickEvals();
  // Pieteikumu saraksta lasīšanas kešs serverī ir 3 s.
  await new Promise((r) => setTimeout(r, 3100));
});

test("saraksts: grupas, čipi, meklēšana un noraidīšana ar atsaukšanu", async ({ page }) => {
  await page.goto("/admin/dashboard");
  // «Ātrie» ir cilne pie esošajiem pasūtījumu saraksta filtriem (vecais saraksts, bez iOS slāņa); skaitlis atnāk pēc hidratācijas.
  await page.getByRole("button", { name: /^Ātrie\s*6/ }).click();
  await expect(page).toHaveURL(/atras-vertesanas/);
  const group = page.locator('[data-qe-group="Var atbildēt"] li');
  await expect(group).toHaveCount(5);
  await expect(group.first()).toContainText("Škoda Octavia");
  await expect(page.locator('[data-qe-group="Dati ielasās"] li')).toHaveCount(1);

  await page.getByRole("button", { name: "Darbības: Ford Focus" }).click();
  await row(page, "noraidit").click();
  await expect(group).toHaveCount(4);
  await page.getByRole("button", { name: "Atsaukt" }).click();
  await expect(group).toHaveCount(5);

  await page.getByRole("button", { name: /^Atbildēti/ }).click();
  await expect(page.locator(`[data-qe-row="${QE.bought}"]`)).toContainText("Nopirka AUDITU · WhatsApp");
  await expect(page.locator(`[data-qe-row="${QE.sent}"]`)).toContainText("Atbildēts · E-pasts");
  await page.getByRole("button", { name: /^Visi/ }).click();
  await page.getByRole("searchbox").fill("klients-3@");
  await expect(page.locator("[data-qe-row]")).toHaveCount(1);
});

test("signāli maina atbildi; ar roku labotu tekstu nemaina ne signāli, ne «Ģenerēt» bez jautājuma", async ({ page }) => {
  await page.goto(url(QE.ready));
  const before = await answer(page).inputValue();
  expect(before.length).toBeGreaterThan(40);
  const mileage = page.locator('[data-qe-signal="mileage_drop"]').getByRole("checkbox");
  await mileage.click();
  await expect(mileage).toHaveAttribute("aria-checked", "false");
  expect(await answer(page).inputValue()).not.toBe(before);
  await mileage.click();
  await expect(answer(page)).toHaveValue(before);

  const save = saved(page, "Mans teikums");
  await answer(page).fill("Mans teikums par šo auto.");
  await save;
  await mileage.click();
  await expect(answer(page)).toHaveValue("Mans teikums par šo auto.");

  await btn(page, "Ģenerēt").click();
  await expect(sheet(page, "Aizstāt tavu tekstu?")).toContainText("Mans teikums par šo auto.");
  await page.getByRole("button", { name: "Atcelt" }).click();
  await expect(answer(page)).toHaveValue("Mans teikums par šo auto.");
  // Lapas aizvēršana veic «atpakaļ» pārlūka vēsturē; pārlāde tai pa vidu dod ERR_ABORTED.
  await expect(sheet(page, "Aizstāt tavu tekstu?")).toBeHidden();
  await page.waitForTimeout(400);
  await page.reload();
  await expect(answer(page)).toHaveValue("Mans teikums par šo auto.");

  await btn(page, "Ģenerēt").click();
  await page.getByRole("button", { name: "Aizstāt" }).click();
  await expect(answer(page)).not.toHaveValue("Mans teikums par šo auto.");
  await page.getByRole("button", { name: "Atsaukt" }).click();
  await expect(answer(page)).toHaveValue("Mans teikums par šo auto.");
});

test("rakstīts, kamēr ģenerē: teksts paliek", async ({ page }) => {
  await page.route("**/api/admin/quick-evals", async (route) => {
    if (!(route.request().postData() ?? "").includes("summary_comment_ai")) return route.continue();
    await new Promise((r) => setTimeout(r, 900));
    await route.fulfill({ json: { ok: true, text: "Ģenerēts teksts klientam.", source: "ai" } });
  });
  await page.goto(url(QE.plain));
  await btn(page, "Ģenerēt").click();
  await answer(page).fill("Rakstu pats, kamēr gaidu.");
  await expect(page.locator("[data-qe-toast]")).toContainText("Tavs teksts paliek");
  await expect(answer(page)).toHaveValue("Rakstu pats, kamēr gaidu.");
  await page.getByRole("button", { name: "Ielikt" }).click();
  await expect(answer(page)).toHaveValue("Ģenerēts teksts klientam.");
});

test("«Teikumi»: ielikt kursora vietā, izņemt, meklēt, pielikt savu, labot un dzēst", async ({ page }) => {
  await page.goto(url(QE.empty)); // arī tad, kad datu nav
  await answer(page).fill("Pirmais. Otrais.");
  await answer(page).evaluate((el: HTMLTextAreaElement) => {
    el.focus();
    el.setSelectionRange(8, 8);
  });
  await btn(page, "Teikumi").click();
  const box = sheet(page, "Teikumi");
  await box.getByRole("button", { name: "Bojājumi" }).click();
  const phrase = box.locator('[data-qe-phrase="incidents-nav-redzams"] button').first();
  await phrase.click();
  await expect(answer(page)).toHaveValue(`Pirmais. ${listingPeekPhraseById("incidents-nav-redzams")} Otrais.`);
  await phrase.click();
  await expect(answer(page)).toHaveValue("Pirmais. Otrais.");

  await box.getByRole("searchbox").fill("octa");
  await expect(box.locator("[data-qe-phrase]")).toHaveCount(1);
  await box.getByRole("searchbox").fill("");

  await row(page, "pievienot-teikumu").click();
  const make = sheet(page, "Jauns teikums");
  await make.getByRole("button", { name: "Pārdevējs" }).click();
  await make.getByLabel("Nosaukums").fill("Tirgotājs");
  await make.getByLabel("Teksts").fill("Cena ir 5000 €.");
  await make.getByRole("button", { name: "Saglabāt" }).click();
  await expect(make.getByRole("alert")).toContainText("summa");
  await make.getByLabel("Teksts").fill("Pārdevējs ir auto tirgotājs.");
  await make.getByRole("button", { name: "Saglabāt" }).click();
  await box.getByRole("searchbox").fill("tirgotajs");
  await box.locator("[data-qe-phrase] button").first().click();
  await expect(answer(page)).toHaveValue(/Pārdevējs ir auto tirgotājs\./);
  await box.getByRole("button", { name: "Labot teikumu: Tirgotājs" }).click();
  await row(page, "dzest-teikumu").click();
  await expect(box.getByText("Nekas nav atrasts")).toBeVisible();
  // Telefona atpakaļ: no labošanas uz teikumiem, no teikumiem uz vērtējumu.
  await box.getByRole("searchbox").fill("");
  await box.getByRole("button", { name: /^Labot teikumu/ }).first().click();
  await expect(sheet(page, "Labot teikumu")).toBeVisible();
  await page.goBack();
  await expect(box).toBeVisible();
  await page.goBack();
  await expect(box).toBeHidden();
  await expect(answer(page)).toBeVisible();
});

test("sūtīšana: priekšskats, viens e-pasts tikai pēc klikšķa, tad «Nākamais»", async ({ page }) => {
  await fake.reset();
  await page.goto(url(QE.ready));
  await answer(page).fill("Nobraukums 98 400 km, zvaniet 24 h laikā.");
  await expect(page.getByText("Tekstā: konkrēts nobraukums, solīts termiņš")).toBeVisible();
  await expect(btn(page, "Sūtīt")).toBeEnabled();

  await answer(page).fill("Vēsturē ir ieraksti, par kuriem vērts pajautāt pārdevējam.");
  await btn(page, "Sūtīt").click();
  const preview = page.locator('[data-qe-preview="email"]');
  await expect(preview).toContainText("Vēsturē ir ieraksti, par kuriem vērts pajautāt pārdevējam.");
  await expect(preview).toContainText(LISTING_PEEK_COMMENT_CLOSER);
  await expect(preview).toContainText(/Ar cieņu,\s*PROVIN\.LV$/);
  expect(await fake.mails()).toHaveLength(0);
  const lines = (await preview.innerText()).split("\n").map((l) => l.trim()).filter(Boolean);

  await btn(page, "Sūtīt e-pastu").click();
  await expect(page.getByText(/^Nosūtīts /)).toBeVisible();
  const mails = await fake.mails();
  expect(mails).toHaveLength(1);
  expect(mails[0]!.to.join()).toContain("klients-1@example.test");
  expect(Buffer.from(mailText(mails[0]!), "latin1").toString("utf8") + mailText(mails[0]!)).toContain(lines[2]!);
  await btn(page, "Nākamais").click();
  await expect(page.getByRole("heading", { name: "Volkswagen Golf" })).toBeVisible();
});

test("WhatsApp: tas pats teksts, atzīmē tikai pēc operatora klikšķa", async ({ page }) => {
  // Ārējo lapu neatver - pārbauda tikai, ar kādu saiti to atvērtu.
  await page.addInitScript(() => {
    const w = window as unknown as { __opened: string[] };
    w.__opened = [];
    window.open = (u) => (w.__opened.push(String(u)), null);
  });
  await fake.reset();
  await page.goto(url(QE.plain));
  await btn(page, "Sūtīt").click();
  await page.getByRole("tab", { name: "WhatsApp" }).click();
  const text = await page.locator('[data-qe-preview="whatsapp"]').innerText();
  await btn(page, "Atvērt WhatsApp").click();
  const opened = await page.evaluate(() => (window as unknown as { __opened: string[] }).__opened);
  expect(opened).toHaveLength(1);
  expect(new URL(opened[0]!).searchParams.get("text")).toBe(text);
  await btn(page, "Atzīmēt kā atbildētu").click();
  await expect(page.getByText(/^Nosūtīts /)).toBeVisible();
  await page.reload();
  await expect(page.getByText("WhatsApp", { exact: true }).locator("visible=true").first()).toBeVisible();
  expect(await fake.mails()).toHaveLength(0);
});

test("stāvokļi: ielasās, nav datu, izņemts, nosūtīts, nopirka", async ({ page }) => {
  await page.goto(url(QE.loading));
  await expect(row(page, "ielasa")).toContainText("2 no 8");
  await expect(btn(page, "Ģenerēt")).toBeDisabled();
  await expect(btn(page, "Sūtīt")).toBeDisabled();
  await expect(btn(page, "Teikumi")).toBeEnabled();

  await page.goto(url(QE.empty));
  await expect(page.getByText("Nobraukuma rādījumu nav")).toBeVisible();
  await expect(row(page, "meginat")).toBeVisible();
  await expect(page.locator('[data-qe-signal="no_data"]')).toBeVisible();

  await page.goto(url(QE.removed));
  await expect(row(page, "iznemts")).toBeVisible();
  await expect(page.getByRole("tab", { name: /^Bez/ })).toHaveAttribute("aria-selected", "true");
  await expect(btn(page, "Teikumi")).toBeEnabled();

  await page.goto(url(QE.sent));
  await expect(page.locator("[data-qe-sent]")).toContainText("Šim modelim ir zināmi riski");
  await btn(page, "Sūtīt vēlreiz").click();
  await expect(answer(page)).toHaveValue(/Šim modelim ir zināmi riski/);

  await page.goto(url(QE.bought));
  await expect(row(page, "nopirkts")).toContainText("PROVIN AUDITS");
  await btn(page, "Atvērt pasūtījumu").click();
  await expect(page).toHaveURL(new RegExp(QE_ORDER));
});

test("viss vienā lapā: bloki redzami uzreiz, avots atveras pilnā lapā, telefona atpakaļ to aizver", async ({ page }) => {
  await page.goto(url(QE.ready));
  const panel = (title: string) => page.locator(`[data-ios-panel="${title}"]`).locator("visible=true").first();
  for (const [title, text] of [
    ["Klients", "Uzzināja"],
    ["Modeļa vājās vietas", "EGR vārsta"],
    ["Auto dati", "AI minējums CRMB"],
    ["Bez datiem", "Norvēģija"],
    ["Izsoļu foto", "Pārbaudīt"],
    ["Foto klientam", "0 no 6"],
    ["Pasūtījums", "Nav atbilstoša pasūtījuma"],
    ["Vēsture", "Pieteikums saņemts"],
  ] as const)
    await expect(panel(title)).toContainText(text);
  for (const [id, title, text] of [
    ["avots-csdd", "CSDD reģistrs", "Ielasīt vēlreiz"],
    ["avots-ltab", "LTAB · OCTA un zaudējumi", "Ir zaudējumi"],
    ["avots-autodna_precheck", "AutoDNA", "Atvērt avotu"],
    ["automatika", "Automātika", "Bezmaksas avoti"],
  ] as const) {
    await row(page, id).click();
    await expect(sheet(page, title)).toContainText(text);
    // Vēstures ieraksts tiek pievienots pēc atvēršanas; «atpakaļ» pārāk ātri aizver arī lapu.
    await page.waitForTimeout(350);
    await page.goBack();
    await expect(sheet(page, title)).toBeHidden();
    await page.waitForTimeout(350);
  }
  await expect(panel("Klients").getByRole("button", { name: "Saglabāt" })).toBeHidden();
  await panel("Klients").getByLabel("Tālrunis").fill("+371 20000009");
  await panel("Klients").getByRole("button", { name: "Saglabāt" }).click();
  await expect(page.locator("[data-qe-toast]")).toContainText("Kontakti saglabāti");
  await row(page, "vinscan").click();
  await expect(page.getByRole("heading", { name: "VIN SCAN" })).toBeVisible();
  await page.goBack();
  await expect(answer(page)).toBeVisible();
  expect(new URL(page.url()).pathname).toBe(url(QE.ready));
});

test.describe("dators", () => {
  test.use({ viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false });
  test("teikumi, piedāvājums un pogas bez papildu logiem", async ({ page }) => {
    await page.goto(url(QE.ready));
    const phrases = page.locator('[data-ios-panel="Teikumi"]');
    const first = phrases.locator("[data-qe-phrase] button").first();
    await answer(page).fill("Mans teksts.");
    await first.click();
    await expect(first).toHaveAttribute("aria-pressed", "true");
    expect((await answer(page).inputValue()).length).toBeGreaterThan(20);
    await phrases.getByRole("button", { name: /^Labot teikumu/ }).first().click();
    await page.locator('[data-ios-panel="Labot teikumu"]').getByRole("button", { name: "Atpakaļ" }).click();
    await expect(first).toBeVisible();
    await page.getByRole("tab", { name: /^Dīlera dati/ }).click();
    await expect(page.getByRole("tab", { name: /^Dīlera dati/ })).toHaveAttribute("aria-selected", "true");
    await expect(page.locator('[data-qe="atras-pogas"]').getByRole("button", { name: "Pabeigt" })).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
});

test("melnraksts un «Pabeigts» ar iemeslu", async ({ page }) => {
  // Asistenta melnraksts ir redzams vienīgajā redaktorā, un sarakstā ir rinda «Melnraksts».
  await page.goto("/admin/atras-vertesanas");
  await expect(page.locator(`[data-qe-row="${QE.draft}"]`)).toContainText("Melnraksts");
  await page.goto(url(QE.draft));
  await expect(answer(page)).toHaveValue(/Vēsturē ir ieraksti, par kuriem vērts pajautāt pārdevējam\./);

  // Bez atbildes «Pabeigts» prasa iemeslu.
  await page.getByRole("button", { name: "Vairāk", exact: true }).locator("visible=true").first().click();
  await row(page, "pabeigt").click();
  const why = sheet(page, "Kāpēc bez atbildes");
  await expect(why).toBeVisible();
  await why.getByRole("button", { name: "Dublikāts" }).click();
  await expect(page.locator("[data-qe-toast]")).toContainText("Pabeigts");
});

test("«Atgādināt»: pēc 3 dienām, priekšskats, tikai ar klikšķi, vienreiz", async ({ page }) => {
  await fake.reset();
  await page.goto(url(QE.remind));
  await btn(page, "Atgādināt").click();
  const box = sheet(page, "Atgādināt");
  await expect(box.locator('[data-qe-preview="reminder"]')).toContainText("Atgādinām par iepriekš nosūtīto komentāru");
  expect(await fake.mails()).toHaveLength(0);
  await box.getByRole("button", { name: "Sūtīt atgādinājumu" }).click();
  await expect(page.locator("[data-qe-toast]")).toContainText("Atgādinājums nosūtīts");
  expect(await fake.mails()).toHaveLength(1);
  await page.waitForTimeout(400);
  await page.reload();
  await expect(page.getByRole("button", { name: "Atgādināt", exact: true })).toHaveCount(0);
  // Nopirkušam un vēl nenosūtītam atgādinājuma nav.
  await page.goto(url(QE.bought));
  await expect(page.getByRole("button", { name: "Atgādināt", exact: true })).toHaveCount(0);
});
