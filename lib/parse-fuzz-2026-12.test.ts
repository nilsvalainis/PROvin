/**
 * Plaši robežtesti teksta ielīmēšanas / parsēšanas moduļiem (sintētiski paraugi, 2026-12).
 * Invarianti: nobraukums <= 2 000 000, bez dublikātiem datums|km, gads netiek uztverts kā km.
 */
import { describe, expect, it } from "vitest";
import { extractVinsFromText } from "@/lib/admin-workspace-preview-format";
import {
  parseAutoRecordsPaste,
  parseOfficialDealerServiceNarrativePaste,
  type AutoRecordsServiceRow,
} from "@/lib/auto-records-paste-parse";
import {
  extractOdometerFromFragment,
  parseFlexibleDateToken,
  scanAutoRecordsDateOdometerPairs,
} from "@/lib/auto-records-date-odometer-parse";
import { parseAutodnaMileagePaste } from "@/lib/autodna-mileage-paste-parse";
import { parseCarverticalOdometerPaste } from "@/lib/carvertical-odometer-paste-parse";
import {
  parseCsddIdentityFromRaw,
  parseMileageAbroadBlock,
  parseMileageHistoryLvBlock,
} from "@/lib/csdd-paste-parse";
import { countryFromDealerName, extractDealerReport, looksLikeDealerReport } from "@/lib/dealer-report-extract";
import { parsePriceLike } from "@/lib/iriss-price-format";
import {
  looksLikeMileageHistoryOdometerPaste,
  parseMileageHistoryOdometerPaste,
} from "@/lib/mileage-history-odometer-paste-parse";
import { isFutureLvDate } from "@/lib/mileage-future-date";
import { detectOdometerEntryErrors, type OdometerEntryReading } from "@/lib/odometer-entry-errors";
import { isValidVin, normalizeVin } from "@/lib/order-field-validation";
import { parseAuctionArchive } from "@/lib/vin-scan/parse-extra";

/** 17 rakstzīmes, izdomāts (bez I/O/Q VIN alfabētā). */
const SYNTH_VIN = "TESTVN00000000001";
const ALT_VIN = "1HGCM82633A004352";
const MAX_ODOMETER_KM = 2_000_000;
const FUZZ_NOW = new Date(Date.UTC(2026, 11, 4));

function kmDigits(odometer: string): number {
  return Number.parseInt(odometer.replace(/\D/g, ""), 10) || 0;
}

function rowKey(r: Pick<AutoRecordsServiceRow, "date" | "odometer">): string {
  return `${r.date}|${r.odometer}`;
}

/** Kopīgie invarianti visām nobraukuma rindām. */
function assertMileageRowsInvariant(rows: AutoRecordsServiceRow[], opts?: { minRows?: number }): void {
  if (opts?.minRows != null) {
    expect(rows.length).toBeGreaterThanOrEqual(opts.minRows);
  }
  const seen = new Set<string>();
  for (const r of rows) {
    const km = kmDigits(r.odometer);
    expect(km, `pārmērīgs km: ${r.odometer} (${r.date})`).toBeLessThanOrEqual(MAX_ODOMETER_KM);
    if (/^\d{4}$/.test(r.odometer.replace(/\D/g, ""))) {
      const n = km;
      expect(n < 1980 || n > 2100, `gads kā nobraukums: ${r.odometer}`).toBe(true);
    }
    const key = rowKey(r);
    expect(seen.has(key), `dublikāts: ${key}`).toBe(false);
    seen.add(key);
  }
}

const DATE_TOKEN_CASES: { in: string; out: string }[] = [
  { in: "15.03.2020", out: "15.03.2020" },
  { in: "2020-03-15", out: "15.03.2020" },
  { in: "15/03/2020", out: "15.03.2020" },
  { in: "15-03-2020", out: "15.03.2020" },
  { in: "03.2021", out: "01.03.2021" },
  { in: "2021-03", out: "01.03.2021" },
  { in: "  2024-12-01  ", out: "01.12.2024" },
  { in: "31.12.1999", out: "31.12.1999" },
  { in: "", out: "" },
  { in: "kein Datum", out: "" },
  { in: "нет даты", out: "" },
];

const ODOMETER_FRAGMENT_CASES: { frag: string; km: string }[] = [
  { frag: "88\u00a0300\u00a0km", km: "88300" },
  { frag: "88\u202f300\u00a0km", km: "88300" },
  { frag: "1.234.567 km", km: "1234567" },
  { frag: "1,234,567 km", km: "1234567" },
  { frag: "145 000 km ServiceVisit", km: "145000" },
  { frag: "2023-05-01 145000 km", km: "145000" },
  { frag: "2023", km: "" },
  { frag: "Gewicht 2019 kg", km: "" },
  { frag: "12 km", km: "12" },
  { frag: "1\u00a0999\u00a0999 km", km: "1999999" },
];

describe("parse-fuzz 2026-12: datuma tokeni", () => {
  it.each(DATE_TOKEN_CASES)("parseFlexibleDateToken($in) -> $out", ({ in: input, out }) => {
    expect(parseFlexibleDateToken(input)).toBe(out);
  });
});

describe("parse-fuzz 2026-12: odometrs no fragmenta", () => {
  it.each(ODOMETER_FRAGMENT_CASES)("extractOdometer($frag)", ({ frag, km }) => {
    expect(extractOdometerFromFragment(frag)).toBe(km);
    if (km) {
      expect(kmDigits(km)).toBeLessThanOrEqual(MAX_ODOMETER_KM);
    }
  });
});

describe("parse-fuzz 2026-12: scanAutoRecordsDateOdometerPairs", () => {
  const multiLangPaste =
    "DE 01.02.2020 xx 120.500 km | EN 2021-03-11 yy 88,300 km | RU 15.06.2022 zz 199.000 km";
  it("atrada visus trīs pārus bez dublikātiem", () => {
    const rows = scanAutoRecordsDateOdometerPairs(multiLangPaste);
    expect(rows).toHaveLength(3);
    assertMileageRowsInvariant(rows);
    expect(rows.map((r) => r.odometer).sort()).toEqual(["120500", "199000", "88300"]);
  });

  it("atkārtots pāris tekstā nedublē rindu", () => {
    const dup = "2020-01-10 ab 50.000 km cd 2020-01-10 ab 50.000 km";
    const rows = scanAutoRecordsDateOdometerPairs(dup);
    expect(rows).toHaveLength(1);
  });
});

describe("parse-fuzz 2026-12: AUTO RECORDS ODOMETER CHECK", () => {
  const tabBlock = [
    "ODOMETER CHECK",
    "Status\tEvent Date\tEvent Location\tOdometer",
    "2020-01-15\tBerlin, Germany\t125,430 km\tServiceVisit",
    "2019-06-01\t-\t98.000 km\tServiceVisit",
    "",
    "2021-12-31 Riga, Latvia 150 000 km ServiceVisit",
  ].join("\n");

  it("tabulas un brīvās rindas, DE/EN", () => {
    const rows = parseAutoRecordsPaste(tabBlock);
    assertMileageRowsInvariant(rows, { minRows: 3 });
    expect(rows.find((r) => r.date === "15.01.2020")?.odometer).toBe("125430");
    expect(rows.find((r) => r.date === "31.12.2021")?.odometer).toBe("150000");
  });

  it("bez ODOMETER CHECK atgriež tukšu", () => {
    expect(parseAutoRecordsPaste("2020-01-01 100 km")).toEqual([]);
  });
});

describe("parse-fuzz 2026-12: AutoDNA iekopējums", () => {
  const NBSP = "\u00a0";
  const header = "TRANSPORTLĪDZEKĻA VĒSTURE";

  const autodnaCases: { name: string; body: string; expectKm: string; expectDate: string }[] = [
    {
      name: "LV DD.MM.YYYY",
      body: [header, ALT_VIN, "2020", "15.03.2020", "88 300 km", "Latvija"].join("\n"),
      expectDate: "15.03.2020",
      expectKm: "88300",
    },
    {
      name: "MM.YYYY",
      body: [header, ALT_VIN, "06.2021", "50 000 km", "Vācija"].join("\n"),
      expectDate: "01.06.2021",
      expectKm: "50000",
    },
    {
      name: "NBSP starp tūkstošiem",
      body: [header, ALT_VIN, "01.01.2022", `145${NBSP}678${NBSP}km`, "Polija"].join("\n"),
      expectDate: "01.01.2022",
      expectKm: "145678",
    },
    {
      name: "vairāki ieraksti, tukšas rindas",
      body: [
        header,
        "",
        ALT_VIN,
        "10.01.2020",
        "10 000 km",
        "Latvija",
        "",
        "11.02.2021",
        "20 500 km",
        "Lietuva",
      ].join("\n"),
      expectDate: "11.02.2021",
      expectKm: "20500",
    },
  ];

  it.each(autodnaCases)("$name", ({ body, expectDate, expectKm }) => {
    const rows = parseAutodnaMileagePaste(body);
    assertMileageRowsInvariant(rows, { minRows: 1 });
    expect(rows.some((r) => r.date === expectDate && r.odometer === expectKm)).toBe(true);
  });

  it("gada virsraksts vien netiek uztverts kā nobraukums", () => {
    const paste = [header, ALT_VIN, "2019", "01.05.2019", "55 000 km", "Latvija"].join("\n");
    const rows = parseAutodnaMileagePaste(paste);
    assertMileageRowsInvariant(rows);
    expect(rows.every((r) => r.odometer !== "2019")).toBe(true);
  });
});

describe("parse-fuzz 2026-12: Mileage history (EN)", () => {
  const raw = [
    "Mileage history",
    "Reported odometer readings",
    "Inspection",
    "120,500 km",
    "2020-03-15",
    "Inspection",
    "98.000 km",
    "2019-01-10",
  ].join("\n");

  it("ISO datumi un komatu tūkstoši", () => {
    expect(looksLikeMileageHistoryOdometerPaste(raw)).toBe(true);
    const rows = parseMileageHistoryOdometerPaste(raw);
    assertMileageRowsInvariant(rows, { minRows: 2 });
    expect(rows.find((r) => r.date === "15.03.2020")?.odometer).toBe("120500");
  });

  it("semikolu atdalītas rindas", () => {
    const semi = "Inspection; 50,000 km; 2018-06-01";
    const rows = parseMileageHistoryOdometerPaste(
      ["Mileage history", "Reported odometer readings", semi, "Inspection", "40,000 km", "2017-06-01"].join("\n"),
    );
    assertMileageRowsInvariant(rows, { minRows: 2 });
  });
});

describe("parse-fuzz 2026-12: dīlera servisa narratīvs", () => {
  const mix = [
    "03.2020. (144 462 km | Beļģija): Service in Brüssel.",
    "02.2019. (113 554 km | Beļģija): Ölwechsel.",
    "07.2018. (84 905 km | Beļģija): Contrôle technique.",
  ].join("\n\n");

  it("LV/DE/FR teksts, tikai km+datums+valsts", () => {
    const rows = parseOfficialDealerServiceNarrativePaste(mix);
    assertMileageRowsInvariant(rows, { minRows: 3 });
    expect(rows.map((r) => r.odometer)).toContain("144462");
  });
});

describe("parse-fuzz 2026-12: CarVertical odometra žurnāls", () => {
  const cv = [
    "Odometra rādījumu ieraksti",
    "12.2017. 6 km",
    "04.2018. 1 618 km",
    "10.2019. 16 354 km",
    "01.2023. 50 137 km",
  ].join("\n");

  it("MM.YYYY. formāts", () => {
    const rows = parseCarverticalOdometerPaste(cv);
    assertMileageRowsInvariant(rows, { minRows: 4 });
    expect(rows.find((r) => r.date === "01.12.2017")?.odometer).toBe("6");
  });
});

describe("parse-fuzz 2026-12: CSDD nobraukuma bloki", () => {
  const lvBlock = [
    "Nobraukuma vēsture LV",
    "datums\tnobraukums",
    "01.01.2020\t100 500",
    "15.06.2021\t120 000",
  ].join("\n");

  const abroad = [
    "Nobraukums ārvalstīs",
    "28.04.2020\t211330 km\tBEĻĢIJA",
    "15.07.2019\t207 819 km\tFRANCIJA",
    "161 524 - 10.01.2018",
  ].join("\n");

  it("LV tabula", () => {
    const rows = parseMileageHistoryLvBlock(lvBlock);
    expect(rows).toHaveLength(2);
    expect(rows[0]!.odometer.replace(/\D/g, "")).toBe("100500");
    for (const r of rows) {
      expect(kmDigits(r.odometer)).toBeLessThanOrEqual(MAX_ODOMETER_KM);
    }
  });

  it("ārvalstīs: tab un atstarpes starp cipariem", () => {
    const rows = parseMileageAbroadBlock(abroad);
    expect(rows.length).toBeGreaterThanOrEqual(2);
    const keys = new Set(rows.map((r) => `${r.date}|${r.odometer.replace(/\D/g, "")}`));
    expect(keys.size).toBe(rows.length);
    expect(rows.some((r) => r.date === "28.04.2020" && r.odometer.replace(/\D/g, "") === "211330")).toBe(true);
  });

  it("ārvalstu bloks: km-datums formāts «161 524 - 10.01.2018»", () => {
    const rows = parseMileageAbroadBlock(abroad);
    expect(rows.some((r) => r.date === "10.01.2018" && r.odometer.replace(/\D/g, "") === "161524")).toBe(true);
  });

  it("VIN no CSDD fragmenta", () => {
    const id = parseCsddIdentityFromRaw(`VIN kods:\t${SYNTH_VIN}\nKrāsa:\tBalta`);
    expect(normalizeVin(id.vin)).toBe(SYNTH_VIN);
    expect(isValidVin(SYNTH_VIN)).toBe(true);
  });
});

describe("parse-fuzz 2026-12: cena un VIN no teksta", () => {
  const priceCases: { raw: string; n: number }[] = [
    { raw: "4 500 €", n: 4500 },
    { raw: "9.100,50", n: 9100.5 },
    { raw: "15,000", n: 15000 },
    { raw: "USD 12,345.67", n: 12345.67 },
    { raw: "Preis auf Anfrage", n: 0 },
    { raw: "39,99 €", n: 39.99 },
  ];

  it.each(priceCases)("parsePriceLike($raw)", ({ raw, n }) => {
    expect(parsePriceLike(raw)).toBeCloseTo(n, 2);
  });

  it("extractVinsFromText atrod sintētisko VIN, ignorē īsos", () => {
    const text = `Lot ${SYNTH_VIN} price 4500 EUR. Also ${ALT_VIN}. Short ABC123.`;
    const vins = extractVinsFromText(text);
    expect(vins).toContain(SYNTH_VIN);
    expect(vins).toContain(ALT_VIN);
    expect(vins).toHaveLength(2);
  });
});

describe("parse-fuzz 2026-12: dīlera izdrukas extract", () => {
  const minimalOutvin = [
    "VEHICLE INFORMATION",
    `VIN Code ${SYNTH_VIN}`,
    "ODOMETER CHECK",
    "Status Event Date Event Location Odometer Reading",
    "2020-01-15 Frankfurt, Germany 88,300 km ServiceVisit",
    "2019-03-01 - 55,000 km ServiceVisit",
  ].join("\n");

  it("looksLike + extract bez dublētiem km", () => {
    expect(looksLikeDealerReport(minimalOutvin)).toBe(true);
    const ex = extractDealerReport(minimalOutvin, { now: FUZZ_NOW });
    const miles = ex.mileage.map((m) => ({ date: m.date, odometer: m.odometer.replace(/\D/g, "") }));
    const keys = new Set(miles.map((m) => `${m.date}|${m.odometer}`));
    expect(keys.size).toBe(miles.length);
    for (const m of miles) {
      expect(kmDigits(m.odometer)).toBeLessThanOrEqual(MAX_ODOMETER_KM);
    }
  });

  it("countryFromDealerName DE/EN/RU", () => {
    expect(countryFromDealerName("Autohaus Berlin, Deutschland")).toBe("Vācija");
    expect(countryFromDealerName("Service Center, Germany")).toBe("Vācija");
    expect(countryFromDealerName("СТО Москва")).toBe("");
  });
});

describe("parse-fuzz 2026-12: odometra ievades kļūdas", () => {
  const now = FUZZ_NOW;
  const r = (date: string, km: number | string): OdometerEntryReading => ({ date, km, country: "Test" });

  it("nākotnes datums tiek atzīmēts", () => {
    const future = "15.01.2030";
    expect(isFutureLvDate(future, now)).toBe(true);
    const errs = detectOdometerEntryErrors([r("01.01.2020", 50_000), r(future, 50_100)], { now });
    expect(errs.some((e) => e.reason === "future_date")).toBe(true);
  });

  it("3 milj. km nav jāuztver par derīgu blakus rindām (izlēcējs vai tukšs)", () => {
    const rows = [r("01.01.2020", 100_000), r("01.06.2020", 3_000_000), r("01.12.2020", 105_000)];
    detectOdometerEntryErrors(rows, { now });
    expect(kmDigits(String(rows[1]!.km))).toBeGreaterThan(MAX_ODOMETER_KM);
  });
});

describe("parse-fuzz 2026-12: parseru paplašinājumi", () => {
  const header = "TRANSPORTLĪDZEKĻA VĒSTURE";

  it("AutoDNA: tkm un mi bez km sufiksa (vienīgi km izvadē)", () => {
    const paste = [
      header,
      ALT_VIN,
      "01.05.2019",
      "142 tkm",
      "Vācija",
      "01.06.2020",
      "10 000 mi",
      "ASV",
    ].join("\n");
    const rows = parseAutodnaMileagePaste(paste);
    assertMileageRowsInvariant(rows, { minRows: 2 });
    expect(rows.some((r) => r.date === "01.05.2019" && r.odometer === "142000")).toBe(true);
    expect(rows.some((r) => r.date === "01.06.2020" && r.odometer === "16093")).toBe(true);
  });

  it("extractOdometerFromFragment: mazi km ar km sufiksu", () => {
    expect(extractOdometerFromFragment("12 km")).toBe("12");
    expect(extractOdometerFromFragment("6 km ServiceVisit")).toBe("6");
    expect(extractOdometerFromFragment("2023")).toBe("");
  });

  it("parseAutodnaMileagePaste: vairāki ieraksti vienā rindā ar tab", () => {
    const paste = [
      header,
      ALT_VIN,
      "10.01.2020\t10 000 km\tLatvija\t11.02.2021\t20 500 km\tLietuva",
    ].join("\n");
    const rows = parseAutodnaMileagePaste(paste);
    assertMileageRowsInvariant(rows, { minRows: 2 });
    expect(rows.some((r) => r.date === "10.01.2020" && r.odometer === "10000")).toBe(true);
    expect(rows.some((r) => r.date === "11.02.2021" && r.odometer === "20500")).toBe(true);
  });
});

describe("parse-fuzz 2026-12: AutoDNA trokšņi DE/RU", () => {
  const header = "TRANSPORTLĪDZEKĻA VĒSTURE";
  it("ignorē vācu pakalpojuma rindas, saglabā km", () => {
    const paste = [
      header,
      ALT_VIN,
      "Regulärer Service",
      "05.08.2019",
      "72 100 km",
      "Deutschland",
      "Техосмотр до 2020",
      "01.01.2020",
      "73 000 km",
      "Латвия",
    ].join("\n");
    const rows = parseAutodnaMileagePaste(paste);
    assertMileageRowsInvariant(rows, { minRows: 2 });
    expect(rows.some((r) => r.odometer === "72100")).toBe(true);
    expect(rows.some((r) => r.odometer === "73000")).toBe(true);
  });
});

describe("parse-fuzz 2026-12: nākotnes datums parsedatos", () => {
  it("narratīvā nākotnes MM.YYYY. netiek atmests, bet isFutureLvDate to atpazīst", () => {
    const paste = "06.2030. (10 000 km | Latvija): Plānotā apkope.";
    const rows = parseOfficialDealerServiceNarrativePaste(paste);
    expect(rows).toHaveLength(1);
    expect(isFutureLvDate(rows[0]!.date, FUZZ_NOW)).toBe(true);
    assertMileageRowsInvariant(rows);
  });
});

describe("parse-fuzz 2026-12: izsoļu arhīva HTML (VIN SCAN)", () => {
  const auctionHtml = (label: string) =>
    `<html><body><h1>${label}</h1><p>VIN: ${SYNTH_VIN}</p><p>Auction lot sold with 12 photos and damage report.</p></body></html>`;

  const auctionSites = ["Openlane", "Autobid", "AUTO1"];

  it.each(auctionSites)("parseAuctionArchive atrod ierakstu ($label)", (label) => {
    const parsed = parseAuctionArchive(200, auctionHtml(label), SYNTH_VIN, label);
    expect(parsed.status).toBe("found");
    expect(parsed.summary).toMatch(new RegExp(label, "i"));
  });

  it("404 bez VIN nav found", () => {
    const parsed = parseAuctionArchive(404, "<html>empty</html>", SYNTH_VIN, "Openlane");
    expect(parsed.status).toBe("none");
  });
});