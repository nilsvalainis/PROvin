/**
 * 18.12 (Nils, BMW 530d): laikposma josla - odometra kritumā iesaistītās avotu rindas un bojājumu ieraksti
 * PDF pēc noklusējuma ieslēgti; bojājuma kartītē redzams avota km. Dati izdomāti (BMW tipa vēsture).
 */
import { describe, expect, it } from "vitest";

import {
  mergeSourceBlocksWithDefaults,
  toPdfManualVendorBlocks,
  type WorkspaceSourceBlocks,
} from "@/lib/admin-source-blocks";
import {
  normalizeCarVerticalTimelineRow,
  vendorTimelineAutoPdfRowKey,
  vendorTimelineRowAutoPdfCandidate,
} from "@/lib/carvertical-pdf-parse";
import { buildClientReportDocumentHtml, type ClientReportPayload } from "@/lib/client-report-html";
import { lifecycleInputFromWorkspaceBlocks } from "@/lib/lifecycle-input-from-blocks";
import { pdfRowSig } from "@/lib/pdf-field-toggles";
import {
  buildVehicleLifecycleEvents,
  odometerDropInvolvedReadings,
  vendorTimelineAutoPdfKeysByBlock,
} from "@/lib/vehicle-lifecycle-timeline";

function ta(date: string, ratingLabel: string, ratingLevel: number | null, inspectionType: string) {
  return { date, inspectionType, ratingLabel, ratingLevel, maxDefectLevel: ratingLevel, smokeCoefficient: "", notes: "", defects: [] };
}

function bmwBlocks(): WorkspaceSourceBlocks {
  return {
    csdd: {
      registrationNumber: "AA0000",
      firstRegistration: "09.10.2015",
      firstRegistrationLatvia: "21.08.2023",
      previousRegistrationCountry: "VĀCIJA",
      mileageHistory: [
        { date: "06.09.2024", odometer: "244636", country: "Latvija" },
        { date: "22.08.2023", odometer: "215078", country: "Latvija" },
      ],
      technicalInspectionHistory: [
        ta("06.09.2024", "0 - Teicamā tehniskā stāvoklī", null, "pamatpārbaude"),
        ta("22.08.2023", "1 - Ar pieļaujamiem defektiem", 1, "pamatpārbaude"),
      ],
    },
    autodna: {
      serviceHistory: [
        { date: "22.08.2023", odometer: "215078", country: "Latvija" },
        { date: "01.05.2023", odometer: "230000", country: "Vācija" },
        { date: "01.01.2023", odometer: "223500", country: "Vācija" },
        { date: "01.08.2019", odometer: "180000", country: "Vācija" },
      ],
      incidents: [
        { incidentNo: "Vācija", csngDate: "05.2023", lossAmount: "800 - 900 €" },
        { incidentNo: "Vācija", csngDate: "01.2023", lossAmount: "20 000 - 21 000 €" },
      ],
      vehicleHistoryTimeline: [
        { date: "22.08.2023", country: "Latvija", description: "Veikta tehniskā apskate: Izgāja ar piezīmi", odometer: "215078", includeInPdf: true },
        { date: "01.05.2023", country: "", description: "Ziņots par odometra rādījumu", odometer: "230000", includeInPdf: false },
        { date: "01.01.2023", country: "", description: "Ziņots par odometra rādījumu", odometer: "223500", includeInPdf: false },
        { date: "01.08.2019", country: "", description: "Ziņots par odometra rādījumu", odometer: "180000", includeInPdf: false },
      ],
    },
    carvertical: {
      serviceHistory: [
        { date: "05.2023", odometer: "230000", country: "Vācija" },
        { date: "01.2023", odometer: "223500", country: "Vācija" },
      ],
      incidents: [
        { incidentNo: "Vācija", csngDate: "05.2023", lossAmount: "700 - 1 000 €" },
        { incidentNo: "Vācija", csngDate: "01.2023", lossAmount: "19 000 - 22 000 €" },
      ],
      vehicleHistoryTimeline: [
        { date: "01.01.2023", country: "Vācija", description: "Fiksēts bojājums", includeInPdf: false },
        { date: "01.05.2023", country: "Vācija", description: "Fiksēts bojājums", includeInPdf: false },
        { date: "01.08.2019", country: "Vācija", description: "Fiksēts novērtējums", includeInPdf: false },
      ],
    },
  } as unknown as WorkspaceSourceBlocks;
}

type Row = { date: string; description: string; odometer?: string; includeInPdf?: boolean; pdfManual?: boolean };

/** Izmaina vienu bloka laikposma rindu (pēc datuma un apraksta). */
function withRow(
  blocks: WorkspaceSourceBlocks,
  key: "autodna" | "carvertical",
  match: (r: Row) => boolean,
  patch: Partial<Row>,
): WorkspaceSourceBlocks {
  const b = (blocks as unknown as Record<string, { vehicleHistoryTimeline: Row[] }>)[key]!;
  b.vehicleHistoryTimeline = b.vehicleHistoryTimeline.map((r) => (match(r) ? { ...r, ...patch } : r));
  return blocks;
}

function events(blocks: WorkspaceSourceBlocks) {
  return buildVehicleLifecycleEvents(lifecycleInputFromWorkspaceBlocks(blocks));
}

function lifecycleHtml(blocks: WorkspaceSourceBlocks): string {
  const input = lifecycleInputFromWorkspaceBlocks(blocks);
  const html = buildClientReportDocumentHtml({
    payload: {
      sessionId: "cs_test",
      vin: "WBA00000000000001",
      created: Date.now(),
      amountTotal: 7999,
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
      ...input,
    } as unknown as ClientReportPayload,
    portfolio: [],
    pdfInsights: [],
    dateFmt: new Intl.DateTimeFormat("lv-LV"),
    formatBytes: () => "0 B",
  });
  const start = html.indexOf('pdf-lifecycle-zone" role="region"');
  return html.slice(start, html.indexOf("</ol>", start));
}

/** Vienas laika joslas kartītes HTML pēc datuma un virsraksta. */
function card(zone: string, date: string, title: string): string {
  const items = zone.split('<li class="pdf-life-item').slice(1);
  const hit = items.find((x) => x.includes(`>${date}<`) && x.includes(`<span>${title}</span>`));
  return hit ?? "";
}

describe("1) noklusējums: krituma rādījumi un bojājumi PDF ieslēgti", () => {
  it("PDF bloki nes nekad neaiztiktās bojājumu / km rindas kā kandidātus", () => {
    const vendor = toPdfManualVendorBlocks(mergeSourceBlocksWithDefaults(bmwBlocks()));
    const adna = vendor.find((b) => b.title === "AutoDNA")!;
    const cv = vendor.find((b) => b.title === "CarVertical")!;
    expect(adna.pdfAutoTimelineCandidates?.map((r) => r.odometer)).toEqual(["230000", "223500", "180000"]);
    expect(cv.pdfAutoTimelineCandidates?.map((r) => r.description)).toEqual(["Fiksēts bojājums", "Fiksēts bojājums"]);
    // Parastais PDF laikposms (AI, tabulas) tās nesaņem.
    expect(adna.vehicleHistoryTimeline?.some((r) => r.description === "Ziņots par odometra rādījumu")).toBe(false);
  });

  it("krituma rādījumi: pirms (230 000 km, 05.2023) un pēc (215 078 km, 08.2023)", () => {
    const readings = odometerDropInvolvedReadings(lifecycleInputFromWorkspaceBlocks(bmwBlocks()));
    expect(readings).toEqual(
      expect.arrayContaining([
        { km: "230000", month: "2023-05" },
        { km: "215078", month: "2023-08" },
      ]),
    );
    expect(readings.some((r) => r.km === "223500")).toBe(false);
  });

  it("admin ķekši: ieslēgti 230 000 km rādījums un bojājumi; citas km rindas paliek izslēgtas", () => {
    const keys = vendorTimelineAutoPdfKeysByBlock(lifecycleInputFromWorkspaceBlocks(bmwBlocks()));
    const adna = keys.get("AutoDNA")!;
    expect(adna.has(vendorTimelineAutoPdfRowKey({ date: "01.05.2023", description: "Ziņots par odometra rādījumu", odometer: "230000" }))).toBe(true);
    expect(adna.has(vendorTimelineAutoPdfRowKey({ date: "01.01.2023", description: "Ziņots par odometra rādījumu", odometer: "223500" }))).toBe(false);
    expect(adna.has(vendorTimelineAutoPdfRowKey({ date: "01.08.2019", description: "Ziņots par odometra rādījumu", odometer: "180000" }))).toBe(false);
    expect(keys.get("CarVertical")?.size).toBe(2);
  });

  it("ar roku izslēgta rinda paliek izslēgta; ar roku ieslēgta - ieslēgta", () => {
    const off = withRow(bmwBlocks(), "autodna", (r) => r.odometer === "230000", { includeInPdf: false, pdfManual: true });
    withRow(off, "carvertical", (r) => r.date === "01.01.2023", { includeInPdf: false, pdfManual: true });
    const keys = vendorTimelineAutoPdfKeysByBlock(lifecycleInputFromWorkspaceBlocks(off));
    expect(keys.get("AutoDNA")?.size ?? 0).toBe(0);
    expect(keys.get("CarVertical")?.size).toBe(1);
    expect(vendorTimelineRowAutoPdfCandidate({ date: "01.01.2023", country: "", description: "Fiksēts bojājums", includeInPdf: false, pdfManual: true })).toBe(false);
    expect(vendorTimelineRowAutoPdfCandidate({ date: "01.01.2023", country: "", description: "Fiksēts bojājums", includeInPdf: false })).toBe(true);
    expect(vendorTimelineRowAutoPdfCandidate({ date: "01.01.2023", country: "", description: "Reģistrēts", includeInPdf: false })).toBe(false);
  });

  it("karogs «pdfManual» saglabājas un nemaina rindas parakstu (PDF rindu slēdžiem)", () => {
    const raw = { date: "01.05.2023", country: "", description: "Ziņots par odometra rādījumu", odometer: "230000", includeInPdf: false, pdfManual: true };
    expect(normalizeCarVerticalTimelineRow(raw).pdfManual).toBe(true);
    expect(normalizeCarVerticalTimelineRow({ ...raw, pdfManual: undefined }).pdfManual).toBeUndefined();
    expect(pdfRowSig(raw)).toBe(pdfRowSig({ ...raw, pdfManual: undefined }));
  });
});

describe("laika josla (BMW tipa vēsture)", () => {
  const ev = events(bmwBlocks());

  it("230 000 km - viena kartīte ar AutoDNA un CarVertical punktiem (bez dublikāta)", () => {
    const hits = ev.filter((e) => e.odometer === "230000");
    expect(hits).toHaveLength(1);
    expect(hits[0]!.date).toBe("01.05.2023");
    expect(hits[0]!.sources).toEqual(expect.arrayContaining(["AutoDNA", "CarVertical"]));
  });

  it("«Fiksēts bojājums» pievienojas tā paša mēneša bojājuma kartītei (nav otras kartītes)", () => {
    expect(ev.filter((e) => e.title === "Fiksēts bojājums")).toHaveLength(0);
    expect(ev.filter((e) => e.kind === "incident")).toHaveLength(2);
  });

  it("bojājums bez negadījuma kartītes tajā mēnesī - redzams pats", () => {
    const blocks = bmwBlocks();
    const cv = (blocks as unknown as Record<string, { vehicleHistoryTimeline: Row[] }>).carvertical!;
    cv.vehicleHistoryTimeline.push({ date: "01.07.2024", description: "Fiksēts bojājums", includeInPdf: false, ...{ country: "Latvija" } });
    const e = events(blocks).filter((x) => x.title === "Fiksēts bojājums");
    expect(e).toHaveLength(1);
    expect(e[0]!.date).toBe("01.07.2024");
  });

  it("01.2023 bojājuma kartīte: 223 500 km no tā paša avota", () => {
    const jan = ev.find((e) => e.kind === "incident" && e.date === "01.2023")!;
    expect(jan.odometer).toBe("223500");
    expect(jan.incidentOdometerOwned).toBe(true);
    const may = ev.find((e) => e.kind === "incident" && e.date === "05.2023")!;
    expect(may.incidentOdometerOwned ?? false).toBe(false);
  });

  it("ar roku ieķeksēts «Ziņots par odometra rādījumu» 223 500 km - nav otras kartītes", () => {
    const on = withRow(bmwBlocks(), "autodna", (r) => r.odometer === "223500", { includeInPdf: true, pdfManual: true });
    const e = events(on).filter((x) => x.odometer === "223500");
    expect(e).toHaveLength(1);
    expect(e[0]!.kind).toBe("incident");
  });

  it("krituma kartīte: ar kuru rādījumu salīdzināts, valsts un datums (#1856)", () => {
    const a = ev.filter((e) => e.kind === "anomaly");
    expect(a).toHaveLength(1);
    expect(a[0]!.detail).toBe("230 000 km · Vācija · 01.05.2023 → 215 078 km · -14 922 km");
    expect(a[0]!.sources).toContain("CSDD");
  });
});

describe("2) PDF: km bojājuma kartītē blakus EUR", () => {
  const zone = lifecycleHtml(bmwBlocks());

  // 18.12 (Nils, 01b-A): birka «Bojājums» aizstāj dublēto virsrakstu; summa ar etiķeti «Novērtējums», km zem tās.
  const flagCard = (date: string) =>
    zone
      .split('<li class="pdf-life-item')
      .slice(1)
      .find((x) => x.includes(`>${date}<`) && x.includes('pdf-life-tag--') && x.includes(">Bojājums</span>")) ?? "";

  it("01.2023 - EUR diapazons un 223 500 km vienā kartītē", () => {
    const c = flagCard("01.2023");
    expect(c).toContain('pdf-life-val__lab">Novērtējums');
    expect(c).toMatch(/<span class="pdf-life-val__sub">223\s500 km<\/span>/);
  });

  it("05.2023 - tikai EUR (230 000 km ir savā kartītē ar avotiem)", () => {
    const c = flagCard("05.2023");
    expect(c).toContain('pdf-life-val__lab">Novērtējums');
    expect(c).not.toContain("pdf-life-val__sub");
    expect(zone).toMatch(/230\s000 km/);
  });

  it("bez krāsaina teksta km pill (tas pats neitrālais stils kā servisa kartītēm)", () => {
    expect(zone).not.toMatch(/pdf-life-km[^"]*--red/);
  });
});
