/**
 * 09.12 regresija pēc #1831 uz ĪSTO Porsche datu formas (teksti precīzi, VIN / numurs sintētiski):
 * - AutoDNA rinda «Transportlīdzekļa noņemšana no uzskaites» 25.06.2026 ar IZSLĒGTU PDF ķeksi;
 * - CSDD «Noņemts no uzskaites, atļauts piedalīties ceļu satiksmē līdz 30.06.2026»;
 * - dīleris 12.05.2026 8 km «Pirmsatdošanas pārbaude (PDI), pirmsapkalpošanas pārbaude»;
 * - CSDD TA «Novērtējums: **».
 */
import { describe, expect, it } from "vitest";
import {
  createDefaultSourceBlocks,
  emptyAutoRecordsBlock,
  toPdfManualVendorBlocks,
  type CsddFormFields,
} from "@/lib/admin-source-blocks";
import { buildClientReportDocumentHtml, type ClientReportPayload } from "@/lib/client-report-html";
import type { ClientReportLang } from "@/lib/client-report-i18n";
import { mergePdfVisibility } from "@/lib/pdf-visibility";
import { computeProvinInfoBannersFromPayloadSlice } from "@/lib/provin-alert-banners";
import { buildCsddOwnerMileageBlockHtml } from "@/lib/owner-mileage-block-html";
import { classifyDealerVisitKinds, dealerVisitTimelineTitle } from "@/lib/dealer-visit-kind";
import { buildDealerServiceVisitsHtml } from "@/lib/pdf-dealer-service-visits";
import { buildPreviousInspectionBlockHtml, buildTechnicalInspectionHistoryTableHtml } from "@/lib/csdd-inspection-history-html";
import { emptyCsddPreviousInspectionBlock } from "@/lib/csdd-extended-parse";

const NOW = Date.UTC(2026, 11, 9);
const VIN = "WP1ZZZ9YZTDA00000";
const PDI_WORKS = "Pirmsatdošanas pārbaude (PDI), pirmsapkalpošanas pārbaude";

function workspace() {
  const ws = createDefaultSourceBlocks();
  ws.csdd = {
    ...ws.csdd,
    registrationStatus: "Noņemts no uzskaites, atļauts piedalīties ceļu satiksmē līdz 30.06.2026",
    firstRegistrationLatvia: "18.06.2026",
    firstRegistration: "18.06.2026",
    ownerRegistrationEvents: [{ date: "18.06.2026", label: "Pirmā reģistrācija Latvijā" }],
    mileageHistory: [{ date: "18.06.2026", odometer: "15", country: "Latvija" }],
    prevInspectionDate: "2026-06-18",
    prevInspectionBlock: {
      ...emptyCsddPreviousInspectionBlock(),
      inspectionType: "Pamatpārbaude",
      inspectionDateText: "18.06.2026",
      odometer: "15",
      ratingLabel: "**",
    },
  } as CsddFormFields;
  ws.autodna = {
    ...ws.autodna,
    vehicleHistoryTimeline: [
      { date: "18.06.2026", country: "Latvija", description: "Transportlīdzekļa reģistrācija", includeInPdf: false },
      { date: "25.06.2026", country: "Latvija", description: "Transportlīdzekļa noņemšana no uzskaites", includeInPdf: false },
    ],
  };
  return ws;
}

function dealer() {
  const ar = emptyAutoRecordsBlock();
  ar.serviceHistory = [{ date: "12.05.2026", odometer: "8", country: "Vācija" }];
  ar.serviceWorks = [{ date: "12.05.2026", odometer: "8", location: "Porsche Zentrum", works: PDI_WORKS }];
  return ar;
}

function payload(): ClientReportPayload {
  const ws = workspace();
  return {
    sessionId: "cs_test",
    vin: VIN,
    created: NOW,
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
    csddForm: ws.csdd,
    autoRecordsBlock: dealer(),
    manualVendorBlocks: toPdfManualVendorBlocks(ws),
    pdfVisibility: mergePdfVisibility({}),
  } as unknown as ClientReportPayload;
}

function doc(lang: ClientReportLang): string {
  return buildClientReportDocumentHtml({
    payload: payload(),
    portfolio: [],
    pdfInsights: [],
    dateFmt: new Intl.DateTimeFormat("lv-LV"),
    formatBytes: () => "0 B",
    lang,
  });
}

const text = (html: string) =>
  html
    .replace(/<style[\s\S]*?<\/style>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ");

describe("2) noņemšana no uzskaites - AutoDNA rinda ar izslēgtu PDF ķeksi", () => {
  it("toPdfManualVendorBlocks nodod rindu kā deregistrationHints", () => {
    const blocks = toPdfManualVendorBlocks(workspace());
    const adna = blocks.find((b) => (b.deregistrationHints ?? []).length > 0);
    expect(adna?.deregistrationHints?.[0]?.date).toBe("25.06.2026");
    expect(adna?.vehicleHistoryTimeline ?? []).toEqual([]);
  });

  it("kartīte: 7 dienas, 18.06.2026 - 25.06.2026 (LV / RU)", () => {
    const ws = workspace();
    for (const [lang, want] of [["lv", "7 dienas"], ["ru", "7 дн."]] as const) {
      const b = computeProvinInfoBannersFromPayloadSlice(
        { csddForm: ws.csdd, manualVendorBlocks: toPdfManualVendorBlocks(ws) },
        new Date(NOW),
        lang,
      )[0];
      expect(b?.value).toBe(want);
      expect(b?.note).toBe("18.06.2026 - 25.06.2026");
    }
  });

  it("īpašnieku bloks: 7 d., 18.06.2026-25.06.2026, bez «šodien» / «сегодня»", () => {
    const ws = workspace();
    for (const lang of ["lv", "ru"] as const) {
      const html = buildCsddOwnerMileageBlockHtml(ws.csdd, [], {
        nowMs: NOW,
        lang,
        manualVendorBlocks: toPdfManualVendorBlocks(ws),
      });
      expect(html).toContain("18.06.2026-25.06.2026");
      expect(html).not.toMatch(/šodien|сегодня|today/i);
      expect(html).not.toContain("30.06.2026");
    }
  });

  it("bez AutoDNA datuma - robeža 30.06.2026 ar «≤», bet arī bez «šodien»", () => {
    const ws = workspace();
    const html = buildCsddOwnerMileageBlockHtml(ws.csdd, [], { nowMs: NOW, lang: "ru" });
    expect(html).toContain("≤ 30.06.2026");
    expect(html).not.toMatch(/сегодня|šodien/i);
  });
});

describe("3) PDI ar «pirmsapkalpošanas pārbaude» - nav «Apkope»", () => {
  it("klasifikācija un virsraksts", () => {
    expect(classifyDealerVisitKinds(PDI_WORKS).primary).toBe("delivery");
    expect(dealerVisitTimelineTitle(PDI_WORKS)).toBe("Pirmspārdošanas pārbaude");
    // Pati par sevi «pirmsapkalpošanas pārbaude» nav PDI.
    expect(classifyDealerVisitKinds("pirmsapkalpošanas pārbaude").primary).not.toBe("delivery");
  });

  it("servisa vēsture: tīra rinda, bez dubulta skaidrojuma (LV / RU)", () => {
    const row = { date: "12.05.2026", odometer: "8", location: "Porsche Zentrum", works: PDI_WORKS };
    const lv = buildDealerServiceVisitsHtml([row], { lang: "lv" });
    expect(lv).toContain("pdf-svc-tag--delivery");
    expect(text(lv)).toContain("Pirmsatdošanas pārbaude (PDI)");
    expect(text(lv)).not.toMatch(/pirmspārdošanas sagatavošana|nav regulārā apkope|pirmsapkalpošanas/);
    expect(lv).not.toContain(">Apkope<");
    const ru = buildDealerServiceVisitsHtml([row], { lang: "ru" });
    expect(text(ru)).toContain("Предпродажная подготовка");
    expect(text(ru)).not.toMatch(/не плановое ТО/);
    expect(ru).not.toContain(">ТО<");
  });
});

describe("4) TA defektu tabula", () => {
  it("«**» - nav vērtējuma kolonnas un nav «Nov.»", () => {
    const b = { ...emptyCsddPreviousInspectionBlock(), inspectionType: "Pamatpārbaude", inspectionDateText: "18.06.2026", odometer: "15", ratingLabel: "Novērtējums: **" };
    const html = buildPreviousInspectionBlockHtml(b, "18.06.2026");
    expect(html).toContain("Bez vērtējuma");
    expect(html).not.toMatch(/Nov\.|\*\*/);
  });

  it("ar vērtējumu - galvene «Novērtējums» atsevišķā šūnā; defekti bez vērtējuma - viena kolonna", () => {
    const base = { date: "10.07.2025", inspectionType: "pamatpārbaude", ratingLevel: 1 as const, maxDefectLevel: 1 as const, smokeCoefficient: "", notes: "" };
    const rated = buildTechnicalInspectionHistoryTableHtml([
      { ...base, ratingLabel: "1 - Ar pieļaujamiem defektiem", defects: [{ code: "8.4.1.", rating: "1", description: "Sūcas eļļa." }] },
    ]);
    expect(rated).toContain('<th scope="col" class="pdf-csdd-defect-th-nov">Novērtējums</th><th scope="col">Trūkumi vai bojājumi</th>');
    expect(rated).not.toContain(">Nov.<");
    const unrated = buildTechnicalInspectionHistoryTableHtml([
      { ...base, ratingLabel: "1 - Ar pieļaujamiem defektiem", defects: [{ code: "8.4.1.", rating: "", description: "Sūcas eļļa." }] },
    ]);
    expect(unrated).not.toContain("Novērtējums</th>");
    expect(unrated).toContain("mirror-table--csdd-defect-1col");
  });
});

describe("pilns PDF HTML no fiksturas (LV / RU)", () => {
  for (const lang of ["lv", "ru"] as const) {
    it(lang, () => {
      const t = text(doc(lang));
      expect(t).not.toMatch(lang === "lv" ? /\bšodien\b/i : /сегодня/i);
      expect(t).not.toMatch(/\bNOV\.|\bNov\./);
      expect(t).not.toMatch(lang === "lv" ? /12\.05\.2026[^.]{0,40}\bApkope\b/ : /12\.05\.2026[^.]{0,40}\bТО\b/);
      expect(t).not.toMatch(/\bApkope\b 8 km|\bТО\b 8 km/);
      // Sadaļas tiešām ir dokumentā (tests nav tukšs).
      expect(t).toContain("18.06.2026-25.06.2026");
      expect(t).toContain(lang === "lv" ? "Pirmspārdošanas pārbaude" : "Предпродажная подготовка");
      expect(t).toContain(lang === "lv" ? "Bez vērtējuma" : "Без оценки");
    });
  }
});
