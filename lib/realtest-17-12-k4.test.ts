/**
 * 17.12.2026 Vivaro FlashMax (manual_order_…1cuc61): noslēguma pārbaude strādāja pret likumiem + odometra anomālija.
 * Teksti no prod (bez personas datiem).
 */
import { describe, expect, it } from "vitest";
import {
  FLASH_MAX_FINAL_REVIEW_SYSTEM,
  buildFlashMaxReviewUserPrompt,
  parseFlashMaxReviewResponse,
} from "@/lib/flash-max-final-review";
import { codeProtectedSentencesIn, isCodeProtectedSentence } from "@/lib/code-protected-sentences";
import { REPORT_CLOSING_TEXT, reportClosingSignalsFromFacts, selectReportClosingScenario } from "@/lib/report-closing-sentence";
import { COUNTRY_NEXT_STEP_TABLE, resolveReportNextStep } from "@/lib/report-next-step-by-country";
import {
  classifyLowOdometerReadings,
  enforceOdometerLowReadingText,
  odometerLowReadingSentenceLv,
} from "@/lib/odometer-isolated-low";
import { buildMileageRateSegments } from "@/lib/mileage-rate-segments";
import { runDeterministicCritic } from "@/lib/ai-critic";
import { AI_ODOMETER_DROP_RULES } from "@/lib/provin-style-canon";

const OPENING = REPORT_CLOSING_TEXT.clear_with_recommendations;
const DE_STEP = COUNTRY_NEXT_STEP_TABLE.DE!.sentenceLv;

const VIVARO_SUMMARY = `${OPENING}

Automašīna līdz 2024. gadam ekspluatēta Vācijā, kopš 2024. gada reģistrēta Latvijā. Nobraukuma pieaugums ir vienmērīgs, manipulāciju pazīmju nav.

${DE_STEP}

Vēsturē fiksēts viens priekšpuses remonts 2014. gadā.`;

const FIELDS = [{ id: "summary", label: "3. Kopsavilkums", text: VIVARO_SUMMARY }];

describe("1) noslēguma pārbaude nemaina koda ieliktos teikumus", () => {
  it("secinājums un DE solis ir aizsargāti; uzvednē saraksts PROTECTED SENTENCES + valstu tabula", () => {
    expect(isCodeProtectedSentence(OPENING)).toBe(true);
    expect(isCodeProtectedSentence(DE_STEP)).toBe(true);
    expect(isCodeProtectedSentence("Vidējais temps: Vācijā ap 22 000 km gadā, Latvijā ap 14 000 km gadā.")).toBe(true);
    expect(isCodeProtectedSentence("M9R dzinējam ir sadales ķēde.")).toBe(true);
    expect(codeProtectedSentencesIn(VIVARO_SUMMARY)).toEqual([OPENING, DE_STEP]);
    const prompt = buildFlashMaxReviewUserPrompt(FIELDS, "FAKTI");
    expect(prompt).toContain("PROTECTED SENTENCES");
    expect(prompt).toContain(OPENING);
    expect(prompt).toContain("COUNTRY DOCUMENT TABLE");
    expect(prompt).toMatch(/DE: HU apskašu protokoli \(TÜV \/ GTÜ \/ DEKRA\)/);
    expect(FLASH_MAX_FINAL_REVIEW_SYSTEM).toContain("NOT a verdict (Nils 07.12 / 17.12)");
  });

  it("Opus ieteikumi pret secinājumu («verdikts») un DE soli («nepamatots») tiek atmesti; citi paliek", () => {
    const raw = JSON.stringify({
      findings: [
        { field: "summary", kind: "verdikts", reason: "Pirkuma verdikts.", find: OPENING, replace: "Datos ir punkti, ko vērts pārbaudīt." },
        {
          field: "summary",
          kind: "nepamatots",
          reason: "Avotos nav.",
          find: "Centrāla reģistra Vācijā nav, tos var saņemt tikai no iepriekšējā īpašnieka vai pārdevēja.",
          replace: "Klātienē ieteicams pārbaudīt, vai pieejami šo periodu apliecinoši dokumenti.",
        },
        { field: "summary", kind: "valoda", reason: "Gramatika.", find: "viens priekšpuses remonts", replace: "viens priekšdaļas remonts" },
      ],
    });
    const out = parseFlashMaxReviewResponse(raw, FIELDS);
    expect(out.map((f) => f.kind)).toEqual(["valoda"]);
  });

  it("deterministiskais critic arī neaiztiek nākamā soļa teikumu (Car-Pass nav «avota nosaukums»)", () => {
    const be = COUNTRY_NEXT_STEP_TABLE.BE!.sentenceLv;
    const f = runDeterministicCritic([{ id: "summary", label: "K", text: `${OPENING}\n\n${be}` }], { evidenceText: "", intermediary: false });
    expect(f.filter((x) => x.find.includes("Car-Pass"))).toEqual([]);
  });
});

describe("2) DE solis nosauc konkrētus dokumentus", () => {
  it("HU apskašu protokoli (TÜV, GTÜ, DEKRA) un servisa grāmatiņa vai rēķini", () => {
    expect(DE_STEP).toContain("HU apskašu protokoli (TÜV, GTÜ, DEKRA)");
    expect(DE_STEP).toContain("servisa grāmatiņa vai rēķini");
    expect(COUNTRY_NEXT_STEP_TABLE.DE!.stepLv).toContain("centrāla nobraukuma reģistra Vācijā nav");
    const de = resolveReportNextStep({ dropCountryIso: "DE", longestGapMonths: 0 }).steps[0]!;
    expect(de.keyRe.test("DEKRA protokoli")).toBe(true);
    // 4. kārta: agrāk /T[ÜU]V/i ķēra «aptuveni» - teikums ar nobraukumu tika izmests kā «cits nākamais solis».
    expect(de.keyRe.test("pieaudzis par 36 143 km, kas atbilst aptuveni 3 000 km gadā")).toBe(false);
  });
});

/** Vivaro rādījumi (DE dīleris, CSDD ārvalstu DE, LV). */
const VIVARO_READINGS = [
  { date: "14.03.2014", km: 48411 },
  { date: "19.05.2015", km: 72276 },
  { date: "28.10.2016", km: 107314 },
  { date: "12.01.2018", km: 133309 },
  { date: "08.08.2018", km: 148053 },
  { date: "20.03.2020", km: 90409 },
  { date: "16.03.2022", km: 214553 },
  { date: "10.04.2024", km: 254062 },
  { date: "05.11.2026", km: 266163 },
];
const BMW_READINGS = [
  { date: "26.10.2015", km: 7298 },
  { date: "13.09.2017", km: 113960 },
  { date: "27.09.2017", km: 111011 },
  { date: "28.10.2017", km: 113974 },
  { date: "02.06.2022", km: 204063 },
  { date: "01.05.2023", km: 230000 },
  { date: "22.08.2023", km: 215078 },
  { date: "06.09.2024", km: 244636 },
  { date: "12.10.2026", km: 283685 },
];

describe("3) odometra anomālija pēc trajektorijas", () => {
  it("Vivaro: 20.03.2020 90 409 km - izolēts zems rādījums (secība atgriežas iepriekšējā līknē)", () => {
    const lows = classifyLowOdometerReadings(VIVARO_READINGS);
    expect(lows).toEqual([expect.objectContaining({ kind: "isolated_low", date: "20.03.2020", km: 90409, prevKm: 148053, nextKm: 214553 })]);
    expect(odometerLowReadingSentenceLv(lows[0]!)).toBe(
      "20.03.2020 rādījums (90 409 km) neiekļaujas pārējo rādījumu secībā. Tā kā turpmākie rādījumi turpina iepriekšējo līkni, visticamāk, tā ir ieraksta kļūda, taču ieteicams pārbaudīt šī perioda dokumentus un diagnostikā salīdzināt nobraukumu vadības blokos.",
    );
  });

  it("BMW: 230 000 -> 215 078 km - īsts samazinājums (secība turpinās no zemākā līmeņa); dīlera troksnis < 5 000 km nav anomālija", () => {
    const lows = classifyLowOdometerReadings(BMW_READINGS);
    expect(lows).toEqual([expect.objectContaining({ kind: "real_drop", km: 215078, prevKm: 230000 })]);
    expect(odometerLowReadingSentenceLv(lows[0]!)).toContain("tas ir nobraukuma samazinājums par 14 922 km");
  });

  it("kopsavilkums: «manipulāciju pazīmju nav» ārā, kanonisks teksts 2. rindkopā", () => {
    const lows = classifyLowOdometerReadings(VIVARO_READINGS);
    const out = enforceOdometerLowReadingText(VIVARO_SUMMARY, lows, { insertParagraph: 1 });
    expect(out).not.toMatch(/manipulāciju pazīmju nav|vienmērīgs, /);
    const p2 = out.split("\n\n")[1]!;
    expect(p2).toContain("20.03.2020 rādījums (90 409 km) neiekļaujas pārējo rādījumu secībā.");
    expect(out.split("\n\n")[0]).toBe(OPENING);
    expect(enforceOdometerLowReadingText(out, lows, { insertParagraph: 1 })).toBe(out);
  });

  it("nobraukuma lauks: kategorisks «visticamāk ievades kļūda» -> kanonisks teksts ar ieteikumu", () => {
    const lows = classifyLowOdometerReadings(VIVARO_READINGS);
    const t = "Nobraukums pieaug loģiski. 20.03.2020 fiksētais 90 409 km rādījums ir ievades kļūda.";
    const out = enforceOdometerLowReadingText(t, lows, { insertParagraph: 0 });
    expect(out).toContain("taču ieteicams pārbaudīt šī perioda dokumentus");
    expect(out).not.toContain("ir ievades kļūda");
  });

  it("izolētais rādījums tempos netiek ņemts; secinājums - «ir punkti, ko vērts pārbaudīt»", () => {
    const withLow = buildMileageRateSegments(VIVARO_READINGS);
    expect(withLow.hasDrop).toBe(true); // bez izslēgšanas - tempi netiek rēķināti
    const excluded = buildMileageRateSegments(VIVARO_READINGS, { excludeKeys: new Set(["90409|20.03.2020"]) });
    expect(excluded.hasDrop).toBe(false);
    const s = reportClosingSignalsFromFacts({
      rollbacks: [],
      odometerAnomaly: false,
      carverticalMileageWarning: false,
      registryStatusLines: [],
      reportIncidentCount: 0,
      damageEvidence: { total: 0, hasDealerBodyOrGlassWork: false, rows: [] },
      suspectedEntryErrors: [],
      alertBannerTexts: [],
      odometerLowReadings: classifyLowOdometerReadings(VIVARO_READINGS),
    });
    expect(selectReportClosingScenario(s)).toBe("clear_with_recommendations");
  });

  it("kanons vairs nesaka kategoriski «visticamāk ievades kļūda.»", () => {
    expect(AI_ODOMETER_DROP_RULES).not.toContain("visticamāk ievades kļūda.”");
    expect(AI_ODOMETER_DROP_RULES).toContain("ODOMETRA ANOMĀLIJA");
  });
});

describe("4) noslēguma pārbaudes kritēriji saskan ar 17.12 kanonu", () => {
  it("prompts: secinājums pirmais, viens nākamais solis, B2B bez riska rindkopas, «šajā nobraukuma posmā», bez km diapazoniem", () => {
    for (const s of [
      "the conclusion is the FIRST paragraph",
      "exactly ONE next step",
      "B2B summary has NO technical risk paragraph",
      "šajā nobraukuma posmā var parādīties",
      "manipulāciju pazīmju nav",
    ]) {
      expect(FLASH_MAX_FINAL_REVIEW_SYSTEM).toContain(s);
    }
    expect(FLASH_MAX_FINAL_REVIEW_SYSTEM).not.toMatch(/a final "verdict" \/ "conclusion" word/);
  });
});
