/**
 * 03.12.2026 (Saab YS3…, DK→LV): car.info Dānijas tirgus lapa nedrīkst radīt «Zviedrija» rindas,
 * karogus, valsts posmu vai «ZVIEDRIJAS REĢISTRI» PDF. Ražotāja valsts (VIN WMI YS3 = Zviedrija) nav
 * valsts, kur auto bijis. Reāla SE→DK pārreģistrācija paliek ar abiem periodiem.
 * Visi VIN un numuri ir izdomāti.
 */
import { describe, expect, it } from "vitest";
import {
  emptyVinRegistryBlock,
  mergeSourceBlocksWithDefaults,
  toPdfManualVendorBlocks,
  toPdfLtabManualBlock,
  aiSourceBlockLabel,
  type WorkspaceSourceBlocks,
} from "@/lib/admin-source-blocks";
import { buildClientReportDocumentHtml, type ClientReportPayload } from "@/lib/client-report-html";
import { collectWorkspaceCountryTimeline } from "@/lib/workspace-country-timeline";
import { collectRegistryCountryPeriods } from "@/lib/registry-country-periods";
import { synthesizeOwnerCountsFromBlocks } from "@/lib/owner-count-synthesis";
import { parseCarinfoPastedText } from "@/lib/vin-sources/carinfo-parse";
import {
  carinfoBlockMarketCountry,
  inferCarinfoMarketCountry,
  repairCarinfoBlockCountries,
} from "@/lib/vin-sources/carinfo-market";

const FAKE_SAAB_VIN = "YS3FD5AD8B0000001";
const FAKE_VOLVO_VIN = "YV1CZ00000A000002";

/** car.info Dānijas tirgus lapa: galvenē tirgus izvēlne ar «Sverige» (nav pierādījums). */
const CARINFO_DK_PAGE = `XX12345 - Saab 9-3X 1.9 TTiD Automatic, 6-trins, 180ps, 2011

Bestil PRO-licens Giv feedback

DK

Marked

Sverige
S

Norway
N

Danmark
DK

Sprog

Svenska

English

DK XX12345
Saab 9-3X 1.9 TTiD Automatic, 6-trins, 180ps, 2011

Beta Car.info Danmark er i beta: Datanøjagtigheden bliver stadig forbedret.

Køretøjet har tidligere været eksporteret.

I trafik
Nej
Uddybning: Indgår Ikke tilgængelig Værdi hentet fra Motorstyrelsen - Information mangler

Mileage history
Reported odometer readings
Inspection
327,000 km
2026-03-06
Inspection
316,000 km
2025-03-27
`;

/** car.info Zviedrijas lapa (reāls SE auto, vēlāk eksportēts uz Dāniju). */
const CARINFO_SE_PAGE = `Car.info logo
EN / SE
AB123C
Volvo XC60 D4, 2010
Marked
Sverige
Norway
Danmark
Mileage history
Reported odometer readings
Inspection
95,000 km
2014-05-02
Inspection
60,000 km
2012-04-10
Vehicle history
2016-10-20
Vehicle exported
from Sweden
Information from Transportstyrelsen
`;

function regBlock(over: Partial<ReturnType<typeof emptyVinRegistryBlock>>) {
  return { ...emptyVinRegistryBlock(), ...over };
}

function render(blocks: WorkspaceSourceBlocks, vin: string): string {
  const p = {
    sessionId: "cs_test_valstis",
    isDemo: false,
    vin,
    created: Date.UTC(2026, 11, 3),
    amountTotal: 9999,
    currency: "eur",
    paymentStatus: "paid",
    listingUrl: null,
    customerEmail: null,
    customerPhone: null,
    customerName: null,
    contactMethod: null,
    notes: null,
    csdd: "",
    ltab: "",
    tirgus: "",
    citi: "",
    iriss: "",
    apskatesPlāns: "",
    tehniskoRiskuAnalize: "",
    cenasAtbilstiba: "",
    csddForm: blocks.csdd,
    manualVendorBlocks: toPdfManualVendorBlocks(blocks),
    manualLtabBlock: toPdfLtabManualBlock(blocks.ltab),
  } as unknown as ClientReportPayload;
  return buildClientReportDocumentHtml({
    payload: p,
    portfolio: [],
    pdfInsights: [],
    dateFmt: new Intl.DateTimeFormat("lv-LV"),
    formatBytes: () => "0 B",
  });
}

/** Saab tipa auto: DK 2011-2025, LV no 05.2026; car.info DK lapa ar vecā parsera «Zviedrija» rindām. */
function saabDkBlocks(): WorkspaceSourceBlocks {
  return mergeSourceBlocksWithDefaults({
    csdd: {
      vin: FAKE_SAAB_VIN,
      makeModel: "SAAB 9-3",
      firstRegistration: "2011-04-15",
      previousRegistrationCountry: "DĀNIJA",
      mileageHistory: [{ date: "22.05.2026", odometer: "287822", country: "Latvija" }],
      ownerRegistrationEvents: [{ date: "22.05.2026", label: "Pirmā reģistrācija" }],
    },
    tjekbil: regBlock({
      mileage: [
        { date: "2026-03-06", odometer: "327400", country: "Dānija", origin: "Færdselsstyrelsen (synsrapport)" },
        { date: "2026-03-06", odometer: "327000", country: "Dānija", origin: "Motorstyrelsen (nodokļu reģistrs)" },
        { date: "2025-03-27", odometer: "316303", country: "Dānija", origin: "Færdselsstyrelsen (synsrapport)" },
        { date: "2025-03-27", odometer: "316000", country: "Dānija", origin: "Motorstyrelsen (nodokļu reģistrs)" },
        { date: "2011-04-15", odometer: "0", country: "Dānija", origin: "Pirmā reģistrācija" },
      ],
      timeline: [
        { date: "2025-11-19", odometer: "", country: "Dānija", event: "Reģistrācijas statuss: Noņemts no uzskaites" },
      ],
    }),
    carinfo: regBlock({
      rawUnprocessedData: CARINFO_DK_PAGE,
      statusRecords: "Satiksmē: nē",
      mileage: [
        { date: "2026-03-06", odometer: "327000", country: "Zviedrija", origin: "Rapporterede kilometertælleraflæsninger" },
        { date: "2025-03-27", odometer: "316000", country: "Zviedrija", origin: "Rapporterede kilometertælleraflæsninger" },
      ],
    }),
  });
}

describe("car.info tirgus valsts", () => {
  it("tirgus izvēlne «Sverige» nav Zviedrija; Dānijas lapa = Dānija", () => {
    expect(inferCarinfoMarketCountry(CARINFO_DK_PAGE)).toBe("Dānija");
    expect(inferCarinfoMarketCountry("Marked\nSverige\nNorway\nDanmark\nSaab 9-3")).toBe("");
    expect(inferCarinfoMarketCountry(CARINFO_SE_PAGE)).toBe("Zviedrija");
  });

  it("parseris Dānijas lapas nobraukumam liek Dāniju, ne Zviedriju", () => {
    const parsed = parseCarinfoPastedText(CARINFO_DK_PAGE);
    expect(parsed.mileage.length).toBeGreaterThan(0);
    expect(parsed.mileage.every((r) => r.country === "Dānija")).toBe(true);
  });

  it("parseris Zviedrijas lapai joprojām liek Zviedriju", () => {
    const parsed = parseCarinfoPastedText(CARINFO_SE_PAGE);
    expect(parsed.mileage.some((r) => r.country === "Zviedrija" && r.date === "2012-04-10")).toBe(true);
  });

  it("saglabātās «Zviedrija» rindas no Dānijas lapas tiek salabotas, SE lapa netiek aiztikta", () => {
    const dk = repairCarinfoBlockCountries(
      regBlock({ rawUnprocessedData: CARINFO_DK_PAGE, mileage: [{ date: "2026-03-06", odometer: "1", country: "Zviedrija", origin: "" }] }),
    );
    expect(dk.mileage[0]!.country).toBe("Dānija");
    const se = regBlock({ rawUnprocessedData: CARINFO_SE_PAGE, mileage: [{ date: "2012-04-10", odometer: "1", country: "Zviedrija", origin: "" }] });
    expect(repairCarinfoBlockCountries(se)).toBe(se);
  });
});

describe("Saab tipa auto (YS3 WMI, DK→LV, car.info DK lapa)", () => {
  it("valstu laika josla, periodi, īpašnieki un AI nosaukums bez Zviedrijas", () => {
    const blocks = saabDkBlocks();
    expect(blocks.carinfo.mileage.filter((r) => r.date).every((r) => r.country === "Dānija")).toBe(true);
    expect(carinfoBlockMarketCountry(blocks.carinfo)).toBe("Dānija");
    const countries = new Set(collectWorkspaceCountryTimeline(blocks).map((e) => e.country));
    expect(countries.has("Zviedrija")).toBe(false);
    expect(countries.has("Dānija")).toBe(true);
    expect(collectRegistryCountryPeriods(blocks).some((p) => p.country === "Zviedrija")).toBe(false);
    const owners = synthesizeOwnerCountsFromBlocks({
      ...blocks,
      carinfo: { ...blocks.carinfo, ownersSummary: "3 īpašnieki" },
    });
    expect(owners.chosen.sweden).toBeUndefined();
    expect(owners.noteLine).not.toMatch(/Zviedr/);
    expect(aiSourceBlockLabel("carinfo", blocks)).toBe("DĀNIJAS REĢISTRI (car.info)");
  });

  it("PDF: nav Zviedrijas karoga, valsts vai «ZVIEDRIJAS REĢISTRI»", () => {
    const html = render(saabDkBlocks(), FAKE_SAAB_VIN);
    expect(html).not.toMatch(/Zviedrij|ZVIEDRIJ|🇸🇪|Sweden|SWE/);
    expect(html).toContain("🇩🇰");
    expect(html).not.toContain("Dānija / Zviedrija");
  });
});

describe("Reāla SE→DK pārreģistrācija (Volvo, car.info SE lapa)", () => {
  function seDkBlocks(): WorkspaceSourceBlocks {
    const se = parseCarinfoPastedText(CARINFO_SE_PAGE);
    return mergeSourceBlocksWithDefaults({
      csdd: { vin: FAKE_VOLVO_VIN, makeModel: "VOLVO XC60", firstRegistration: "2010-03-01" },
      carinfo: regBlock({ rawUnprocessedData: CARINFO_SE_PAGE, mileage: se.mileage as unknown as Parameters<typeof regBlock>[0]["mileage"] }),
      tjekbil: regBlock({
        mileage: [{ date: "2019-02-11", odometer: "160000", country: "Dānija", origin: "Færdselsstyrelsen (synsrapport)" }],
        timeline: [
          { date: "2016-10-27", odometer: "", country: "Dānija", event: "Muitas apskate (imports)" },
        ],
      }),
    });
  }

  it("abas valstis paliek: Zviedrija pirms eksporta, Dānija pēc", () => {
    const blocks = seDkBlocks();
    const tl = collectWorkspaceCountryTimeline(blocks);
    const se = tl.filter((e) => e.country === "Zviedrija").map((e) => e.date);
    const dk = tl.filter((e) => e.country === "Dānija").map((e) => e.date);
    expect(se).toEqual(expect.arrayContaining(["2012-04-10", "2014-05-02"]));
    expect(dk).toContain("2019-02-11");
    expect(aiSourceBlockLabel("carinfo", blocks)).toBe("ZVIEDRIJAS REĢISTRI");
    const html = render(blocks, FAKE_VOLVO_VIN);
    expect(html).toContain("ZVIEDRIJAS REĢISTRI");
    expect(html).toContain("🇸🇪");
    expect(html).toContain("🇩🇰");
  });
});
