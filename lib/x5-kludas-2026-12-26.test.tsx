/**
 * 26.12: četras kļūdas, kas atrastas, pārbaudot BMW X5 atskaiti. Visi dati izdomāti.
 */
import { describe, expect, it } from "vitest";
import { AdminFlashMaxPanel } from "@/components/admin/AdminFlashMaxPanel";
import { AdminSourceBlockHeader } from "@/components/admin/AdminSourceBlockHeader";
import { defaultFlashMaxSelection, expandFlashMaxRunJobs, FLASH_MAX_JOBS } from "@/lib/admin-flash-max";
import {
  adminSourceBlockPhoneLabel,
  emptyAutoRecordsBlock,
  emptyVinRegistryBlock,
  mergeSourceBlocksWithDefaults,
  toPdfManualVendorBlocks,
  type AutoRecordsBlockState,
} from "@/lib/admin-source-blocks";
import { lintClientReportPdfHtml } from "@/lib/client-report-pdf-lint";
import { buildDealerCodeFactsForPrompt } from "@/lib/dealer-code-facts-prompt";
import { buildEngineOilFactsLines } from "@/lib/engine-oil-prompt-list";
import { parseEquipmentOilInterval } from "@/lib/oem-oil-interval";
import {
  applyDefaultOemLine,
  buildOilIntervalSeriesForBlock,
  oilIntervalNotesWithRequiredNotes,
  oilOemUnknownForBlock,
  resolveOilIntervalOemWithSource,
} from "@/lib/oil-change-interval-chart";
import { buildDealerVisitSummary, buildDealerVisitSummaryHtml } from "@/lib/pdf-dealer-timeline";
import { renderHtml } from "@/lib/test-render";
import { CLIENT_INTERNAL_NOTE_RE, stripInternalOperatorRefs } from "@/lib/vin-registry-client-text";
import { mapTjekbilPayload } from "@/lib/vin-sources/tjekbil-map";

const BMW_VIN = "WBAZZZ00ZL0000001"; // sintētisks

/** Eļļas maiņas ar 27 500 km / 20 mēn. soli: zem 30 000, virs 25 000. */
function bmwBlock(equipment: { code: string; description: string }[], oemKm?: number): AutoRecordsBlockState {
  const b = emptyAutoRecordsBlock();
  b.outvinReport = {
    ...(b.outvinReport as object),
    vehicleInfo: { vinCode: BMW_VIN, model: "X5 xDrive30d", fuel: "diesel" },
    equipment,
  } as never;
  b.serviceWorks = [
    { date: "10.01.2021", odometer: "10000", location: "", works: "Motoreļļas maiņa, eļļas filtrs" },
    { date: "10.09.2022", odometer: "37500", location: "", works: "Motoreļļas maiņa, eļļas filtrs" },
  ];
  if (oemKm) b.oilIntervalChart = { rows: [], oemKm, oemMonths: 12, highlightOverOem: true, useSavedRows: false };
  return b;
}
const known = (km: number, months: number | null) => ({ status: "known", oem: { km, kmMin: null, months } });

describe("1. eļļas intervāls no komplektācijas", () => {
  it("nolasa aprakstu EN / LV / DE / RU, kodu vien neizmanto", () => {
    for (const d of [
      "Oil service interval - 24 months/25,000 km",
      "S08KB Oil service interval 24 mths / 25.000 km",
      "Eļļas maiņas intervāls: 24 mēneši / 25 000 km",
      "Eļļas apkopes intervāls 2 gadi/25 000 km",
      "Ölwartungsintervall 24 Monate/25.000 km",
      "Интервал замены масла 24 месяца / 25 000 км",
    ]) {
      expect(parseEquipmentOilInterval(d), d).toEqual(known(25_000, 24));
    }
    expect(parseEquipmentOilInterval("Oil service interval")).toBeNull();
    expect(parseEquipmentOilInterval("8KB")).toBeNull();
    expect(parseEquipmentOilInterval("Automatic transmission oil interval 60 000 km")).toBeNull();
    expect(parseEquipmentOilInterval("Service interval display 24 months")).toBeNull();
  });

  it("jūdzes pārrēķina; diapazons vai trūkstoši km - nav droši", () => {
    expect(parseEquipmentOilInterval("Oil service interval 12 months/10,000 miles")).toEqual(known(16_100, 12));
    expect(parseEquipmentOilInterval("Oil service interval 12 months/10,000 miles/16,000 km")).toEqual(known(16_000, 12));
    expect(parseEquipmentOilInterval("Oil service interval 15 000 - 30 000 km")).toEqual({ status: "unclear" });
    expect(parseEquipmentOilInterval("Oil service interval 12 months")).toEqual({ status: "unclear" });
  });

  it("uzvar BMW noklusējumu un AI tekstu visur: tabula, AI fakti, pirmā rinda, piebilde", () => {
    const b = bmwBlock([{ code: "S08KB", description: "Oil service interval - 24 months/25,000 km" }]);
    b.oilChangeIntervalNotes = "Ražotāja intervāls: 30 000 km / 24 mēn. Eļļa mainīta reizi.";
    expect(resolveOilIntervalOemWithSource(b)).toEqual({ oem: { km: 25_000, kmMin: null, months: 24 }, source: "equipment" });
    expect(buildOilIntervalSeriesForBlock(b).points.some((p) => p.tone === "stretch")).toBe(true);
    expect(applyDefaultOemLine(b, b.oilChangeIntervalNotes)).toContain("Ražotāja intervāls: 25 000 km / 24 mēn.");
    expect(oilIntervalNotesWithRequiredNotes(b, b.oilChangeIntervalNotes, "lv")).toMatch(/25 000 km \/ 24 mēn[\s\S]*nenozīmē/);
    const facts = buildEngineOilFactsLines(mergeSourceBlocksWithDefaults({ auto_records: b }))!.join("\n");
    expect(facts).toContain("25 000 km / 24 mēn.");
    expect(facts).not.toContain("30 000 km");
  });

  it("admina norma uzvar; bez opcijas paliek noklusējums; pretrunīga opcija - nav droši zināms", () => {
    const eq = [{ code: "S08KB", description: "Oil service interval - 24 months/25,000 km" }];
    expect(resolveOilIntervalOemWithSource(bmwBlock(eq, 15_000))?.source).toBe("admin");
    expect(resolveOilIntervalOemWithSource(bmwBlock([{ code: "S402A", description: "Panorama roof" }]))?.oem.km).toBe(30_000);
    const two = bmwBlock([...eq, { code: "S08KA", description: "Oil service interval 24 months / 30.000 km" }]);
    expect(resolveOilIntervalOemWithSource(two)).toBeNull();
    expect(oilOemUnknownForBlock(two)).toBe(true);
  });
});

describe("2. garākais pārtraukums - pēc laika", () => {
  const row = (date: string, odometer: string) => ({ date, odometer, location: "", works: "Apkope: eļļas maiņa" });
  const rows = [row("01.01.2020", "10000"), row("01.07.2020", "32097"), row("01.07.2021", "38000"), row("01.07.2022", "51000")];

  it("12 mēn. / 13 000 km, nevis 6 mēn. / 22 097 km; vienādā laikā izšķir km", () => {
    expect(buildDealerVisitSummary(rows)?.longestGap).toEqual({ months: 12, km: 13_000 });
    for (const lang of ["lv", "en", "ru", "de"] as const) {
      const html = buildDealerVisitSummaryHtml(rows, null, lang);
      expect(html).toContain("13 000 km");
      expect(html).not.toContain("22 097");
    }
    const b = emptyAutoRecordsBlock();
    b.serviceWorks = rows;
    const facts = buildDealerCodeFactsForPrompt(mergeSourceBlocksWithDefaults({ auto_records: b }));
    expect(facts).toContain("Garākais periods bez servisa vizītēm: 12 mēn. / 13 000 km");
  });

  it("27.12: abi noapaļojas uz 12 mēn. - uzvar faktiski garākais, ne tas, kur vairāk km", () => {
    const near = [row("10.03.2020", "20000"), row("20.02.2021", "36000"), row("05.09.2021", "41000"), row("02.09.2022", "52000")];
    expect(buildDealerVisitSummary(near)?.longestGap).toEqual({ months: 12, km: 11_000 });
  });
});

describe("3. iekšējas norādes klienta PDF", () => {
  it("tjekbil piezīmē RAPEX skaits bez «skat. RAW»; saglabātajam pasūtījumam noņem PDF izvadē", () => {
    const mapped = mapTjekbilPayload({ dmr: {} as never, rapex: [{}, {}] });
    expect(mapped.notes).toContain("RAPEX / atsaukumu ieraksti: 2.");
    const blocks = mergeSourceBlocksWithDefaults({
      tjekbil: { ...emptyVinRegistryBlock(), autoNotes: "RAPEX / atsaukumu ieraksti: 10 (skat. RAW)." },
    });
    const pdf = toPdfManualVendorBlocks(blocks).find((b) => b.title === "DĀNIJAS REĢISTRI");
    expect(pdf?.autoNotes).toBe("RAPEX / atsaukumu ieraksti: 10.");
  });

  it("sargs: gatavajā HTML norādes noķer, parastu tekstu neaiztiek", () => {
    const hits = (t: string) => lintClientReportPdfHtml(`<body><p>${t}</p></body>`, "lv").filter((f) => f.rule === "internal-note").length;
    for (const t of ["10 (Skat. RAW)", "Atbilde nav klasificēta - pārbaudi RAW tekstu", "Bojājums, sk. admin panelī", "TODO pārbaudīt", "RAW dati"]) {
      expect(hits(t), t).toBe(1);
    }
    for (const t of ["Skat. dīlera datus", "Skatīt administratīvo aktu", "Pārbaudi eļļas līmeni", "Metodo ražotne", "Draw bar"]) {
      expect(hits(t), t).toBe(0);
      expect(stripInternalOperatorRefs(t)).toBe(t);
    }
    expect(CLIENT_INTERNAL_NOTE_RE.test(stripInternalOperatorRefs("Atbilde nav klasificēta - pārbaudi RAW tekstu"))).toBe(false);
  });
});

describe("4. car.info kartītes nosaukums pēc datu valsts", () => {
  const dk = mergeSourceBlocksWithDefaults({
    carinfo: {
      ...emptyVinRegistryBlock(),
      rawUnprocessedData: "Car.info Danmark",
      mileage: [{ date: "2020-01-01", odometer: "50000", country: "Dānija", origin: "" }],
    },
  });
  const empty = mergeSourceBlocksWithDefaults({});

  it("admina galvene (dators, telefons) un FLASH MAX saraksts", () => {
    const head = (phone: boolean) => renderHtml(<AdminSourceBlockHeader blockKey="carinfo" carinfo={dk.carinfo} phone={phone} />);
    expect(head(false)).toContain("DĀNIJAS REĢISTRI (car.info)");
    expect(head(true)).toContain("DĀNIJA (car.info)");
    expect(head(false) + head(true)).not.toContain("ZVIEDRIJ");
    const panel = renderHtml(
      <AdminFlashMaxPanel
        draft={{ selection: defaultFlashMaxSelection(), setSelection: () => undefined, notes: "", setNotes: () => undefined }}
        sourceBlocks={dk}
        size="touch"
      />,
    );
    expect(panel).toContain("DĀNIJAS REĢISTRI (car.info)");
    expect(panel).not.toContain("ZVIEDRIJAS REĢISTRI");
    const run = expandFlashMaxRunJobs([...FLASH_MAX_JOBS], dk).find((j) => j.id === "carinfo");
    expect(run?.runLabel).toBe("DĀNIJAS REĢISTRI (car.info)");
  });

  it("Zviedrijas vai tukšs bloks - kā līdz šim", () => {
    expect(adminSourceBlockPhoneLabel("carinfo", empty)).toBe("ZVIEDRIJA");
    expect(renderHtml(<AdminSourceBlockHeader blockKey="carinfo" phone={false} />)).toContain("ZVIEDRIJAS REĢISTRI");
  });
});
