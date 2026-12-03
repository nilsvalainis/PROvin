/**
 * Lauku / rindu PDF slēdži (Nils 02.12.2026): izslēgts lauks vai rinda klienta PDF HTML neparādās,
 * ieslēgts - paliek; CheckCar specifikācija / servisi pēc noklusējuma nav, ar slēdzi ir.
 */
import { describe, expect, it } from "vitest";
import { createDefaultSourceBlocks, emptyCsddFields, type WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";
import { buildClientReportDocumentHtml, type ClientReportPayload } from "@/lib/client-report-html";
import { mergePdfVisibility } from "@/lib/pdf-visibility";
import {
  normalizePdfFieldToggles,
  pdfFieldOn,
  pdfRowKey,
  setPdfFieldToggle,
  type PdfFieldToggles,
} from "@/lib/pdf-field-toggles";
import { applyPdfFieldToggles, migratePdfRowTogglesOnEdit, PDF_FIELD_GROUPS, PDF_FIELD_ROWS, pdfTcaRecordKey, pdfTcaRowKey, pdfTcaSectionKey } from "@/lib/pdf-field-toggles-apply";
import { buildCcVinPdfInnerHtml } from "@/lib/cc-vin-pdf-html";
import { auctionArchiveLotFacts } from "@/lib/auction-archive-facts";

const NOW = new Date("2026-12-02T10:00:00Z").getTime() / 1000;

function payloadFrom(blocks: WorkspaceSourceBlocks): ClientReportPayload {
  return {
    sessionId: "cs_test",
    vin: "WDC00000000000002",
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
    csddForm: blocks.csdd,
    autoRecordsBlock: blocks.auto_records,
    pdfVisibility: mergePdfVisibility({}),
  } as unknown as ClientReportPayload;
}

function html(blocks: WorkspaceSourceBlocks, toggles: PdfFieldToggles): string {
  return buildClientReportDocumentHtml({
    payload: payloadFrom(applyPdfFieldToggles(blocks, toggles)),
    portfolio: [],
    pdfInsights: [],
    dateFmt: new Intl.DateTimeFormat("lv-LV"),
    formatBytes: () => "0 B",
    lang: "lv",
  });
}

function csddBlocks(): WorkspaceSourceBlocks {
  const b = createDefaultSourceBlocks();
  b.csdd = {
    ...emptyCsddFields(),
    makeModel: "BMW 530D",
    color: "Zaļgans-mēļš",
    registrationNumber: "ZZ9999",
    mileageHistory: [
      { date: "12.03.2024", odometer: "187654", country: "Latvija" },
      { date: "10.03.2023", odometer: "165432", country: "Latvija" },
    ],
  };
  return b;
}

describe("pdf-field-toggles - glabāšana", () => {
  it("noklusējumā viss ieslēgts, izņemot CheckCar specifikāciju un servisus", () => {
    expect(pdfFieldOn(undefined, "csdd:color")).toBe(true);
    expect(pdfFieldOn(undefined, PDF_FIELD_GROUPS.ccSpecs)).toBe(false);
    expect(pdfFieldOn(undefined, PDF_FIELD_GROUPS.ccServices)).toBe(false);
  });

  it("glabā tikai atšķirības no noklusējuma; atpakaļ ieslēdzot ieraksts pazūd", () => {
    let t = setPdfFieldToggle(undefined, "csdd:color", false);
    expect(t).toEqual({ "csdd:color": false });
    t = setPdfFieldToggle(t, "csdd:color", true);
    expect(t).toEqual({});
    t = setPdfFieldToggle(t, PDF_FIELD_GROUPS.ccSpecs, true);
    expect(t).toEqual({ "cc_vin:specs": true });
  });

  it("pdfVisibility.fields pārdzīvo saglabāšanu (merge), nederīgās vērtības izmet", () => {
    const vis = mergePdfVisibility({ fields: { "csdd:color": false, "x:y": "nē", "csdd:vin": true } });
    expect(vis.fields).toEqual({ "csdd:color": false });
    expect(mergePdfVisibility({}).fields).toBeUndefined();
    expect(normalizePdfFieldToggles([])).toBeUndefined();
  });

  it("rindas atslēga nemainās no secības un PDF karodziņa, mainās no satura", () => {
    const a = { date: "01.01.2020", odometer: "100", country: "Latvija" };
    expect(pdfRowKey("csdd:mileage", a)).toBe(pdfRowKey("csdd:mileage", { country: "Latvija", odometer: "100", date: "01.01.2020", includeInPdf: true }));
    expect(pdfRowKey("csdd:mileage", a)).not.toBe(pdfRowKey("csdd:mileage", { ...a, odometer: "101" }));
  });
});

describe("pdf-field-toggles - klienta PDF HTML", () => {
  it("bez slēdžiem bloki nemainās (tas pats objekts)", () => {
    const b = csddBlocks();
    expect(applyPdfFieldToggles(b, {})).toBe(b);
  });

  it("izslēgts CSDD lauks PDF nav, pārējie ir", () => {
    const b = csddBlocks();
    const on = html(b, {});
    expect(on).toContain("Zaļgans-mēļš");
    const off = html(b, { "csdd:color": false });
    expect(off).not.toContain("Zaļgans-mēļš");
    expect(off).toContain("ZZ9999");
  });

  it("izslēgta CSDD nobraukuma rinda PDF nav, otra ir", () => {
    const b = csddBlocks();
    const row = b.csdd.mileageHistory[0]!;
    const out = applyPdfFieldToggles(b, { [pdfRowKey(PDF_FIELD_ROWS.csddMileage, row)]: false });
    expect(out.csdd.mileageHistory.map((r) => r.odometer)).toEqual(["165432"]);
    const doc = html(b, { [pdfRowKey(PDF_FIELD_ROWS.csddMileage, row)]: false });
    expect(doc).not.toMatch(/187[\s  ]?654/);
    expect(doc).toMatch(/165[\s  ]?432/);
  });

  it("dīlera rindas un auto informācijas lauks", () => {
    const b = createDefaultSourceBlocks();
    b.auto_records = {
      ...b.auto_records,
      serviceHistory: [
        { date: "05.05.2021", odometer: "77777", country: "Vācija" },
        { date: "06.06.2022", odometer: "88888", country: "Vācija" },
      ],
      comments: "Dīlera piezīme ABC",
    };
    const key = pdfRowKey(PDF_FIELD_ROWS.arMileage, b.auto_records.serviceHistory[0]);
    const out = applyPdfFieldToggles(b, { [key]: false, "auto_records:comments": false });
    expect(out.auto_records.serviceHistory.map((r) => r.odometer)).toEqual(["88888"]);
    expect(out.auto_records.comments).toBe("");
    expect(b.auto_records.comments).toBe("Dīlera piezīme ABC");
  });
});

describe("pdf-field-toggles - CheckCar / TheCarApi", () => {
  function cc(): WorkspaceSourceBlocks {
    const b = createDefaultSourceBlocks();
    b.cc_vin = {
      ...b.cc_vin,
      ownersCount: "3",
      specs: [{ label: "Dzinēja tilpums", value: "2993 cm3 SPECX" }],
      services: [{ date: "01.02.2020", odometer: "50000", description: "Eļļas maiņa SERVX" }],
      thecarapiRecords: [
        {
          site: "autobid",
          id: "42",
          date: "2024-01-01",
          venue: "Autobid",
          photoDate: "",
          photoUrls: [],
          fields: [
            { key: "start_price", label: "Sākuma cena", value: "12345" },
            { key: "color", label: "Krāsa", value: "SARKANAX" },
          ],
          raw: null,
          rawHistory: null,
          rawDetail: null,
          rawImages: null,
          photos: [],
        },
      ],
    };
    return b;
  }

  it("specifikācija un servisi pēc noklusējuma PDF nav, ieslēdzot - ir", () => {
    const off = buildCcVinPdfInnerHtml(applyPdfFieldToggles(cc(), {}).cc_vin);
    expect(off).not.toContain("SPECX");
    expect(off).not.toContain("SERVX");
    const on = buildCcVinPdfInnerHtml(
      applyPdfFieldToggles(cc(), { [PDF_FIELD_GROUPS.ccSpecs]: true, [PDF_FIELD_GROUPS.ccServices]: true }).cc_vin,
    );
    expect(on).toContain("SPECX");
    expect(on).toContain("SERVX");
  });

  it("bez apply (citi ceļi, piem. izsoļu arhīvs) specifikācija joprojām nedrukājas", () => {
    expect(buildCcVinPdfInnerHtml(cc().cc_vin)).not.toContain("SPECX");
  });

  it("TheCarApi ierakstu, sadaļu un faktu rindu var izslēgt (izsoles kartītes fakti)", () => {
    const r = applyPdfFieldToggles(cc(), { [pdfTcaRecordKey("autobid", "42")]: false }).cc_vin;
    expect(r.thecarapiRecords).toEqual([]);
    const base = cc();
    const facts0 = auctionArchiveLotFacts(base.cc_vin.thecarapiRecords![0]!, { showPrices: true });
    const anyPrice = facts0.prices[0];
    expect(anyPrice?.k).toBe("Sākuma cena");
    const t: PdfFieldToggles = { [pdfTcaSectionKey("autobid", "42", "photos")]: false };
    if (anyPrice) t[pdfTcaRowKey("autobid", "42", "prices", anyPrice.k)] = false;
    const rec = applyPdfFieldToggles(base, t).cc_vin.thecarapiRecords![0]!;
    expect(rec.pdfHide?.sections).toContain("photos");
    expect(rec.photos).toEqual([]);
    const facts = auctionArchiveLotFacts(rec, { showPrices: true });
    if (anyPrice) expect(facts.prices.map((x) => x.k)).not.toContain(anyPrice.k);
    const noPrices = applyPdfFieldToggles(base, { [pdfTcaSectionKey("autobid", "42", "prices")]: false }).cc_vin.thecarapiRecords![0]!;
    expect(auctionArchiveLotFacts(noPrices, { showPrices: true }).prices).toEqual([]);
    // Admin (bez apply) redz visu.
    expect(base.cc_vin.thecarapiRecords![0]!.pdfHide).toBeUndefined();
  });

  it("izslēgts CheckCar īpašnieku skaits", () => {
    expect(applyPdfFieldToggles(cc(), { "cc_vin:ownersCount": false }).cc_vin.ownersCount).toBe("");
  });
});

describe("pdf-field-toggles - rindas labošana", () => {
  it("izslēgta rinda paliek izslēgta arī pēc labošanas", () => {
    const b = csddBlocks();
    const row = b.csdd.mileageHistory[1]!;
    const t = { [pdfRowKey(PDF_FIELD_ROWS.csddMileage, row)]: false };
    const edited = { ...b.csdd, mileageHistory: [b.csdd.mileageHistory[0]!, { ...row, odometer: "165433" }] };
    const next = migratePdfRowTogglesOnEdit(t, "csdd", b.csdd, edited);
    expect(next).not.toBeNull();
    expect(pdfFieldOn(next, pdfRowKey(PDF_FIELD_ROWS.csddMileage, edited.mileageHistory[1]))).toBe(false);
    expect(pdfFieldOn(next, pdfRowKey(PDF_FIELD_ROWS.csddMileage, edited.mileageHistory[0]))).toBe(true);
    expect(migratePdfRowTogglesOnEdit({}, "csdd", b.csdd, edited)).toBeNull();
  });
});
