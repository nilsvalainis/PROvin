import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

import {
  analyzePackageConfirmStep,
  analyzePurchasePage,
  classifyLoginForm,
  classifyLoginResponse,
  decidePurchase,
  isAllowedHost,
  isForbiddenPath,
  isPaymentPath,
  isPdfBase64,
  parseClientCredits,
  parseCreditsFromText,
  dnaHistoryUrl,
  isReportPdfUrl,
  parseHistoryItems,
  parseIsLogin,
  pickReportPageHref,
  redact,
  totalLooksLikeCredit,
  packageSummaryTotals,
  totalIsExplicitZero,
} from "@/relay/provin-autodna/lib/dna-page.mjs";
import { isPhotoLikeDomItem, pickArchiveSectionHeadIndex } from "@/relay/provin-autodna/lib/archive-photos.mjs";
import { createRelayCore } from "@/relay/provin-autodna/lib/relay-core.mjs";

const VIN = "WVWZZZ1JZXW000001";
const PDF_B64 = Buffer.from("%PDF-1.7\n% anonimizēts\n").toString("base64");

describe("AutoDNA relejs: lapu un atbilžu atpazīšana (dzīvi redzētās formas 24.11.2026)", () => {
  it("pieteikšanās forma: sīkdatņu logs pārklāj Login -> forma neatvērās, nevis lapa mainījusies; captcha -> needs_human", () => {
    expect(classifyLoginForm({ buttonFound: true, formInDom: true, formVisible: true })).toBe("open");
    // 24.11 vakarā: poga un forma DOM ir, bet #cmpwrapper pārklāja pogu - forma neredzama
    expect(classifyLoginForm({ buttonFound: true, formInDom: true, formVisible: false })).toBe("form_not_opened");
    expect(classifyLoginForm({ buttonFound: false, formInDom: true, formVisible: false })).toBe("page_changed");
    expect(classifyLoginForm({ buttonFound: true, formInDom: false, formVisible: false })).toBe("page_changed");
    expect(classifyLoginForm({ buttonFound: true, formInDom: true, formVisible: true, captcha: true })).toBe("captcha");
    expect(classifyLoginForm({ captcha: true })).toBe("captcha");
    expect(classifyLoginForm({})).toBe("page_changed");
  });

  it("navigācija tikai uz autodna.lv; pakas / bankas aizliegtas; /payment tikai atsevišķi", () => {
    expect(isAllowedHost("www.autodna.lv")).toBe(true);
    expect(isAllowedHost("autodna.lv")).toBe(true);
    expect(isAllowedHost("secure.przelewy24.pl")).toBe(false);
    expect(isAllowedHost("autodna.lv.evil.example")).toBe(false);
    expect(isForbiddenPath("/pakas")).toBe(true);
    expect(isForbiddenPath("/biznesa-pakas")).toBe(true);
    expect(isForbiddenPath("/vin/" + VIN)).toBe(false);
    expect(isForbiddenPath("/profile/history")).toBe(false);
    expect(isPaymentPath("/payment/transaction")).toBe(true);
    expect(isPaymentPath("/vin/" + VIN)).toBe(false);
  });

  it("pieteikšanās atbilde /ajax/client_login", () => {
    expect(classifyLoginResponse({ is_valid: 0, errors: [], default_error: "Nepareizs logins vai parole" })).toBe("bad_credentials");
    expect(classifyLoginResponse({ is_valid: 1 })).toBe("ok");
    expect(classifyLoginResponse(null)).toBe("unknown");
  });

  it("/ajax/client_is_login: ielogots + vai VIN nopirkts, bez e-pasta", () => {
    const anon = parseIsLogin({ client_email: "", client_id: 0, report_bought: false, report_vid: "", report_date: "", report_is_report: false, report_is_timeout: false });
    expect(anon).toMatchObject({ loggedIn: false, known: true, reportBought: false });
    const user = parseIsLogin({ client_email: "x@y.example.lv", client_id: 77, report_bought: "true", report_date: "2026-11-05", report_is_report: true });
    expect(user).toMatchObject({ loggedIn: true, reportBought: true, reportDate: "2026-11-05", isReport: true });
    expect(JSON.stringify(user)).not.toContain("@");
  });

  it("kredītu atlikums no /ajax/get_client_credits", () => {
    expect(parseClientCredits({ count: 1, data: [{ report_code: "report_autodna_vhr", limit: "7", product_id: "1" }] })).toBe(7);
    expect(parseClientCredits({ count: 0, data: [] })).toBe(0);
    expect(parseClientCredits({ count: 1, data: [{ report_code: "report_usa", limit: 3 }] })).toBe(null);
    expect(parseClientCredits({})).toBe(null);
    expect(parseCreditsFromText("Pieejamie kredīti: 4")).toBe(4);
    expect(parseCreditsFromText("nav")).toBe(null);
  });

  it("pirkuma lēmums: nopirkts / jau pirkts / nav kredītu -> nepērk", () => {
    expect(decidePurchase({ bought: true, alreadyPurchased: false, credits: 5 }).action).toBe("download");
    expect(decidePurchase({ bought: false, alreadyPurchased: true, credits: 5 }).action).toBe("wait_existing");
    expect(decidePurchase({ bought: false, alreadyPurchased: false, credits: 0 })).toEqual({ action: "stop", reason: "insufficient_credits" });
    expect(decidePurchase({ bought: false, alreadyPurchased: false, credits: null })).toEqual({ action: "stop", reason: "balance_unknown" });
    expect(decidePurchase({ bought: false, alreadyPurchased: false, credits: 1 }).action).toBe("purchase");
  });

  it("pirkuma lapa: Turnstile / gaida / nav kredītu izvēles / neskaidra poga -> neko nespiež", () => {
    expect(analyzePurchasePage({ pending: true, turnstile: true }, VIN).step).toBe("turnstile");
    expect(analyzePurchasePage({ pending: true }, VIN).step).toBe("pending");
    expect(analyzePurchasePage({ creditOption: { present: false }, payButtons: ["Maksāt"] }, VIN).step).toBe("no_credit_option");
    expect(analyzePurchasePage({ vinOnPage: "WBA5R1C0XLFH42873", creditOption: { present: true } }, VIN).step).toBe("vin_mismatch");
    expect(analyzePurchasePage({ creditOption: { present: true }, payButtons: ["Maksāt", "Pirkt paku"] }, VIN)).toEqual({ step: "ready", payLabel: "Maksāt" });
    expect(analyzePurchasePage({ creditOption: { present: true }, payButtons: ["Maksāt", "Iegādāties"] }, VIN).step).toBe("pay_button_unclear");
    expect(analyzePurchasePage({ creditOption: { present: true }, payButtons: ["Maksāt ar karti"] }, VIN).step).toBe("pay_button_unclear");
    expect(analyzePurchasePage({ creditOption: { present: true, disabled: true }, payButtons: ["Maksāt"] }, VIN).step).toBe("credit_disabled");
  });

  it("pakotnes režīms (dzīvi 30.11): paslēpts izvēlēts kredītu radio + «Izmantojiet atskaiti no pakotnes» + 0,00 € -> drīkst", () => {
    const pkg = {
      vinOnPage: VIN,
      creditOption: { present: false, checked: true, disabled: false },
      payButtons: [],
      totalText: "0,00 € *",
      packageNote: true,
      packageTotalText: "0,00 €",
      packageButtons: ["Izmantojiet atskaiti no pakotnes"],
    };
    expect(analyzePurchasePage(pkg, VIN)).toEqual({ step: "ready", payLabel: "Izmantojiet atskaiti no pakotnes", mode: "package" });
    // Bez paskaidrojuma, ar naudu, bez izvēlēta radio vai ar vairākām pogām - nespiež.
    expect(analyzePurchasePage({ ...pkg, packageNote: false }, VIN).step).toBe("no_credit_option");
    expect(analyzePurchasePage({ ...pkg, packageTotalText: "29,99 €" }, VIN).step).toBe("no_credit_option");
    expect(analyzePurchasePage({ ...pkg, packageTotalText: "" }, VIN).step).toBe("no_credit_option");
    expect(analyzePurchasePage({ ...pkg, creditOption: { present: false, checked: false } }, VIN).step).toBe("no_credit_option");
    expect(analyzePurchasePage({ ...pkg, packageButtons: ["Izmantojiet atskaiti no pakotnes", "Pirkt pakotni"] }, VIN).step).toBe("no_credit_option");
    // Jaunas pakas pirkums nekad nav «pakotnes izmantošana».
    for (const b of ["Pirkt pakotni", "Iegādāties pakotni 5 atskaites", "Buy package", "Pakotne 3 atskaites"]) {
      expect(analyzePurchasePage({ ...pkg, packageButtons: [b] }, VIN).step).toBe("no_credit_option");
    }
    expect(analyzePurchasePage({ ...pkg, vinOnPage: "WBA5R1C0XLFH42873" }, VIN).step).toBe("vin_mismatch");
    expect(analyzePurchasePage({ ...pkg, turnstile: true, pending: true }, VIN).step).toBe("turnstile");
  });

  it("pakotnes 2. solis (dzīvi 02.12): «Pirkumu pārskats» ar Kopā 0,00 € -> tikai «Pērciet un maksājiet kā daļu no paketes»", () => {
    const text = fs.readFileSync(path.join(process.cwd(), "relay/provin-autodna/test-fixtures/package-confirm-step.txt"), "utf8");
    const CONFIRM = "Pērciet un maksājiet kā daļu no paketes";
    const buttons = ["Apskatiet nākamo", "Aplūko atskaites paraugus", "Izmantojiet atskaiti no pakotnes", CONFIRM, "Chat", "1 19,99 €"];
    const snap = { text, buttons, termsBox: { present: true, checked: true } };
    expect(packageSummaryTotals(text)).toEqual([
      { label: "Kopējā cena", amount: "0,00 €" },
      { label: "Kopā", amount: "0,00 €" },
    ]);
    expect(analyzePackageConfirmStep(snap, VIN)).toEqual({ step: "ready", payLabel: CONFIRM });
    // Ķeksis nav atzīmēts -> vispirms ķeksis, poga vēl ne.
    expect(analyzePackageConfirmStep({ ...snap, termsBox: { present: true, checked: false } }, VIN).step).toBe("terms_unchecked");
    // 1. solis vēl (pārskats nav atvērts) -> gaida.
    const beforeClick = text.slice(0, text.indexOf("Tagad jūs maksājat"));
    expect(analyzePackageConfirmStep({ ...snap, text: beforeClick }, VIN).step).toBe("not_open");
    // Jebkura nauda kopsummā -> nespiež.
    expect(analyzePackageConfirmStep({ ...snap, text: text.replace("Kopā:\n0,00 € *", "Kopā:\n19,99 € *") }, VIN).step).toBe("total_not_zero");
    expect(analyzePackageConfirmStep({ ...snap, text: text.replace("Kopējā cena:\n\n0,00 €*", "Kopējā cena:\n\n4,99 €*") }, VIN).step).toBe("total_not_zero");
    expect(analyzePackageConfirmStep({ ...snap, text: text.replace("Kopā:\n0,00 € *", "Kopā:\n€ *") }, VIN).step).toBe("total_not_zero");
    expect(analyzePackageConfirmStep({ ...snap, text: text.replace("Kopā:\n0,00 € *", "") }, VIN).step).toBe("total_not_zero");
    // Pārskatā cits VIN vai VIN nav -> nespiež.
    expect(analyzePackageConfirmStep({ ...snap, text: text.replace(`VIN: ${VIN}`, "VIN: WBA5R1C0XLFH42873") }, VIN).step).toBe("vin_mismatch");
    expect(analyzePackageConfirmStep({ ...snap, text: text.replace(`atskaite par VIN: ${VIN}`, "") }, VIN).step).toBe("vin_missing");
    // Pogas: nav, divas, vai blakus jaunas pakas pirkums / maksa ar karti -> nespiež.
    expect(analyzePackageConfirmStep({ ...snap, buttons: buttons.filter((b) => b !== CONFIRM) }, VIN).step).toBe("button_unclear");
    for (const extra of ["Pirkt paketi 5 atskaites", "Buy package", "Iegādāties pakotni"]) {
      expect(analyzePackageConfirmStep({ ...snap, buttons: [...buttons, extra] }, VIN).step).toBe("button_unclear");
    }
    for (const label of ["Pērciet un maksājiet", "Pērciet un maksājiet ar karti", "Maksāt 19,99 €"]) {
      expect(analyzePackageConfirmStep({ ...snap, buttons: [...buttons.filter((b) => b !== CONFIRM), label] }, VIN).step).toBe("button_unclear");
    }
  });

  it("pakotnes režīmā 2. poga tiek spiesta tikai pēc analyzePackageConfirmStep «ready»", () => {
    const flow = fs.readFileSync(path.join(process.cwd(), "relay/provin-autodna/lib/dna-flow.mjs"), "utf8");
    const step = flow.slice(flow.indexOf("async function confirmPackageStep("), flow.indexOf("async function purchase("));
    expect(step.indexOf('conf.step === "ready"')).toBeGreaterThan(step.indexOf("analyzePackageConfirmStep("));
    expect(step).not.toMatch(/\.click\(\{ timeout: 10_000 \}\)/);
    const body = flow.slice(flow.indexOf("async function purchase("));
    expect(body.indexOf("confirmPackageStep(p, v, creditsBefore)")).toBeLessThan(body.indexOf("await second.btn.click("));
    expect(body.indexOf("if (second.result) return second.result;")).toBeLessThan(body.indexOf("await second.btn.click("));
  });

  it("kopsumma skaidri 0 tikai ar skaitli", () => {
    expect(totalIsExplicitZero("0,00 €")).toBe(true);
    expect(totalIsExplicitZero("0 EUR")).toBe(true);
    expect(totalIsExplicitZero("")).toBe(false);
    expect(totalIsExplicitZero("1 kredīts")).toBe(false);
    expect(totalIsExplicitZero("4,99 €")).toBe(false);
  });

  it("arhīva foto: atskaites v2 - navigācijas kartīte nav sadaļa, ņem «Transportlīdzekļa arhīva fotogrāfijas»", () => {
    expect(
      pickArchiveSectionHeadIndex([
        { text: "Arhīva fotogrāfijas Ierakstu skaits: 12", inNav: true },
        { text: "Arhīva fotogrāfijas", inNav: true },
        { text: "Transportlīdzekļa arhīva fotogrāfijas", inNav: false },
      ]),
    ).toBe(2);
    // Bez pilnā virsraksta: pēdējais ne-navigācijas virsraksts.
    expect(pickArchiveSectionHeadIndex([{ text: "Arhīva fotogrāfijas", inNav: true }, { text: "Arhīva fotogrāfijas", inNav: false }])).toBe(1);
    // Vecais izkārtojums (viens virsraksts) - kā agrāk.
    expect(pickArchiveSectionHeadIndex([{ text: "Transportlīdzekļa arhīva fotogrāfijas" }])).toBe(0);
    expect(pickArchiveSectionHeadIndex([{ text: "Arhīva fotogrāfijas", inNav: true }])).toBe(0);
    expect(pickArchiveSectionHeadIndex([])).toBe(-1);
  });

  it("arhīva foto: ikonas un vietturi nebeidz sadaļu", () => {
    expect(isPhotoLikeDomItem({ type: "img", src: "https://www.autodna.lv/assets/images/report-v2/bulb.svg?c=1" })).toBe(false);
    expect(isPhotoLikeDomItem({ type: "img", src: "data:image/svg+xml;base64,AAAA" })).toBe(false);
    expect(isPhotoLikeDomItem({ type: "img", src: "data:image/gif;base64,AAAA", dataSrc: "https://img.autodna.lv/photos/1.jpg" })).toBe(true);
    expect(isPhotoLikeDomItem({ type: "date", text: "01.02.2024" })).toBe(false);
  });

  it("kredītu apmaksā kopsumma ir 0 - redzama nauda aptur pirkumu", () => {
    expect(totalLooksLikeCredit("0,00 €")).toBe(true);
    expect(totalLooksLikeCredit("1 kredīts")).toBe(true);
    expect(totalLooksLikeCredit("")).toBe(true);
    expect(totalLooksLikeCredit("Kopā: 14,99 €")).toBe(false);
    expect(totalLooksLikeCredit("EUR 9.99")).toBe(false);
  });

  it("konta vēsture un atskaites lapa (dzīvi 24.11): tikai šis VIN, tikai autodna.lv, PDF tikai /rcontent", () => {
    expect(dnaHistoryUrl(VIN)).toBe(`https://www.autodna.lv/profile/history?search=${VIN}&user_search=1`);
    const page = `https://www.autodna.lv/vin/${VIN}/vw-golf-1998/abc123token/autodna_vhr`;
    expect(pickReportPageHref([{ href: "https://www.autodna.lv/vin/WBA5R1C0XLFH42873/bmw/tok/autodna_vhr" }, { href: page }], VIN)).toBe(page);
    expect(pickReportPageHref([{ href: `https://evil.example/vin/${VIN}/x/tok/autodna_vhr` }], VIN)).toBe("");
    expect(pickReportPageHref([{ href: `https://www.autodna.lv/vin/${VIN}` }], VIN)).toBe("");
    expect(isReportPdfUrl("https://www.autodna.lv/rcontent/aa/bb/1.pdf?t=x")).toBe(true);
    expect(isReportPdfUrl("https://www.autodna.lv/assets/pdf/Pieejamibas_deklaracija_autodna_lv.pdf")).toBe(false);
    expect(isReportPdfUrl("https://evil.example/rcontent/aa/1.pdf")).toBe(false);
    const rows = parseHistoryItems([
      { href: page, text: `${VIN} Volkswagen Golf Pirkuma datums 24.11.2026, 13:47:28 Darīga līdz 22.02.2027 23:59:59 Atskaite autoDNA` },
      { href: page, text: "dublikāts" },
      { href: "https://www.autodna.lv/atskaites-piemeri", text: "paraugs" },
    ]);
    expect(rows).toEqual([{ vin: VIN, date: "24.11.2026", until: "22.02.2027" }]);
  });

  it("žurnālā nav e-pasta (arī URL kodēta), paroles, tokena", () => {
    const out = redact("email=nils%40example.com&password=Slepena123 nils@example.com Bearer abcdefghijklmnop", ["Slepena123", "nils@example.com"]);
    expect(out).not.toContain("example.com");
    expect(out).not.toContain("Slepena123");
    expect(out).not.toContain("abcdefghijklmnop");
  });

  it("PDF pārbaude pēc paraksta", () => {
    expect(isPdfBase64(PDF_B64)).toBe(true);
    expect(isPdfBase64(Buffer.from("<html>").toString("base64"))).toBe(false);
  });
});

type FakePrecheck = { allowed: boolean; code?: string; photos: number | null; history: number | null; turnstile?: boolean } | "throw";

function fakeBrowser(opts: {
  credits: number | null;
  bought?: boolean;
  session?: string;
  sessionCode?: string;
  purchase?: { ok: boolean; clicked: boolean; code?: string };
  pdfOk?: boolean;
  precheck?: FakePrecheck;
}) {
  const calls: string[] = [];
  let bought = Boolean(opts.bought);
  let credits = opts.credits;
  return {
    calls,
    async peekSession() {
      calls.push("peek");
      return { state: opts.session ?? "active" };
    },
    async ensureSession() {
      calls.push("ensure");
      return { state: opts.session ?? "active", ...(opts.sessionCode ? { code: opts.sessionCode } : {}) };
    },
    async account(vin = "") {
      calls.push(`account:${vin}`);
      return { credits, bought: vin ? bought : false };
    },
    async listReports() {
      return [];
    },
    async probe() {
      return { decision: { step: "ready" } };
    },
    async precheck(vin: string) {
      calls.push(`precheck:${vin}`);
      const pre = opts.precheck ?? { allowed: true, photos: 2, history: 4 };
      if (pre === "throw") throw new Error("lapa neatvērās");
      return pre;
    },
    async purchase(vin: string) {
      calls.push(`purchase:${vin}`);
      const out = opts.purchase ?? { ok: true, clicked: true };
      if (out.ok) {
        bought = true;
        credits = (credits ?? 0) - 1;
      }
      return out;
    },
    async downloadPdf(vin: string) {
      calls.push(`pdf:${vin}`);
      if (opts.pdfOk === false || !bought) return { ok: false, code: "not_in_history" };
      return { ok: true, base64: PDF_B64, size: 20 };
    },
  };
}

function makeCore(browser: ReturnType<typeof fakeBrowser>, stateFile = "") {
  const events: Record<string, unknown>[] = [];
  const core = createRelayCore({
    browser,
    notify: async (b: Record<string, unknown>) => {
      events.push(b);
    },
    stateFile,
    now: () => new Date("2026-11-24T12:00:00Z"),
    sleep: async () => undefined,
    reportWaitMs: 0,
    retryMax: 0,
  });
  return { core, events };
}

const jobStates = (events: Record<string, unknown>[]) => events.filter((e) => e.kind === "job").map((e) => e.state);

describe("AutoDNA relejs: pirkuma rinda", () => {
  it("ja AutoDNA saka, ka VIN jau nopirkts - lejupielādē, NEPĒRK", async () => {
    const b = fakeBrowser({ credits: 3, bought: true });
    const { core, events } = makeCore(b);
    core.enqueue({ ref: "sess_123456", vin: VIN, kind: "purchase" });
    await core.tick();
    expect(b.calls.some((c) => c.startsWith("purchase"))).toBe(false);
    const result = events.find((e) => e.state === "result");
    expect(result).toMatchObject({ existing: true });
    expect(result).not.toHaveProperty("pdfBase64");
    const pdf = await core.readPdf(String(result?.jobId));
    expect(pdf?.subarray(0, 5).toString("latin1")).toBe("%PDF-");
  });

  it("29.12: lapa īslaicīgi nav gatava - atliek un mēģina vēlreiz, kļūdu neziņo; pēc tam nopērk", async () => {
    let t0 = Date.parse("2026-12-29T10:00:00Z");
    const b = fakeBrowser({ credits: 3, purchase: { ok: false, clicked: false, code: "no_credit_option" } });
    const events: Record<string, unknown>[] = [];
    const core = createRelayCore({ browser: b, notify: async (e: Record<string, unknown>) => void events.push(e), stateFile: "", now: () => new Date(t0), sleep: async () => undefined, reportWaitMs: 0 });
    core.enqueue({ ref: "sess_123456", vin: VIN, kind: "purchase" });
    await core.tick();
    expect(jobStates(events)).not.toContain("error");
    expect(await core.tick()).toBe(false);
    expect(core.enqueue({ ref: "sess_123456", vin: VIN, kind: "purchase" }).duplicate).toBe(true);
    t0 += 5 * 60_000;
    await core.tick();
    expect(b.calls.filter((c) => c.startsWith("purchase")).length).toBe(2);
    expect(jobStates(events)).not.toContain("error");
    // Pēc 8 atkārtojumiem - kļūda (poga nekad nav spiesta, VIN reģistrā nepaliek).
    for (let i = 0; i < 9; i++) {
      t0 += 5 * 60_000;
      await core.tick();
    }
    expect(jobStates(events).at(-1)).toBe("error");
    expect(core.purchasedVins()).toEqual({});
  });

  it("nav kredītu -> insufficient_credits, pirkums netiek spiests", async () => {
    const b = fakeBrowser({ credits: 0 });
    const { core, events } = makeCore(b);
    core.enqueue({ ref: "sess_123456", vin: VIN, kind: "purchase" });
    await core.tick();
    expect(b.calls.some((c) => c.startsWith("purchase"))).toBe(false);
    expect(events.find((e) => e.state === "error")).toMatchObject({ code: "insufficient_credits" });
  });

  it("atlikums nav nolasīts -> nepērk", async () => {
    const b = fakeBrowser({ credits: null });
    const { core, events } = makeCore(b);
    core.enqueue({ ref: "sess_123456", vin: VIN, kind: "purchase" });
    await core.tick();
    expect(b.calls.some((c) => c.startsWith("purchase"))).toBe(false);
    expect(events.find((e) => e.state === "error")).toMatchObject({ code: "balance_unknown" });
  });

  it("pērk ar 1 kredītu, lejupielādē PDF, atdod jauno atlikumu", async () => {
    const b = fakeBrowser({ credits: 4 });
    const { core, events } = makeCore(b);
    core.enqueue({ ref: "sess_123456", vin: VIN, kind: "purchase" });
    await core.tick();
    expect(b.calls.filter((c) => c.startsWith("purchase"))).toEqual([`purchase:${VIN}`]);
    expect(jobStates(events)).toEqual(["checking", "purchasing", "waiting_report", "downloading", "result"]);
    expect(events.find((e) => e.state === "result")).toMatchObject({ existing: false, credits: 3, precheck: { photos: 2, history: 4 } });
    expect(b.calls.indexOf(`precheck:${VIN}`)).toBeLessThan(b.calls.indexOf(`purchase:${VIN}`));
    expect((core.purchasedVins() as Record<string, unknown>)[VIN]).toBeTruthy();
  });

  it("dubultklikšķis: tas pats VIN rindā -> tas pats uzdevums", () => {
    const { core } = makeCore(fakeBrowser({ credits: 4 }));
    const a = core.enqueue({ ref: "sess_123456", vin: VIN, kind: "purchase", requestId: "r-1" });
    const b2 = core.enqueue({ ref: "sess_123456", vin: VIN, kind: "purchase", requestId: "r-2" });
    expect(b2.jobId).toBe(a.jobId);
    expect(b2.duplicate).toBe(true);
  });

  it("VIN reģistrs pārdzīvo restartu: otrreiz tas pats VIN netiek pirkts", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dna-relay-"));
    const stateFile = path.join(dir, "state.json");
    const first = makeCore(fakeBrowser({ credits: 4, purchase: { ok: false, clicked: true, code: "purchase_unconfirmed" } }), stateFile);
    first.core.enqueue({ ref: "sess_123456", vin: VIN, kind: "purchase" });
    await first.core.tick();
    const b2 = fakeBrowser({ credits: 4 });
    const second = makeCore(b2, stateFile);
    await second.core.load();
    second.core.enqueue({ ref: "sess_999999", vin: VIN, kind: "purchase" });
    await second.core.tick();
    expect(b2.calls.some((c) => c.startsWith("purchase"))).toBe(false);
    expect(second.events.find((e) => e.state === "error")).toMatchObject({ code: "already_purchased" });
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("Turnstile / sausais režīms (nekas nenospiests) -> VIN reģistrā nepaliek, var mēģināt vēlreiz", async () => {
    for (const code of ["turnstile", "dry_run"]) {
      const b = fakeBrowser({ credits: 2, purchase: { ok: false, clicked: false, code } });
      const { core, events } = makeCore(b);
      core.enqueue({ ref: "sess_123456", vin: VIN, kind: "purchase" });
      await core.tick();
      expect((core.purchasedVins() as Record<string, unknown>)[VIN]).toBeUndefined();
      // Cloudflare rūtiņa (29.12): nevis kļūda, bet «gaida pirkumu telefonā»; sausais režīms - kā līdz šim kļūda.
      if (code === "turnstile") {
        expect(events.find((e) => e.state === "error")).toBeUndefined();
        expect(events.find((e) => e.state === "waiting_phone")).toMatchObject({ code: "turnstile" });
      } else {
        expect(events.find((e) => e.state === "error")).toMatchObject({ code });
      }
    }
  });

  it("`report` uzdevums nekad nepērk, arī ja atskaites nav", async () => {
    const b = fakeBrowser({ credits: 9 });
    const { core, events } = makeCore(b);
    core.enqueue({ ref: "sess_123456", vin: VIN, kind: "report" });
    await core.tick();
    expect(b.calls.some((c) => c.startsWith("purchase"))).toBe(false);
    expect(events.find((e) => e.state === "error")).toMatchObject({ code: "not_found" });
  });

  it("nepareiza parole -> uzdevums kļūda bad_credentials + viens sesijas notikums, nepērk", async () => {
    const b = fakeBrowser({ credits: 9, session: "needs_human", sessionCode: "bad_credentials" });
    const { core, events } = makeCore(b);
    core.enqueue({ ref: "sess_123456", vin: VIN, kind: "purchase" });
    await core.tick();
    core.enqueue({ ref: "sess_123457", vin: "WBA5R1C0XLFH42873", kind: "purchase" });
    await core.tick();
    expect(events.filter((e) => e.kind === "session")).toHaveLength(1);
    expect(events.find((e) => e.state === "error")).toMatchObject({ code: "bad_credentials" });
    expect(b.calls.some((c) => c.startsWith("purchase") || c.startsWith("account"))).toBe(false);
  });

  it("nederīgs VIN vai uzdevuma veids tiek atteikts", () => {
    const { core } = makeCore(fakeBrowser({ credits: 1 }));
    expect(() => core.enqueue({ ref: "sess_123456", vin: "ABC", kind: "purchase" })).toThrow();
    expect(() => core.enqueue({ ref: "sess_123456", vin: VIN, kind: "buy_all" })).toThrow();
  });
});

describe("AutoDNA relejs: priekšpārbaudes aizsargs (Nila likums 25.11)", () => {
  const run = async (precheck: FakePrecheck, extra: { bought?: boolean } = {}) => {
    const b = fakeBrowser({ credits: 5, precheck, ...extra });
    const { core, events } = makeCore(b);
    core.enqueue({ ref: "sess_123456", vin: VIN, kind: "purchase" });
    await core.tick();
    return { b, core, events, bought: b.calls.some((c) => c.startsWith("purchase")) };
  };

  it("arhīva foto > 0 -> pērk", async () => {
    const out = await run({ allowed: true, photos: 3, history: 0 });
    expect(out.bought).toBe(true);
    expect(out.events.find((e) => e.state === "purchasing")).toMatchObject({ precheck: { photos: 3, history: 0 } });
  });

  it("vēsture > 0 -> pērk", async () => {
    expect((await run({ allowed: true, photos: 0, history: 7 })).bought).toBe(true);
  });

  it("abi 0 -> precheck_no_records, nepērk, VIN reģistrā nepaliek, skaitļi notikumā", async () => {
    const out = await run({ allowed: false, code: "precheck_no_records", photos: 0, history: 0 });
    expect(out.bought).toBe(false);
    expect(out.events.find((e) => e.state === "error")).toMatchObject({ code: "precheck_no_records", precheck: { photos: 0, history: 0 } });
    expect((out.core.purchasedVins() as Record<string, unknown>)[VIN]).toBeUndefined();
    expect(jobStates(out.events)).not.toContain("purchasing");
  });

  it("Turnstile / pending -> precheck_unavailable, nepērk", async () => {
    const out = await run({ allowed: false, code: "precheck_unavailable", photos: null, history: null, turnstile: true });
    expect(out.bought).toBe(false);
    // 29.12: rūtiņa -> gaida pirkumu telefonā (nevis kļūda); relejs nepērk.
    expect(out.events.find((e) => e.state === "waiting_phone")).toMatchObject({ code: "turnstile" });
    expect(out.events.find((e) => e.state === "error")).toBeUndefined();
  });

  it("nezināms formāts / pārlūka kļūda / pretrunīga atbilde -> precheck_unavailable, nepērk", async () => {
    for (const pre of ["throw", { allowed: true, photos: 0, history: 0 }, { allowed: true, photos: null, history: null }] as FakePrecheck[]) {
      const out = await run(pre);
      expect(out.bought).toBe(false);
      expect(out.events.find((e) => e.state === "error")).toMatchObject({ code: "precheck_unavailable" });
    }
  });

  it("jau nopirkts -> lejupielāde bez priekšpārbaudes un bez pirkuma", async () => {
    const out = await run({ allowed: false, code: "precheck_no_records", photos: 0, history: 0 }, { bought: true });
    expect(out.bought).toBe(false);
    expect(out.b.calls.some((c) => c.startsWith("precheck"))).toBe(false);
    expect(out.events.find((e) => e.state === "result")).toMatchObject({ existing: true });
  });

  it("nav kredītu -> priekšpārbaude netiek pat atvērta", async () => {
    const b = fakeBrowser({ credits: 0 });
    const { core } = makeCore(b);
    core.enqueue({ ref: "sess_123456", vin: VIN, kind: "purchase" });
    await core.tick();
    expect(b.calls.some((c) => c.startsWith("precheck"))).toBe(false);
  });

  it("/precheck (tikai lasīšana) atdod skaitļus, nepērk", async () => {
    const b = fakeBrowser({ credits: 5, precheck: { allowed: true, photos: 1, history: 2 } });
    const { core } = makeCore(b);
    expect(await core.precheck(VIN)).toEqual({ status: "ok", vin: VIN, allowed: true, photos: 1, history: 2 });
    expect(await core.precheck("ABC")).toEqual({ status: "invalid_vin" });
    expect(b.calls.some((c) => c.startsWith("purchase"))).toBe(false);
  });

  it("pārlūka pirkuma solī priekšpārbaude notiek pirms analīzes un klikšķa", () => {
    const flow = fs.readFileSync(path.join(process.cwd(), "relay/provin-autodna/lib/dna-flow.mjs"), "utf8");
    const body = flow.slice(flow.indexOf("async function purchase("));
    const pre = body.indexOf("await readPrecheck(p)");
    expect(pre).toBeGreaterThan(0);
    expect(pre).toBeLessThan(body.indexOf("analyzePurchasePage(snap, v)"));
    expect(pre).toBeLessThan(body.indexOf("await btn.click("));
  });
});

describe("AutoDNA relejs: serveris", () => {
  it("pirkums bez confirm:true -> 403; pakas / bankas / nebruņots /payment bloķēti; parole netiek logota", () => {
    const src = fs.readFileSync(path.join(process.cwd(), "relay/provin-autodna/server.mjs"), "utf8");
    expect(src).toMatch(/kind === "purchase" && body\.confirm !== true\) return sendJson\(res, 403/);
    expect(src).toMatch(/isForbiddenPath\(u\.pathname\)/);
    expect(src).toMatch(/isPaymentPath\(u\.pathname\) && !browser\?\.paymentArmed\(\)/);
    expect(src).toMatch(/AUTODNA_PURCHASE_LIVE/);
    expect(src).not.toMatch(/console\.log\([^)]*PASSWORD/);
    // Partnera API (pauzē) relejs neaiztiek.
    expect(src).not.toMatch(/process\.env\.AUTODNA_API_KEY|process\.env\.AUTODNA_EMAIL\b|api(-sandbox)?\.autodna/);
  });

  it("pirkuma poga tiek spiesta tikai ar purchaseLive (sausais režīms pēc noklusējuma)", () => {
    const flow = fs.readFileSync(path.join(process.cwd(), "relay/provin-autodna/lib/dna-flow.mjs"), "utf8");
    const dry = flow.indexOf("if (!purchaseLive)");
    const click = flow.indexOf("await btn.click(");
    expect(dry).toBeGreaterThan(0);
    expect(click).toBeGreaterThan(dry);
    expect(flow).toMatch(/purchaseLive = false/);
  });
});
