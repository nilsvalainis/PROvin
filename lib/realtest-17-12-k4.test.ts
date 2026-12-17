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

describe("3) odometra anomālija: vairākas versijas ar intensitāti, bez «visticamāk» (Nils 17.12)", () => {
  const VIV_TEXT =
    "20.03.2020 rādījums (90 409 km) ir par 57 644 km zemāks nekā 08.08.2018 ierakstā (148 053 km). Datos nav pierādījumu, kas apstiprinātu vai izslēgtu kādu no iespējamajiem skaidrojumiem: ieraksta kļūda - ja faktiskais rādījums bija ap 190 409 km, secība ir vienmērīga (12 000-26 000 km gadā); odometra korekcija pirms 03.2020 - tad no 03.2020 līdz 03.2022 rādījums pieaudzis par 124 144 km (~62 000 km gadā), un faktiskais nobraukums var būt ievērojami lielāks par rādīto; mēraparāta nomaiņa vai remonts ap šo laiku. Ieteicams pieprasīt servisa un apskašu dokumentus par periodu 08.2018-03.2022 un diagnostikā salīdzināt nobraukumu vairākos vadības blokos.";

  it("Vivaro: 20.03.2020 90 409 km - versijas (iztrūkstošs cipars 190 409, korekcija, mēraparāts) ar tempiem", () => {
    const lows = classifyLowOdometerReadings(VIVARO_READINGS);
    expect(lows).toEqual([expect.objectContaining({ kind: "isolated_low", date: "20.03.2020", km: 90409, prevKm: 148053, nextKm: 214553 })]);
    const t = odometerLowReadingSentenceLv(lows[0]!);
    expect(t).toBe(VIV_TEXT);
    expect(t).not.toMatch(/visticamāk/);
  });

  it("BMW: 230 000 -> 215 078 km (turpinās no zemākā līmeņa) - tās pašas versijas bez apgalvojuma, bez iztrūkstošā cipara versijas", () => {
    const lows = classifyLowOdometerReadings(BMW_READINGS);
    expect(lows).toEqual([expect.objectContaining({ kind: "real_drop", km: 215078, prevKm: 230000 })]);
    const t = odometerLowReadingSentenceLv(lows[0]!);
    expect(t).toMatch(/^22\.08\.2023 rādījums \(215 078 km\) ir par 14 922 km zemāks nekā 01\.05\.2023 ierakstā \(230 000 km\)\./);
    expect(t).toContain("Datos nav pierādījumu, kas apstiprinātu vai izslēgtu");
    expect(t).toContain("odometra korekcija pirms 08.2023 - tad no 08.2023 līdz 09.2024 rādījums pieaudzis par 29 558 km");
    expect(t).toContain("mēraparāta nomaiņa vai remonts ap šo laiku");
    expect(t).not.toMatch(/ieraksta kļūda - ja faktiskais|visticamāk|tas ir nobraukuma samazinājums/);
  });

  it("SKAIDRA ievades kļūda (tā paša avota rādījumi abās pusēs ≤ 6 mēn.) - nav šeit, paliek esošajā loģikā", () => {
    const dealer = [
      { date: "10.01.2018", km: 120000, source: "OFICIĀLĀ DĪLERA DATI" },
      { date: "15.03.2018", km: 12500, source: "OFICIĀLĀ DĪLERA DATI" },
      { date: "20.05.2018", km: 128000, source: "OFICIĀLĀ DĪLERA DATI" },
      { date: "20.05.2019", km: 150000, source: "CSDD" },
    ];
    expect(classifyLowOdometerReadings(dealer)).toEqual([]);
    // tas pats, bet dažādi avoti / gadi atstarpē - neskaidrs, versijas
    const mixed = dealer.map((r, i) => (i === 1 ? { ...r, source: "CSDD ārvalstu" } : r));
    expect(classifyLowOdometerReadings(mixed)).toHaveLength(1);
    // dīlera rādījumi ar 2-3 tūkst. km troksni (< 5 000 km) nav anomālija
    expect(classifyLowOdometerReadings(BMW_READINGS.filter((r) => r.km !== 215078))).toEqual([]);
  });

  it("kopsavilkums: «manipulāciju pazīmju nav» ārā, kanonisks teksts 2. rindkopā; idempotents", () => {
    const lows = classifyLowOdometerReadings(VIVARO_READINGS);
    const out = enforceOdometerLowReadingText(VIVARO_SUMMARY, lows, { insertParagraph: 1 });
    expect(out).not.toMatch(/manipulāciju pazīmju nav/);
    expect(out.split("\n\n")[1]).toContain(VIV_TEXT);
    expect(out.split("\n\n")[0]).toBe(OPENING);
    expect(enforceOdometerLowReadingText(out, lows, { insertParagraph: 1 })).toBe(out);
  });

  it("nobraukuma lauks / noslēguma pārbaude: «visticamāk ievades kļūda» par šo rādījumu -> kanonisks versiju teksts", () => {
    const lows = classifyLowOdometerReadings(VIVARO_READINGS);
    const t = "Nobraukums pieaug loģiski. 20.03.2020 fiksētais 90 409 km rādījums visticamāk ir ievades kļūda.";
    const out = enforceOdometerLowReadingText(t, lows, { insertParagraph: 0 });
    expect(out).toBe(`Nobraukums pieaug loģiski. ${VIV_TEXT}`);
    // noslēguma pārbaude nedrīkst pārvērst par vienu versiju
    const fields = [{ id: "mileage", label: "Nobraukums", text: out }];
    const raw = JSON.stringify({
      findings: [
        {
          field: "mileage",
          kind: "nepamatots",
          reason: "Pārāk plaši.",
          find: "Datos nav pierādījumu, kas apstiprinātu vai izslēgtu kādu no iespējamajiem skaidrojumiem",
          replace: "Visticamāk tā ir ievades kļūda",
        },
      ],
    });
    expect(parseFlashMaxReviewResponse(raw, fields)).toEqual([]);
    expect(FLASH_MAX_FINAL_REVIEW_SYSTEM).toContain("Never reduce it to one version");
  });

  it("izolētais rādījums tempos netiek ņemts; secinājums (5. kārta) - «Datos ir punkts, kas jāpārbauda: …»", () => {
    const withLow = buildMileageRateSegments(VIVARO_READINGS);
    expect(withLow.hasDrop).toBe(true);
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
    // 17.12 (5. kārta): neskaidra anomālija nav «būtiski šķēršļi … netika konstatēti».
    expect(selectReportClosingScenario(s)).toBe("check_in_person");
  });

  it("kanons: versijas, nekad viena; skaidrām kļūdām esošais teikums paliek", () => {
    expect(AI_ODOMETER_DROP_RULES).toContain("nekad nepārvērt par vienu versiju");
    expect(AI_ODOMETER_DROP_RULES).toContain("visticamāk ievades kļūda.”");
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

describe("5) BMW tipa kritums: versiju princips kanonā un neitrāla PDF birka (Nils 17.12, A)", () => {
  it("kanons: kritums = anomālija ar versijām, nevis «manipulācija»", () => {
    expect(AI_ODOMETER_DROP_RULES).toContain("Kritums ir ANOMĀLIJA");
    expect(AI_ODOMETER_DROP_RULES).not.toMatch(/Kritums ir „odometra manipulācija”/);
  });
  it("secinājums nenosauc cēloni: «nobraukuma anomālija», ne «samazinājums»", () => {
    const s = reportClosingSignalsFromFacts({
      rollbacks: [{ fromKm: 230000, toKm: 215078, fromCountry: "Vācija", toCountry: "Latvija" }],
      odometerAnomaly: false,
      carverticalMileageWarning: false,
      registryStatusLines: [],
      reportIncidentCount: 0,
      damageEvidence: { total: 0, hasDealerBodyOrGlassWork: false, rows: [] },
      suspectedEntryErrors: [],
      alertBannerTexts: [],
    });
    expect(selectReportClosingScenario(s)).toBe("serious");
  });
});
