/**
 * 29.12.2026 (Nils: «Jaunākais pasūtījums, te kaut kas ir nogājis greizi … Nav pirmā reize!!!»): dīlera eļļas komentārā
 * viena doma bija trīs reizes un par vienu faktu trīs skaitļi (12, 9, 10). Paraugs anonimizēts: izdomāts VIN, bez vietām.
 */
import { describe, expect, it } from "vitest";
import { aiExpertSourceCommentToRichHtml } from "@/lib/admin-rich-comment-html";
import { createDefaultSourceBlocks, emptyAutoRecordsBlock, type AutoRecordsBlockState } from "@/lib/admin-source-blocks";
import { applyExpertFieldGuards } from "@/lib/ai-expert-field-guards";
import { buildDealerCodeFactsForPrompt } from "@/lib/dealer-code-facts-prompt";
import { ensureDealerCommentCodeFacts } from "@/lib/dealer-comment-code-facts";
import { buildDealerQualityGateInput, evaluateDealerQualityGate } from "@/lib/dealer-quality-gate";
import { buildEngineOilFactsLines } from "@/lib/engine-oil-prompt-list";
import { buildOilCommentFromFacts, oilCommentOemKnownInCode } from "@/lib/oil-comment-template";
import { oilExceededIntervalsForBlock, oilIntervalNotesWithRequiredNotes } from "@/lib/oil-change-interval-chart";
import {
  dedupeOilThoughts,
  findMisplacedOilNotSkippedNote,
  findOilThoughtProblem,
  OIL_NOT_SKIPPED_NOTE,
  scanOilThoughts,
  type OilNoteLang,
} from "@/lib/oil-interval-dealer-notes";
import { emptyOutvinDealerReport, emptyOutvinVehicleInfo } from "@/lib/outvin-dealer-types";
import { buildCanonicalFacts } from "@/lib/canonical-facts-sheet";
import { checkCommentContradictions } from "@/lib/comment-contradiction-check";
import { dropContextExemptFlags } from "@/lib/fact-check-context";
import { checkAiCommentFacts } from "@/lib/unit-facts/check";
import { checkLawLint } from "@/lib/pre-pdf-ai-lint";
import { odometerEntryErrors, serviceStandstills } from "@/lib/service-standstill";

const VIN = "WBA1A11000TEST001";
const NOW = Date.parse("2026-12-29T12:00:00Z");
const OIL = "Motoreļļa 0W-30 LL-04\nEļļas filtra komplekts";
const row = (date: string, odometer: string, works: string) => ({ date, odometer, location: "", works });
const LANGS: OilNoteLang[] = ["lv", "en", "ru", "de"];
const count = (hay: string, needle: string) => hay.split(needle).length - 1;

function block(serviceWorks: AutoRecordsBlockState["serviceWorks"], info: Partial<ReturnType<typeof emptyOutvinVehicleInfo>> = {}): AutoRecordsBlockState {
  return {
    ...emptyAutoRecordsBlock(),
    serviceWorks,
    outvinReport: {
      ...emptyOutvinDealerReport(),
      vehicleInfo: { ...emptyOutvinVehicleInfo(), model: "BMW 5 Touring 525 d", vinCode: VIN, engineCode: "N47 D20 D", fuel: "Diesel", ...info },
    },
  };
}

/** Tikai rindu struktūra (datumi pārbīdīti): 2 maiņas, pēc tām 9 datumi (10 rindas) bez darbu saraksta, 1 km un 633 km. */
const SAMPLE = block([
  row("07.12.2025", "238500", "Apkope"),
  row("23.10.2025", "238009", "Apkope"),
  row("02.11.2022", "196651", "Apkope"),
  row("11.04.2021", "157631", "Apkope"),
  row("31.01.2021", "151702", "Apkope"),
  row("18.02.2018", "65586", "Apkope"),
  row("21.12.2017", "65519", "Maiņas auto rēķins"),
  row("28.11.2017", "633", "Apkope"),
  row("14.11.2017", "65519", "Apkope"),
  row("14.11.2017", "1", "Apkope"),
  row("02.11.2017", "64886", "Bremžu šķidruma maiņa"),
  row("03.07.2017", "58827", "Priekšējā bufera apšuvums, gruntēts"),
  row("03.07.2017", "56827", "Apkope"),
  row("13.02.2017", "50056", `Apkope\n${OIL}`),
  row("12.01.2017", "47455", "Apkope"),
  row("23.12.2015", "25448", "Motoreļļa"),
  row("19.11.2015", "22819", "Apkope"),
  row("15.11.2015", "22633", "Apkope\nRiteņu uzglabāšana"),
  row("07.12.2014", "2242", "Bagāžnieka vāks"),
]);

const EXPECTED_LV = `Ražotāja intervāls: 30 000 km / 24 mēn. (N47 D20 D, CBS)

Eļļas maiņu regularitāte
Mums pieejamajos dīlera datos ir precīzi identificējamas divas dzinēja eļļas maiņas: 23.12.2015 (25 448 km) un 13.02.2017 (50 056 km). Starp tām ir 24 608 km un 14 mēneši, kas iekļaujas ražotāja noteiktajā intervālā.

Periods pēc pēdējās fiksētās eļļas maiņas
No 13.02.2017 līdz pēdējam dīlera ierakstam 07.12.2025 (238 500 km) nobraukti 188 444 km, un eļļas maiņa šajā laikā dīlera datos vairs nav norādīta. ${OIL_NOT_SKIPPED_NOTE.lv} Turklāt šajā periodā ir 9 dīlera ieraksti bez darbu saraksta, un pēc tiem nevar ne apstiprināt, ne izslēgt eļļas maiņu.`;

/** Vecā teksta struktūra (AI + koda piebilde + vēl viens AI virsraksts). */
const OLD_TEXT = `Ražotāja intervāls: 30 000 km / 24 mēn. (N47 D20 D, CBS)

Eļļas maiņu regularitāte
Oficiālā dīlera datos reģistrētas divas dzinēja eļļas maiņas, starp kurām ir 24 608 km un 14 mēneši. Šis intervāls iekļaujas ražotāja noteiktajās robežās.

Periods pēc pēdējās eļļas maiņas
Pēdējā fiksētā motoreļļas maiņa veikta 2017. gada 13. februārī ar nobraukumu 50 056 km. No šī brīža līdz pēdējam dīlera ierakstam 2025. gada 7. decembrī (238 500 km) nobraukti 188 444 km un pagājuši 106 mēneši. Tas pārsniedz ražotāja intervālu. Vēlākos ierakstos fiksētas 12 vispārējas apkopes bez detalizēta darbu atšifrējuma.

${OIL_NOT_SKIPPED_NOTE.lv} Šajā periodā ir arī 9 dīlera ieraksti bez detalizēta darbu apraksta (07.2017, 11.2017, 02.2018, 01.2021, 04.2021, 11.2022, 10.2025, 12.2025) - tie teorētiski var liecināt par eļļas maiņu, taču ierakstos tas nav apstiprināts.

Tas nav apstiprinājums, ka eļļas maiņa nav veikta
Šajā periodā ir 10 dīlera apkopes ieraksti bez darbu saraksta (07.2017, 11.2017, 02.2018, 01.2021, 04.2021, 11.2022, 10.2025, 12.2025); eļļas maiņa tajos nav norādīta.`;

/** Neatkarīgi no satura: viena atruna pareizā vietā, viens skaitlis, PDF renderēšana tekstu nemaina. */
function assertSound(b: AutoRecordsBlockState, text: string, lang: OilNoteLang) {
  const scan = scanOilThoughts(text);
  expect(scan.notSkipped.length).toBeLessThanOrEqual(1);
  expect(scan.visits.length).toBeLessThanOrEqual(1);
  expect(findOilThoughtProblem(text)).toBeNull();
  expect(findMisplacedOilNotSkippedNote(text)).toBeNull();
  expect(text).not.toMatch(/undefined|null|NaN|\(\)|—|–| {2}|\.\./);
  expect(text).not.toMatch(/eksper|(?<!\p{L})kaite|EUR|€|pārnesumkārb/iu);
  const html = aiExpertSourceCommentToRichHtml(text);
  expect(oilIntervalNotesWithRequiredNotes({ ...b, oilChangeIntervalNotes: html }, html, lang, { nowMs: NOW })).toBe(html);
}

describe("eļļas komentārs no koda šablona", () => {
  it("īstā pasūtījuma struktūra: pilns teksts, atruna 1x, viens skaitlis 9", () => {
    const t = buildOilCommentFromFacts(SAMPLE, { lang: "lv", nowMs: NOW })!;
    expect(t).toBe(EXPECTED_LV);
    expect(count(t, "nenozīmē")).toBe(1);
    expect(scanOilThoughts(t).visitCounts).toEqual([9]);
    expect(aiExpertSourceCommentToRichHtml(t)).toContain("<strong>Periods pēc pēdējās fiksētās eļļas maiņas</strong>");
  });

  it.each(LANGS)("%s: tas pats saturs, atruna un skaits vienreiz, pirmā rinda PDF formātā", (lang) => {
    const t = buildOilCommentFromFacts(SAMPLE, { lang, nowMs: NOW })!;
    expect(t.startsWith("Ražotāja intervāls: 30 000 km / 24 mēn.")).toBe(true);
    expect(count(t, OIL_NOT_SKIPPED_NOTE[lang])).toBe(1);
    expect(scanOilThoughts(t).visits).toHaveLength(1);
    expect(scanOilThoughts(t).visitCounts).toEqual([9]);
    expect(t).toContain("188 444");
    if (lang !== "lv") expect(t.split("\n").slice(1).join("\n")).not.toMatch(/[āčēģīķļņšūž]/iu);
    assertSound(SAMPLE, t, lang);
  });

  const oils = (n: number, stepKm: number, stepMonths: number) =>
    Array.from({ length: n }, (_, i) => {
      const d = new Date(Date.UTC(2015, i * stepMonths, 10));
      return row(`${String(d.getUTCDate()).padStart(2, "0")}.${String(d.getUTCMonth() + 1).padStart(2, "0")}.${d.getUTCFullYear()}`, String(20_000 + i * stepKm), OIL);
    });

  const CASES: [string, AutoRecordsBlockState, RegExp[], RegExp[]][] = [
    ["0 maiņu, garš periods", block([row("10.01.2018", "20000", "Apkope"), row("10.01.2021", "90000", "Apkope")]), [/no 10\.01\.2018 \(20 000 km\) līdz 10\.01\.2021 \(90 000 km\) dzinēja eļļas maiņa nav norādīta\. Tas nenozīmē/, /2 ieraksti bez darbu saraksta \(10\.01\.2018, 10\.01\.2021\)/], [/pārsniedz/]],
    ["1 maiņa, viss kārtībā", block([...oils(1, 0, 0), row("10.06.2015", "30000", "Apkope")]), [/precīzi identificējama viena dzinēja eļļas maiņa: 10\.01\.2015 \(20 000 km\)\. Ar vienu maiņu intervālu aprēķināt nevar\./], [/Tas nenozīmē/, /Periods pēc/]],
    ["1 maiņa, pēc tās pārsniegts", block([...oils(1, 0, 0), row("10.06.2020", "130000", "Bremžu diski")]), [/nobraukti 110 000 km.*vairs nav norādīta\. Tas nenozīmē/], [/bez darbu saraksta/]],
    ["2 maiņas, viss kārtībā", block(oils(2, 25_000, 12)), [/Starp tām ir 25 000 km un 12 mēneši, kas iekļaujas/], [/Tas nenozīmē/]],
    ["2 maiņas, pārsniegts vidū", block([...oils(2, 82_952, 48), row("10.01.2017", "60000", "Apkope")]), [/82 952 km un 48 mēneši, kas pārsniedz ražotāja noteikto intervālu\. (?:Pēc [\d.]+ ierakstu mums pieejamajos datos nav\. )?Tas nenozīmē/, /viens ieraksts bez darbu saraksta \(10\.01\.2017\), un pēc tā nevar/], [/Periods pēc/]],
    ["8 maiņas, viss kārtībā", block(oils(8, 25_000, 12)), [/precīzi identificējamas astoņas dzinēja eļļas maiņas - pirmā 10\.01\.2015 \(20 000 km\), pēdējā 10\.01\.2022 \(195 000 km\)/, /Visi intervāli starp eļļas maiņām iekļaujas/], [/Tas nenozīmē/]],
    ["8 maiņas, viena beigās pārsniegta", block([...oils(7, 25_000, 12), row("10.01.2025", "260000", OIL)]), [/pārsniedz viens no tiem: no 10\.01\.2021 \(170 000 km\) līdz 10\.01\.2025 \(260 000 km\) - 90 000 km un 48 mēneši\. Tas nenozīmē/], [/Visi intervāli/]],
    ["intervāls pielaides robežās (30 405 km)", block(oils(2, 30_405, 17)), [/30 405 km un 17 mēneši, kas praktiski atbilst/], [/pārsniedz/, /Tas nenozīmē/]],
    ["iespējama maiņa (filtra korpuss)", block([...oils(1, 0, 0), row("10.01.2018", "70000", "Eļļas filtra korpuss"), row("10.01.2020", "120000", "Bremžu diski")]), [/eļļas filtra korpusa maiņa \(10\.01\.2018\) - iespējams, veikta arī eļļas maiņa, bet tas nav pierādīts/], []],
  ];

  it.each(CASES)("%s", (_name, b, must, mustNot) => {
    const t = buildOilCommentFromFacts(b, { lang: "lv", nowMs: Date.parse("2022-06-01") })!;
    for (const re of must) expect(t).toMatch(re);
    for (const re of mustNot) expect(t).not.toMatch(re);
    for (const lang of LANGS) assertSound(b, buildOilCommentFromFacts(b, { lang, nowMs: NOW })!, lang);
  });

  it("mainīgs intervāls (BMW CBS): laika pārsniegums nav pārsniegums, laiks nosaukts par orientējošu (03.12)", () => {
    const t = buildOilCommentFromFacts(block(oils(2, 20_000, 30)), { lang: "lv" })!;
    expect(t).toContain("kas pēc nobraukuma iekļaujas ražotāja noteiktajā intervālā. Automašīnai ir mainīgs apkopes intervāls");
    expect(t).not.toContain("pārsniedz");
  });

  it("ražotāja intervāls nav droši zināms (06.12 LAW): bez «pārsniedz», garš posms nosaukts kā fakts ar atrunu", () => {
    const petrol = { model: "BMW 530i", fuel: "Petrol", engineCode: "N52 B30 A" };
    const b = block([...oils(2, 25_000, 12), row("10.01.2020", "150000", "Apkope")], petrol);
    expect(oilCommentOemKnownInCode(b)).toBe(false);
    const t = buildOilCommentFromFacts(b, { lang: "lv", nowMs: NOW })!;
    expect(t.startsWith("Ražotāja intervāls: nav droši zināms.")).toBe(true);
    expect(t).not.toMatch(/pārsniedz|ražotāja noteikt/);
    expect(t).toMatch(/nobraukti 105 000 km.*vairs nav norādīta\. (?:Pēc [\d.]+ ierakstu mums pieejamajos datos nav\. )?Tas nenozīmē/);
    assertSound(b, t, "lv");
    // Ja intervāls ir zināms citādi (AI pirmā rinda) - tikai skaitlis no tās, teksts tāpat no koda.
    const known = buildOilCommentFromFacts(b, { lang: "lv", nowMs: NOW, oemFallback: { km: 25_000, kmMin: null, months: 24 } })!;
    expect(known).toContain("Ražotāja intervāls: 25 000 km / 24 mēn. (N52 B30 A, CBS)");
    expect(known).toContain("iekļaujas ražotāja noteiktajā intervālā");
    // VW komerctransports: skaitli nelieto arī tad, ja to iedod AI.
    const van = block(oils(2, 25_000, 12), { model: "VW Crafter", vinCode: "WV1ZZZ2E0A6000001", engineCode: "" });
    expect(oilCommentOemKnownInCode(van)).toBe(true);
    expect(buildOilCommentFromFacts(van, { oemFallback: { km: 30_000, kmMin: null, months: 24 } })).toContain("nav droši zināms");
  });

  it("admina norma, ražotāja plānotās apkopes (Mercedes A/B), elektroauto un tukši dati", () => {
    const b = block(oils(2, 25_000, 12));
    const admin = { ...b, oilIntervalChart: { rows: [], oemKm: 15_000, oemMonths: 12, highlightOverOem: false, useSavedRows: false } };
    expect(buildOilCommentFromFacts(admin)).toMatch(/^Ražotāja intervāls: 15 000 km \/ 12 mēn\.[\s\S]*pārsniedz ražotāja noteikto intervālu\. Līdz pirmajai redzamajai eļļas maiņai nobraukti 20 000 km, [^.]*\. Tas nenozīmē/);
    const mb = block([row("10.01.2020", "20000", "Apkope A"), row("10.01.2021", "40000", "Apkope B")], { model: "Mercedes-Benz E 220 d", vinCode: "WDD2130041A000001", engineCode: "654.920" });
    expect(buildOilCommentFromFacts(mb)).toContain("ražotāja plānotās apkopes, kas pēc ražotāja programmas ietver motoreļļas un eļļas filtra maiņu");
    const bev = block([row("10.01.2022", "20000", "Apkope")], { model: "BMW i4 eDrive40", fuel: "Electric", engineCode: "HA0001N0" });
    expect(buildOilCommentFromFacts(bev)).toBeNull();
    expect(buildOilCommentFromFacts(emptyAutoRecordsBlock())).toBeNull();
  });

  it("pēc pēdējā ieraksta garš laiks līdz šodienai (01.12 A1): viena piebilde, PDF to nedublē", () => {
    const b = block(oils(2, 25_000, 12));
    const t = buildOilCommentFromFacts(b, { lang: "lv", nowMs: NOW })!;
    expect(count(t, "Pēc pēdējā dīlera ieraksta (10.01.2016) mums pieejamajos datos ierakstu nav")).toBe(1);
    assertSound(b, t, "lv");
  });
});

describe("vecais teksts: vārti krīt, drošības tīkls salabo", () => {
  const gate = (oil: string, commentLang: "lv" | "en" = "lv") => {
    const sourceBlocks = createDefaultSourceBlocks();
    sourceBlocks.auto_records = { ...SAMPLE, oilChangeIntervalNotes: aiExpertSourceCommentToRichHtml(oil), comments: "Komentārs." };
    const job = { vin: VIN, status: "done", error: "", skipTranslate: false, commentLang } as unknown as Parameters<typeof buildDealerQualityGateInput>[0]["job"];
    const g = evaluateDealerQualityGate(buildDealerQualityGateInput({ job, sourceBlocks, pdf: null, nowMs: NOW }));
    return { check: g.checks.find((c) => c.id === "oil_facts")!, verdict: g.verdict };
  };

  it("ēnu vārti: vecais teksts aizturēts, jaunais labi; viens nepareizs skaitlis arī krīt; svešvalodā dublikāts krīt", () => {
    const old = gate(OLD_TEXT);
    expect(old.check).toMatchObject({ state: "fail", severity: "block", place: "oil_notes" });
    expect(old.check.reason).toContain("dažādi skaitļi (12, 9, 10)");
    expect(old.verdict).toBe("would_hold");
    expect(gate(EXPECTED_LV).check.state).toBe("ok");
    expect(gate(EXPECTED_LV.replace("ir 9 dīlera", "ir 12 dīlera")).check.reason).toContain("Tekstā 12 apmeklējumi bez darbu saraksta, kods - 9");
    const en = buildOilCommentFromFacts(SAMPLE, { lang: "en", nowMs: NOW })!;
    expect(gate(`${en} ${OIL_NOT_SKIPPED_NOTE.en}`, "en").check.state).toBe("fail");
    expect(gate(en, "en").check.state).toBe("skip");
  });

  it("piebilžu solis (AI ceļš un PDF) no vecā teksta atstāj vienu atrunu un vienu skaitli 9, faktus nepazaudē", () => {
    const html = aiExpertSourceCommentToRichHtml(OLD_TEXT);
    const out = oilIntervalNotesWithRequiredNotes({ ...SAMPLE, oilChangeIntervalNotes: html }, html, "lv", { nowMs: NOW });
    expect(scanOilThoughts(out)).toMatchObject({ visitCounts: [9] });
    expect(scanOilThoughts(out).notSkipped).toHaveLength(1);
    expect(out).toContain("2017. gada 13. februārī ar nobraukumu 50 056 km");
    expect(out).toContain(`Tas pārsniedz ražotāja intervālu. ${OIL_NOT_SKIPPED_NOTE.lv}`);
    expect(out).not.toContain("apstiprinājums");
  });

  it("ar roku labots etalona teksts («ar ierakstu «Apkope» bez darbu saraksta») PDF paliek vārds vārdā", () => {
    const manual = aiExpertSourceCommentToRichHtml(EXPECTED_LV.replace("apmeklējumi bez darbu", "apmeklējumi ar ierakstu «Apkope» bez darbu"));
    expect(oilIntervalNotesWithRequiredNotes({ ...SAMPLE, oilChangeIntervalNotes: manual }, manual, "lv", { nowMs: NOW })).toBe(manual);
  });

  it("riski / kopsavilkums: atkārtota atruna un apmeklējumi - viens teikums; ar roku rakstītu neizņem; citu faktu nepazaudē", () => {
    const risk = `Dzinēja eļļa\nPēc 13.02.2018 eļļas maiņa dīlera datos nav redzama, un tas pārsniedz ražotāja eļļas intervālu. ${OIL_NOT_SKIPPED_NOTE.lv} Dīlera datos ir 12 apkopes bez darbu apraksta.\n\nTurbokompresors\nTurbīna nolietojas. Tas nenozīmē, ka eļļas maiņa nav veikta. Ir arī 10 ieraksti bez darbu saraksta.`;
    const out = applyExpertFieldGuards(risk);
    expect(findOilThoughtProblem(out)).toBeNull();
    expect(out).toContain("Turbokompresors\nTurbīna nolietojas.");
    expect(dedupeOilThoughts(risk, risk)).toBe(risk);
    const gearbox = `${OIL_NOT_SKIPPED_NOTE.lv} Tas nenozīmē, ka kārbas eļļas maiņa nav veikta.`;
    expect(dedupeOilThoughts(gearbox)).toBe(gearbox);
    const facts = "Ir 9 ieraksti bez darbu saraksta. Ieraksts 05.05.2020 ar 91 234 km ir bez darbu apraksta.";
    expect(dedupeOilThoughts(facts)).toBe(facts);
    expect(findOilThoughtProblem(facts)?.reason).toContain("2 reizes");
  });

  it("pirms PDF: brīdinājums par atkārtojumu, etalonam - nav", () => {
    const ids = (text: string) => checkLawLint([{ label: "Eļļas maiņas intervāli", text } as never]).map((f) => f.id);
    expect(ids(OLD_TEXT).join(" ")).toContain("law_oil_thought_repeat");
    expect(ids(EXPECTED_LV).filter((id) => id.includes("oil"))).toEqual([]);
  });

  it("faktu pārbaude («Pārbaude») koda tekstam neatrod pretrunas - arī «vairs nav norādīta»", () => {
    const sourceBlocks = createDefaultSourceBlocks();
    sourceBlocks.auto_records = { ...SAMPLE, oilChangeIntervalNotes: EXPECTED_LV };
    const facts = buildCanonicalFacts({ sourceBlocks });
    const flags = [
      ...checkCommentContradictions({ text: EXPECTED_LV, field: "auto_records:oil", facts, sourceBlocks }),
      ...checkAiCommentFacts({ text: EXPECTED_LV, contextText: facts.sheet, field: "auto_records:oil" }).flags,
    ];
    expect(dropContextExemptFlags(flags).map((f) => `${f.id ?? ""} ${f.kind}: ${f.message}`)).toEqual([]);
  });

  it("AI faktu lapās tas pats skaitlis (9), ne 12 rindas par visu vēsturi", () => {
    const sourceBlocks = createDefaultSourceBlocks();
    sourceBlocks.auto_records = SAMPLE;
    const facts = `${buildDealerCodeFactsForPrompt(sourceBlocks, NOW)}\n${buildEngineOilFactsLines(sourceBlocks, { nowMs: NOW })!.join("\n")}`;
    expect(facts.match(/Dīlera apmeklējumi bez darbu saraksta: (\d+)/g)).toEqual(Array(2).fill("Dīlera apmeklējumi bez darbu saraksta: 9"));
    expect(oilExceededIntervalsForBlock({ ...SAMPLE, oilChangeIntervalNotes: EXPECTED_LV })[0]!.genericDates).toHaveLength(9);
  });
});

describe("dīlera komentārs: dīkstāve un ievades kļūdas no koda", () => {
  const rows = SAMPLE.serviceWorks!;
  const AI = `Virsbūves darbi
07.12.2014 (2 242 km): bagāžnieka vāks.

Ierakstos fiksētas divas nobraukuma neatbilstības
2017. gada 14. novembrī ievadīts 1 km, lai gan 2017. gada 2. novembrī bija fiksēti 64 886 km. 2017. gada 28. novembrī reģistrēti 633 km, lai gan 2017. gada 14. novembrī bija fiksēti 65 519 km. Tie ir divi atsevišķi rādījumi ārpus laika secības, un tos var vērtēt kā ievades kļūdas.`;

  it("1 km un 633 km nepārrauj dīkstāves ķēdi", () => {
    expect(serviceStandstills(rows)).toEqual([{ kind: "service", fromDate: "14.11.2017", toDate: "21.12.2017", weeks: 5 }]);
    expect(odometerEntryErrors(rows).map((e) => e.km)).toEqual([1, 633]);
    // Īsts kritums, kas neatgūstas, nav ievades kļūda.
    expect(odometerEntryErrors([row("01.01.2018", "150000", ""), row("01.01.2019", "15000", ""), row("01.01.2020", "30000", "")])).toEqual([]);
  });

  it("neveikls AI apraksts -> viens teikums; dīkstāve pievienota; idempotenti", () => {
    const out = ensureDealerCommentCodeFacts(AI, rows, "lv");
    expect(out).toBe(`Virsbūves darbi
07.12.2014 (2 242 km): bagāžnieka vāks.

Divi nobraukuma rādījumi neiederas hronoloģijā
14.11.2017 ierakstīts 1 km un 28.11.2017 - 633 km, lai gan tajā pašā laikā automašīnai fiksēti ap 65 500 km. Visticamāk, tās ir ievades kļūdas: pārējos ierakstos nobraukums secīgi pieaug līdz 238 500 km (07.12.2025).

No 14.11.2017 līdz 21.12.2017 nobraukums nav mainījies
Abos datumos fiksēti 65 519 km, starp tiem ir 5 nedēļas. 21.12.2017 dīlera datos ir arī ieraksts par maiņas auto. Iemesls datos nav redzams.`);
    expect(ensureDealerCommentCodeFacts(out, rows, "lv")).toBe(out);
  });

  it.each(LANGS)("%s: bez kļūdainiem rādījumiem un dīkstāves tekstu nemaina, ar tiem - klienta valodā", (lang) => {
    const clean = [row("01.01.2019", "10000", "Apkope"), row("01.01.2020", "25000", "Apkope")];
    expect(ensureDealerCommentCodeFacts("Text.", clean, lang)).toBe("Text.");
    const out = ensureDealerCommentCodeFacts("Text.", rows, lang);
    expect(out).toContain("65 519");
    expect(out).toContain("633");
    if (lang !== "lv") expect(out).not.toMatch(/[āčēģīķļņšūž]/iu);
    expect(ensureDealerCommentCodeFacts(out, rows, lang)).toBe(out);
  });
});
