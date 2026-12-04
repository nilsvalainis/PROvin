/**
 * 04.12.2026 (PDF audits, Audi RS 6 SE -> NL): 1) car.info rindām valsti nepiešķir automātiski pēc eksporta /
 * noņemšanas (nav «Zviedrija» sludinājumam, nav «Nīderlande / Zviedrija»); 2) klientam nekad «valsts nav zināma».
 * Visi VIN un dati izdomāti.
 */
import { describe, expect, it } from "vitest";
import { mergeSourceBlocksWithDefaults, toPdfManualVendorBlocks } from "@/lib/admin-source-blocks";
import { buildClientReportDocumentHtml, type ClientReportPayload } from "@/lib/client-report-html";
import { lintClientReportPdfHtml } from "@/lib/client-report-pdf-lint";
import { reconcileRegistryBlockCountries } from "@/lib/registry-country-reconcile";
import { parseCarinfoPastedText } from "@/lib/vin-sources/carinfo-parse";
import { assignCarinfoRowCountries, carinfoDepartureIso, carinfoEventTextCountry } from "@/lib/vin-sources/carinfo-row-country";

type Row = { date: string; odometer: string; country: string; event: string };

const RAW_SE = "EN / SE\nThe vehicle has previously been exported.\nDomestic\nYes";

function block(over: Partial<{ mileage: Array<{ date: string; odometer: string; country: string; origin?: string }>; timeline: Row[]; raw: string }> = {}) {
  return {
    mileage: over.mileage ?? [{ date: "2026-11-26", odometer: "181820", country: "Zviedrija", origin: "Reported odometer readings" }],
    timeline: over.timeline ?? ([
      { date: "2026-11-26", odometer: "181820", country: "Zviedrija", event: "Tirgotāja sludinājums, 76,750 EUR / 181,820 km" },
      { date: "2022-03-30", odometer: "", country: "Zviedrija", event: 'Reģistra ieraksts (car.info: "Model added to EU:s risk database, Read more")' },
      { date: "2021-01-07", odometer: "", country: "Zviedrija", event: "Īpašnieka maiņa: To an individual in Netherlands" },
      { date: "2021-01-07", odometer: "", country: "Zviedrija", event: "Noņemts no satiksmes pēc īslaicīgas dalības satiksmē" },
      { date: "2019-05-02", odometer: "", country: "Zviedrija", event: "Satiksmē" },
    ] as Row[]),
    rawUnprocessedData: over.raw ?? RAW_SE,
    autoNotes: "",
  };
}

describe("car.info ieraksta valsts no teksta", () => {
  it("«in Lithuania», «To an individual in Netherlands»; bez valsts - tukšs", () => {
    expect(carinfoEventTextCountry('Reģistra ieraksts (car.info: "Inspected, in Lithuania, 217,670 km")')).toBe("Lietuva");
    expect(carinfoEventTextCountry("Īpašnieka maiņa: To an individual in Netherlands")).toBe("Nīderlande");
    expect(carinfoEventTextCountry("Īpašnieka maiņa (privātpersonai Nīderlandē)")).toBe("Nīderlande");
    expect(carinfoEventTextCountry("Noņemts no satiksmes")).toBe("");
    expect(carinfoEventTextCountry("Satiksmē")).toBe("");
    expect(carinfoEventTextCountry("Tirgotāja sludinājums, 76,750 EUR / 181,820 km")).toBe("");
  });
});

describe("Zviedrija tikai līdz izvešanas datumam", () => {
  it("noņemšana + īpašnieka maiņa uz NL: pēc tam valsts tukša, nekad «Zviedrija»", () => {
    const out = assignCarinfoRowCountries(block(), "Zviedrija");
    const by = (ev: RegExp) => out.timeline.find((r) => ev.test(r.event))!;
    expect(by(/sludinājums/).country).toBe("");
    expect(by(/Model added/).country).toBe("");
    expect(by(/Īpašnieka maiņa/).country).toBe("Nīderlande");
    expect(by(/Noņemts no satiksmes/).country).toBe("Zviedrija");
    expect(by(/^Satiksmē/).country).toBe("Zviedrija");
    expect(out.mileage[0]!.country).toBe("");
  });

  it("bez izvešanas pierādījuma nekas nemainās; atkārtots izsaukums nemaina", () => {
    const b = block({
      raw: "EN / SE",
      timeline: [
        { date: "2026-11-26", odometer: "", country: "Zviedrija", event: "Privāts sludinājums, 99,000 SEK" },
        { date: "2024-01-02", odometer: "", country: "Zviedrija", event: "Satiksmē" },
      ],
    });
    expect(assignCarinfoRowCountries(b, "Zviedrija")).toBe(b);
    const once = assignCarinfoRowCountries(block(), "Zviedrija");
    expect(assignCarinfoRowCountries(once, "Zviedrija")).toBe(once);
  });

  it("datēts eksports ir izvešanas diena; citas valsts rindas netiek aiztiktas", () => {
    const b = block({
      raw: "EN / SE",
      timeline: [
        { date: "2025-03-01", odometer: "", country: "Zviedrija", event: "Tirgotāja sludinājums, 10,000 EUR" },
        { date: "2024-04-17", odometer: "", country: "Zviedrija", event: "Eksportēts" },
        { date: "2024-05-01", odometer: "", country: "Dānija", event: "Reģistrēts: Dānija" },
      ],
    });
    expect(carinfoDepartureIso(b, "Zviedrija")).toBe("2024-04-17");
    const out = assignCarinfoRowCountries(b, "Zviedrija");
    expect(out.timeline.map((r) => r.country)).toEqual(["", "Zviedrija", "Dānija"]);
  });

  it("saglabātais bloks pēc reconcile: odometra rindā nav «X / Zviedrija» avota", () => {
    const blocks = mergeSourceBlocksWithDefaults({ carinfo: block() });
    const rows = [...(blocks.carinfo.mileage ?? []), ...(blocks.carinfo.timeline ?? [])];
    expect(rows.some((r) => r.country === "Zviedrija" && r.date === "2026-11-26")).toBe(false);
    expect(reconcileRegistryBlockCountries(blocks)).toBe(reconcileRegistryBlockCountries(blocks));
  });

  it("jauna ielase: lapa ar eksportu un īpašnieka maiņu uz NL", () => {
    const text = [
      "EN / SE",
      "The vehicle has previously been exported.",
      "Vehicle history",
      "2026-11-26",
      "Dealer advertisement",
      "76,750 EUR",
      "2021-01-07",
      "Change of owner",
      "To an individual in Netherlands",
      "2021-01-07",
      "Not in traffic",
      "Mileage history",
    ].join("\n");
    const parsed = parseCarinfoPastedText(text);
    const ad = parsed.timeline?.find((r) => /sludinājums/i.test(r.event));
    const owner = parsed.timeline?.find((r) => /Īpašnieka maiņa/.test(r.event));
    expect(ad?.country).toBe("");
    expect(owner?.country).toBe("Nīderlande");
  });
});

function payloadFor(firstReg: string, lang: "lv" | "en" | "ru" | "de") {
  const b = mergeSourceBlocksWithDefaults({
    csdd: { vin: "WXX00000000000001", makeModel: "Audi A6", modelYear: "2011", firstRegistration: firstReg },
  });
  const payload = {
    sessionId: "cs_test", vin: "WXX00000000000001", created: Date.UTC(2026, 11, 4), amountTotal: 7999, currency: "eur",
    paymentStatus: "paid", listingUrl: null, customerEmail: null, customerPhone: null, customerName: null, contactMethod: null,
    notes: null, csdd: "", csddForm: b.csdd, autoRecordsBlock: b.auto_records, manualVendorBlocks: toPdfManualVendorBlocks(b),
    citiAvoti: b.citi_avoti, ltab: "", tirgus: "", citi: "", iriss: "", apskatesPlāns: "", tehniskoRiskuAnalize: "", cenasAtbilstiba: "",
  } as unknown as ClientReportPayload;
  return buildClientReportDocumentHtml({
    payload, portfolio: [], pdfInsights: [], dateFmt: new Intl.DateTimeFormat("lv-LV"), formatBytes: () => "0 B", lang,
  });
}

describe("1. lapas kartīte «Pirmā reģistrācija» bez «valsts nav zināma»", () => {
  it.each(["lv", "en", "ru", "de"] as const)("%s: tikai datums, lints bez unknown-country", (lang) => {
    const html = payloadFor("2011-12-29", lang);
    const text = html.replace(/<style[\s\S]*?<\/style>/g, "").replace(/<[^>]+>/g, " ");
    expect(text).not.toMatch(/valsts nav zināma|country unknown|страна неизвестна|land unbekannt/i);
    expect(lintClientReportPdfHtml(html, lang).filter((f) => f.rule === "unknown-country")).toEqual([]);
  });

  it("lints atpazīst nezināmu valsti", () => {
    const f = lintClientReportPdfHtml("<div><p>Valsts nav zināma</p><p>Country unknown</p><p>Iepriekš ārvalstīs</p></div>", "lv");
    expect(f.filter((x) => x.rule === "unknown-country")).toHaveLength(2);
  });
});

describe("vecie saglabātie car.info notikumi (angļu frāzes)", () => {
  it("translateStoredCarinfoEvent: daļēji latviskais vecais formāts tiek iztulkots", async () => {
    const { translateStoredCarinfoEvent } = await import("@/lib/vin-sources/carinfo-parse");
    expect(translateStoredCarinfoEvent("Īpašnieka maiņa: To an individual in Netherlands")).toBe("Īpašnieka maiņa (privātpersonai Nīderlandē)");
    expect(translateStoredCarinfoEvent('Reģistra ieraksts (car.info: "Inspected, in Lithuania, 217,670 km")')).not.toMatch(/Inspected/);
    expect(translateStoredCarinfoEvent("Īpašnieka maiņa (privātpersonai Nīderlandē)")).toBe("Īpašnieka maiņa (privātpersonai Nīderlandē)");
  });

  it.each(["lv", "en", "ru", "de"] as const)("%s: PDF bez angļu car.info frāzēm", (lang) => {
    const b = mergeSourceBlocksWithDefaults({
      csdd: { vin: "WXX00000000000001", makeModel: "Audi A6", firstRegistration: "2019-01-01" },
      carinfo: block({ raw: "EN / SE" }),
    });
    const payload = {
      sessionId: "cs_test", vin: "WXX00000000000001", created: Date.UTC(2026, 11, 4), amountTotal: 7999, currency: "eur",
      paymentStatus: "paid", listingUrl: null, customerEmail: null, customerPhone: null, customerName: null, contactMethod: null,
      notes: null, csdd: "", csddForm: b.csdd, autoRecordsBlock: b.auto_records, manualVendorBlocks: toPdfManualVendorBlocks(b),
      citiAvoti: b.citi_avoti, ltab: "", tirgus: "", citi: "", iriss: "", apskatesPlāns: "", tehniskoRiskuAnalize: "", cenasAtbilstiba: "",
    } as unknown as ClientReportPayload;
    const html = buildClientReportDocumentHtml({
      payload, portfolio: [], pdfInsights: [], dateFmt: new Intl.DateTimeFormat("lv-LV"), formatBytes: () => "0 B", lang,
    });
    const text = html.replace(/<style[\s\S]*?<\/style>/g, "").replace(/<[^>]+>/g, "|");
    expect(text).not.toMatch(/To an individual|Model added|Read more|Show classified/i);
  });
});
