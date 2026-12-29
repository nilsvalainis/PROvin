/**
 * 17.12.2026 reālā FlashMax pārbaude (Opel Vivaro AUDITS, BMW 530d B2B, Urus CSDD izziņa) - 6. kārta.
 * Dati saīsināti, bez personas datiem un VIN.
 */
import { describe, expect, it } from "vitest";
import { buildPdfMileageHistoryChartSvg, buildPdfMileageHistoryModel } from "@/lib/pdf-mileage-history";
import type { UnifiedMileageRow } from "@/lib/unified-mileage";
import {
  classifyLowOdometerReadings,
  enforceOdometerLowReadingText,
  odometerLowReadingSentenceLv,
  sentencesAreSimilar,
} from "@/lib/odometer-isolated-low";
import { applyReportOpeningSentence, reportClosingSignalsFromFacts, resolveReportClosing } from "@/lib/report-closing-sentence";
import { SUMMARY_HARD_MAX_CHARS, enforceSingleNextStep, postprocessSummaryText } from "@/lib/summary-postprocess";
import { COUNTRY_NEXT_STEP_TABLE } from "@/lib/report-next-step-by-country";
import { isCodeProtectedSentence } from "@/lib/code-protected-sentences";
import { findLostManualFacts } from "@/lib/ai-field-origin";
import { AI_ODOMETER_DROP_RULES } from "@/lib/provin-style-canon";
import {
  CSDD_PAID_LOGIN_WAIT_MS,
  CSDD_PAID_RETRY_MS,
  csddPaidAutoJobOpen,
  csddPaidAutoPlate,
  csddPaidAutoStatusLv,
  decideCsddPaidAutoAction,
  normalizeCsddPaidAutoJob,
  type CsddPaidAutoJob,
} from "@/lib/csdd-paid-auto-logic";
import { isTransitLikePlate, resolvePaidQuery } from "@/lib/ecsdd-paid-logic";
import { CSDD_SMS_TRIGGER_SUBJECT, csddSmsTriggerSubject } from "@/lib/email/send-transactional";
import { csddFuelOverrideForVendor } from "@/lib/dealer-vehicle-info-en";
import { applyCopilotActions } from "@/lib/admin-copilot-apply";
import { createDefaultSourceBlocks } from "@/lib/admin-source-blocks";
import type { CopilotAction } from "@/lib/admin-copilot-types";

const row = (so: number, iso: string, km: number, src: string, country: string): UnifiedMileageRow =>
  ({
    date: iso.split("-").reverse().join("."),
    odometer: String(km),
    country,
    sortableTime: Date.parse(iso),
    sourceOrder: so,
    sourceLabel: src,
  }) as UnifiedMileageRow;

const VIVARO = [
  row(0, "2018-08-08", 148_053, "OFICIĀLĀ DĪLERA DATI", "Vācija"),
  row(1, "2020-03-20", 90_409, "CSDD ārvalstu", "Vācija"),
  row(2, "2022-03-16", 214_553, "CSDD ārvalstu", "Vācija"),
  row(3, "2024-04-10", 254_062, "CSDD ārvalstu", "Vācija"),
];
const BMW = [
  row(0, "2021-03-10", 190_000, "DE dīleris", "Vācija"),
  row(1, "2023-05-15", 230_000, "DE dīleris", "Vācija"),
  row(2, "2023-08-22", 215_078, "CSDD", "Latvija"),
  row(3, "2024-02-20", 222_000, "CSDD", "Latvija"),
  row(4, "2025-08-20", 262_000, "CSDD", "Latvija"),
];

function svgParts(svg: string) {
  const num = (s: string) => Number(s);
  const lines = [...svg.matchAll(/<polyline class="pdf-mh-line" points="([^"]+)"/g)].map((m) =>
    m[1]!.split(" ").map((p) => p.split(",").map(num) as [number, number]),
  );
  const drops = [...svg.matchAll(/<line class="pdf-mh-drop" x1="([\d.]+)" y1="([\d.]+)" x2="([\d.]+)" y2="([\d.]+)"/g)].map((m) =>
    [num(m[1]!), num(m[2]!), num(m[3]!), num(m[4]!)] as const,
  );
  return { lines, drops };
}

describe("1) PDF grafiks: kritums lauž līkni (makets A), nav «punkts ārpus līknes»", () => {
  it("Vivaro: sarkans posms 2018 -> 2020 lejup, zilā līkne turpinās no 90 409 (V)", () => {
    const m = buildPdfMileageHistoryModel(VIVARO);
    const svg = buildPdfMileageHistoryChartSvg(VIVARO, m);
    const { lines, drops } = svgParts(svg);
    expect(drops).toHaveLength(1);
    const [x1, y1, x2, y2] = drops[0]!;
    expect(x2).toBeGreaterThan(x1);
    expect(y2).toBeGreaterThan(y1); // SVG Y uz leju = mazāk km
    // Zilā līkne sākas tieši krituma punktā un iet uz augšu.
    expect(lines).toHaveLength(1);
    const [first, second] = lines[0]!;
    expect(first![0]).toBeCloseTo(x2, 1);
    expect(first![1]).toBeCloseTo(y2, 1);
    expect(second![1]).toBeLessThan(first![1]);
    // Vecā raustītā vertikālā svītra vairs nav.
    expect(svg).not.toMatch(/stroke="#8A1C1C"[^>]*stroke-dasharray/);
  });

  it("BMW: līkne līdz 230 000, sarkans kritums, tad līkne turpinās no 215 078 (arī ar zemākiem rādījumiem pēc tam)", () => {
    const m = buildPdfMileageHistoryModel(BMW);
    const { lines, drops } = svgParts(buildPdfMileageHistoryChartSvg(BMW, m));
    expect(lines).toHaveLength(2);
    expect(drops).toHaveLength(1);
    const before = lines[0]!;
    const after = lines[1]!;
    expect(drops[0]![0]).toBeCloseTo(before[before.length - 1]![0], 1);
    expect(drops[0]![2]).toBeCloseTo(after[0]![0], 1);
    expect(after).toHaveLength(3);
  });

  it("skaidra ievades kļūda (tā paša avota ≤ 6 mēn. kaimiņi) paliek ārpus līknes - nav sarkana posma", () => {
    const rows = [
      row(0, "2020-01-10", 150_000, "OFICIĀLĀ DĪLERA DATI", "Vācija"),
      row(1, "2020-03-15", 90_000, "OFICIĀLĀ DĪLERA DATI", "Vācija"),
      row(2, "2020-05-20", 156_000, "OFICIĀLĀ DĪLERA DATI", "Vācija"),
      row(3, "2021-05-20", 170_000, "OFICIĀLĀ DĪLERA DATI", "Vācija"),
    ];
    const m = buildPdfMileageHistoryModel(rows);
    const { lines, drops } = svgParts(buildPdfMileageHistoryChartSvg(rows, m));
    expect(drops).toHaveLength(0);
    expect(lines).toHaveLength(1);
    expect(lines[0]!.length).toBe(3);
  });
});

const OPEL_LOWS = classifyLowOdometerReadings([
  { date: "08.08.2018", km: 148_053, source: "DE dīleris", country: "Vācija" },
  { date: "20.03.2020", km: 90_409, source: "CSDD ārvalstu", country: "Vācija" },
  { date: "16.03.2022", km: 214_553, source: "CSDD ārvalstu", country: "Vācija" },
  { date: "10.04.2024", km: 254_062, source: "CSDD ārvalstu", country: "Vācija" },
]);
const BMW_LOWS = classifyLowOdometerReadings([
  { date: "10.03.2021", km: 190_000, source: "DE dīleris", country: "Vācija" },
  { date: "15.05.2023", km: 230_000, source: "DE dīleris", country: "Vācija" },
  { date: "01.08.2023", km: 215_078, source: "carVertical", country: "Latvija", dayPrecise: false },
  { date: "22.08.2023", km: 215_078, source: "CSDD", country: "Latvija" },
  { date: "20.08.2025", km: 262_000, source: "CSDD", country: "Latvija" },
]);

const closingSignals = (over: Partial<Parameters<typeof reportClosingSignalsFromFacts>[0]>) =>
  reportClosingSignalsFromFacts({
    rollbacks: [],
    odometerAnomaly: false,
    carverticalMileageWarning: false,
    registryStatusLines: [],
    reportIncidentCount: 0,
    damageEvidence: { total: 0, hasDealerBodyOrGlassWork: false, rows: [] },
    suspectedEntryErrors: [],
    alertBannerTexts: [],
    ...over,
  });

describe("2) kopsavilkumā paliek koda secinājums (Opel, BMW)", () => {
  it("Opel: «Datos ir punkts, kas jāpārbauda: 20.03.2020 …» netiek izmests kā modeļa pārfrāze", () => {
    const closing = resolveReportClosing(closingSignals({ odometerLowReadings: OPEL_LOWS }));
    expect(closing.sentence).toContain("20.03.2020");
    const model = "Auto vēsture: DE dīleris līdz 2018. gadam, tad Vācijas reģistrs.\n\nVidējais temps ap 20 000 km gadā.";
    const out = postprocessSummaryText(applyReportOpeningSentence(model, closing.sentence), {
      variant: "PRIVĀTS",
      odometerLowReadings: OPEL_LOWS,
    });
    expect(out.startsWith(closing.sentence)).toBe(true);
    expect(out).toContain(odometerLowReadingSentenceLv(OPEL_LOWS[0]!));
  });

  it("BMW: «Datos fiksēts nobraukuma samazinājums pēc ievešanas Latvijā (230 000 -> 215 078 km)» paliek pirmais", () => {
    const closing = resolveReportClosing(
      closingSignals({ rollbacks: [{ fromKm: 230000, toKm: 215078, fromCountry: "Vācija", toCountry: "Latvija" }] }),
      "B2B",
    );
    const out = postprocessSummaryText(applyReportOpeningSentence("Auto ievests no Vācijas 2023. gadā.", closing.sentence), {
      variant: "B2B",
      odometerLowReadings: BMW_LOWS,
    });
    expect(out.split("\n\n")[0]).toBe(closing.sentence);
    expect(closing.sentence).toMatch(/^Datos fiksēts nobraukuma samazinājums pēc ievešanas Latvijā \(230 000 -> 215 078 km\)/);
  });
});

describe("3) «Ieteicams pieprasīt servisa un apskašu dokumentus…» nav dublēts", () => {
  const canon = odometerLowReadingSentenceLv(OPEL_LOWS[0]!);

  it("modeļa līdzīgais teikums ar citu periodu ārā, kanons vienreiz", () => {
    const text = `${canon}\n\nIeteicams pieprasīt servisa un apskašu dokumentus par periodu no 2018. līdz 2022. gadam un pārbaudīt nobraukumu diagnostikā.`;
    const out = enforceOdometerLowReadingText(text, OPEL_LOWS, { insertParagraph: 0 });
    expect(out).not.toMatch(/Ieteicams pieprasīt servisa/);
    expect(out).toContain(canon);
  });

  it("modelis ierakstīja tikai kanona pēdējo teikumu - kanons ielikts vienreiz, bez dublikāta", () => {
    const last = canon.slice(canon.indexOf("Diagnostikā ieteicams"));
    const text = `Vēsture: DE dīleris, Vācijas reģistrs.\n\nCiti fakti. ${last}`;
    const out = enforceOdometerLowReadingText(text, OPEL_LOWS, { insertParagraph: 1 });
    expect(out.match(/Diagnostikā ieteicams/g)).toHaveLength(1);
    expect(out).toContain(canon);
  });

  it("kanons divreiz -> vienreiz; līdzība nesajauc citu teikumu", () => {
    const out = enforceOdometerLowReadingText(`${canon}\n\n${canon}`, OPEL_LOWS, { insertParagraph: 0 });
    expect(out.split(canon)).toHaveLength(2);
    expect(sentencesAreSimilar("Diagnostikā ieteicams salīdzināt nobraukumu vairākos elektroniskajos vadības blokos.", canon.slice(canon.indexOf("Diagnostikā")))).toBe(true);
    expect(sentencesAreSimilar("Bremžu diski nomainīti 2021. gadā pie dīlera.", canon.slice(canon.indexOf("Diagnostikā")))).toBe(false);
  });
});

describe("Nila 25.12 vienkāršotais odometra teksts (Opel kopsavilkums)", () => {
  it("odometra teksts burtiski kā etalonā (ar sludinājumu)", () => {
    const t = odometerLowReadingSentenceLv({ ...OPEL_LOWS[0]!, listingStated: true });
    expect(t).toBe(
      "08.08.2018 fiksēti 148 053 km, bet 20.03.2020 tikai 90 409 km - par 57 644 km mazāk. Tā var būt odometra korekcija pirms 03.2020, un faktiskais nobraukums var būt lielāks par sludinājumā norādīto. Lai rādījums būtu īsts, no 03.2020 līdz 03.2022 būtu jānobrauc ap 124 000 km - ap 62 000 km gadā. Ja, ievadot rādījumu, izlaists viens cipars (piemēram, 190 409 km), rādījums iekļaujas secībā - vidēji ap 18 000 km gadā. Diagnostikā ieteicams salīdzināt nobraukumu vairākos vadības blokos.",
    );
    expect(t).not.toMatch(/mēraparāt|Ar augstu ticamību/);
  });

  it("DE solis bez «centrāla reģistra nav …» astes; vecā forma tekstā -> kanonisks", () => {
    const DE = COUNTRY_NEXT_STEP_TABLE.DE!;
    expect(DE.sentenceLv).toBe("Vācijas perioda nobraukumu var apliecināt HU tehniskās apskates protokoli (TÜV, GTÜ, DEKRA) un servisa grāmatiņa vai rēķini.");
    const old = "Vācijas perioda nobraukumu var apliecināt HU apskašu protokoli (TÜV, GTÜ, DEKRA) un servisa grāmatiņa vai rēķini - centrāla reģistra Vācijā nav, tos var saņemt tikai no iepriekšējā īpašnieka vai pārdevēja.";
    const out = enforceSingleNextStep(`Secinājums.\n\nVēsture.\n\n${old}`, DE);
    expect(out).toContain(DE.sentenceLv);
    expect(out).not.toContain("centrāla reģistra");
  });
});

describe("4) BMW tips: «nobraukuma samazinājums pēc ievešanas», datums no CSDD (diena)", () => {
  it("teksts bez «korekcija pirms», ar valsti un CSDD 22.08.2023", () => {
    expect(BMW_LOWS).toHaveLength(1);
    const l = BMW_LOWS[0]!;
    expect(l.kind).toBe("real_drop");
    expect(l.date).toBe("22.08.2023");
    const t = odometerLowReadingSentenceLv(l);
    expect(t).toMatch(/^15\.05\.2023 fiksēti 230 000 km, bet 22\.08\.2023 tikai 215 078 km - par 14 922 km mazāk\./);
    expect(t).toContain("Iespējama odometra korekcija: turpmākie rādījumi pieaug no zemākā līmeņa");
    expect(t).not.toContain("odometra korekcija pirms");
    expect(t).not.toContain("01.08.2023");
    expect(isCodeProtectedSentence("Tas ir nobraukuma samazinājums pēc ievešanas Latvijā - turpmākie rādījumi x.")).toBe(true);
    expect(AI_ODOMETER_DROP_RULES).toContain("„odometra manipulācija” vai „iespējama odometra korekcija”, kā faktu lapā");
  });

  it("Vivaro (izolēts) - joprojām korekcija ar augstu ticamību", () => {
    expect(odometerLowReadingSentenceLv(OPEL_LOWS[0]!)).toContain("Tā var būt odometra korekcija pirms 03.2020");
  });
});

describe("5) papildināšanas («manuāli labots») režīms: B2B ≤ 1 200; privātajam (29.12) netiek griezts", () => {
  const para = (n: number) =>
    Array.from({ length: n }, (_, i) => `Teikums ${i + 1} par auto vēsturi ar ${(10_000 + i * 1111).toLocaleString("lv-LV")} km rādījumu Vācijā.`).join(" ");
  const manual = `Datos ir punkts, kas jāpārbauda.\n\n${para(12)}\n\n${para(10)}\n\n${para(8)}`;

  it("manuālie fakti saglabāti pirms saīsināšanas; B2B gala teksts ≤ 1 200, privātajam visi fakti paliek", () => {
    expect(manual.length).toBeGreaterThan(1500);
    const full = postprocessSummaryText(manual, { variant: "PRIVĀTS", manualPlain: manual, skipLengthTrim: true });
    expect(findLostManualFacts(manual, full)).toHaveLength(0);
    const out = postprocessSummaryText(manual, { variant: "B2B", manualPlain: manual });
    expect(out.length).toBeLessThanOrEqual(SUMMARY_HARD_MAX_CHARS);
    expect(out.startsWith("Datos ir punkts, kas jāpārbauda.")).toBe(true);
    const priv = postprocessSummaryText(manual, { variant: "PRIVĀTS", manualPlain: manual });
    expect(findLostManualFacts(manual, priv)).toHaveLength(0);
  });

  it("saīsinot vispirms izmet teikumus bez operatora faktiem", () => {
    const ai = `${manual.split("\n\n").slice(0, 2).join("\n\n")} Papildu AI teikums par to pašu tēmu bez jauniem faktiem un ar garu aprakstu, kas neko nemaina. Vēl viens AI teikums ar vispārīgu informāciju par auto stāvokli un apkopi.`;
    const manualShort = manual.split("\n\n").slice(0, 2).join("\n\n");
    const out = postprocessSummaryText(ai, { variant: "B2B", manualPlain: manualShort });
    if (ai.length > 1000) expect(findLostManualFacts(manualShort, out).length).toBeLessThanOrEqual(findLostManualFacts(manualShort, postprocessSummaryText(ai, { variant: "B2B" })).length);
    expect(out.length).toBeLessThanOrEqual(SUMMARY_HARD_MAX_CHARS);
  });
});

describe("6) CSDD maksas izziņa", () => {
  it("(a) tranzīta numurs (QZ99) nav izvēlēts, ja ir reģistrācijas apliecības numurs (9Z)", () => {
    expect(isTransitLikePlate("QZ99")).toBe(true);
    expect(isTransitLikePlate("9Z")).toBe(false);
    expect(isTransitLikePlate("ZZ9999")).toBe(false);
    expect(csddPaidAutoPlate({ registryPlate: "QZ99", formPlate: "9Z" })).toBe("9Z");
    expect(csddPaidAutoPlate({ registryPlate: "QZ 99", enteredPlates: ["AB123"] })).toBe("AB123");
    expect(csddPaidAutoPlate({ registryPlate: "QZ99" })).toBe("QZ99");
    expect(csddPaidAutoPlate({ registryPlate: "ZZ9999", formPlate: "9Z" })).toBe("ZZ9999");
    expect(resolvePaidQuery({ registry: { data: { registrationNumber: "QZ99" } }, registrationNumber: "9Z" } as never)).toBe("9Z");
  });

  const base: CsddPaidAutoJob = {
    sessionId: "cs_x",
    plate: "9Z",
    state: "needs_login",
    createdAt: "2026-12-17T10:00:00.000Z",
    updatedAt: "2026-12-17T10:00:00.000Z",
    smsStartedAt: "2026-12-17T10:00:00.000Z",
    loginNeededAt: "2026-12-17T10:05:00.000Z",
    lastPollAt: "2026-12-17T10:05:00.000Z",
  };

  it("(b) needs_login: redzams stāvoklis, darbs atvērts, aptauja ik 5 min, pēc 24 h - gaida apmaksu", () => {
    const t0 = Date.parse(base.lastPollAt!);
    expect(csddPaidAutoJobOpen(base)).toBe(true);
    expect(csddPaidAutoStatusLv(base)).toMatch(/e\.csdd sesija beigusies/);
    expect(normalizeCsddPaidAutoJob(base, "cs_x")?.state).toBe("needs_login");
    expect(normalizeCsddPaidAutoJob(base, "cs_x")?.loginNeededAt).toBe(base.loginNeededAt);
    const opts = { dailyCount: 0, dailyMax: 10 };
    expect(decideCsddPaidAutoAction(base, t0 + 60_000, opts).kind).toBe("wait");
    expect(decideCsddPaidAutoAction(base, t0 + CSDD_PAID_RETRY_MS + 1, opts).kind).toBe("poll");
    expect(decideCsddPaidAutoAction(base, Date.parse(base.loginNeededAt!) + CSDD_PAID_LOGIN_WAIT_MS + 1, opts).kind).toBe("expire");
  });

  it("(c) SMS trigera temats ar numurzīmi un laiku (Īsceļa nosacījums «satur PROVIN CSDD SMS» paliek)", () => {
    const s = csddSmsTriggerSubject("9z", new Date("2026-12-17T12:32:05Z"));
    expect(s.startsWith(CSDD_SMS_TRIGGER_SUBJECT)).toBe(true);
    expect(s).toBe("PROVIN CSDD SMS - 9Z - 14:32:05");
    expect(csddSmsTriggerSubject("9Z", new Date("2026-12-17T12:33:00Z"))).not.toBe(s);
  });
});

describe("7) carVertical degviela pret CSDD (PHEV)", () => {
  it("CSDD «elektrība un benzīns» > carVertical «Benzīns»", () => {
    expect(csddFuelOverrideForVendor("Elektrība un benzīns", "Benzīns")).toBe("petrol / electric (hybrid)");
    expect(csddFuelOverrideForVendor("Benzīns", "Petrol")).toBeNull();
    expect(csddFuelOverrideForVendor("Dīzelis", "Diesel")).toBeNull();
    expect(csddFuelOverrideForVendor("", "Petrol")).toBeNull();
  });

  it("apply: carVertical vehicleInfo.fuel nepārraksta CSDD PHEV, arī esošu «petrol» izlabo", () => {
    const blocks = createDefaultSourceBlocks();
    blocks.csdd = { ...blocks.csdd, fuelType: "Elektrība un benzīns" };
    const action = {
      type: "set_dealer_vehicle_info",
      source: "auto_records",
      vehicleInfo: { fuel: "Benzīns", color: "Grey" },
      origin: "vendor",
      confidence: "high",
      note: "x",
    } as unknown as CopilotAction;
    const r = applyCopilotActions(blocks, [action], { onlyAuto: false });
    expect(r.sourceBlocks.auto_records.outvinReport?.vehicleInfo.fuel).toBe("petrol / electric (hybrid)");
    const prefilled = createDefaultSourceBlocks();
    prefilled.csdd = { ...prefilled.csdd, fuelType: "Elektrība un benzīns" };
    const first = applyCopilotActions(createDefaultSourceBlocks(), [action], { onlyAuto: false }).sourceBlocks;
    expect(first.auto_records.outvinReport?.vehicleInfo.fuel).toBe("petrol");
    const fixed = applyCopilotActions({ ...first, csdd: prefilled.csdd }, [action], { onlyAuto: false }).sourceBlocks;
    expect(fixed.auto_records.outvinReport?.vehicleInfo.fuel).toBe("petrol / electric (hybrid)");
  });
});
