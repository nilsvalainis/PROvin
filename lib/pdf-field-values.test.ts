/**
 * Admina vērtību labojumi (Nils 02.12.2026: «jebkurš ielasītais lauks ir labojams»): oriģināls paliek avota
 * datos, labojums pārklāj klienta PDF; papildu ķekši (AutoDNA meklējumi, CARFAX ātrā pārbaude, TA rindas),
 * «Citi avoti» stabilie id un «OneAuto PDF» slēdzis ar ieslēgtu dīleri.
 */
import { describe, expect, it } from "vitest";
import {
  createDefaultSourceBlocks,
  emptyCitiAvotiSection,
  emptyCsddFields,
  freezeCitiSectionPdfIds,
  mergeSourceBlocksWithDefaults,
  toPdfCarfaxBlock,
  type WorkspaceSourceBlocks,
} from "@/lib/admin-source-blocks";
import { buildClientReportDocumentHtml, type ClientReportPayload } from "@/lib/client-report-html";
import { mergePdfVisibility } from "@/lib/pdf-visibility";
import { pdfRowKey, setPdfFieldValue, type PdfFieldToggles, type PdfFieldValues } from "@/lib/pdf-field-toggles";
import {
  applyPdfFieldToggles,
  applyPriceHistoryValues,
  CARFAX_MILEAGE_CHECK_LABEL,
  citiSectionPdfBlock,
  migratePdfRowTogglesOnEdit,
  pdfCarfaxKey,
  pdfPriceRowValueKey,
  pdfRowsPrefix,
  pdfTcaRowKey,
  PDF_FIELD_ROWS,
} from "@/lib/pdf-field-toggles-apply";
import { auctionArchiveLotFacts } from "@/lib/auction-archive-facts";
import { buildThecarapiPdfModel } from "@/lib/thecarapi-pdf-model";
import { emptyCarfaxReport } from "@/lib/carfax-report-parse";
import { emptyOneautoIngest, stripOneautoFromAutoRecords } from "@/lib/oneauto-to-auto-records";
import { buildOemDealerDocumentHtml } from "@/lib/pdf-dealer-oem";

const NOW = new Date("2026-12-02T10:00:00Z").getTime() / 1000;

function payloadFrom(
  blocks: WorkspaceSourceBlocks,
  vis: Record<string, unknown> = {},
  extra: Partial<ClientReportPayload> = {},
): ClientReportPayload {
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
    pdfVisibility: mergePdfVisibility(vis),
    ...extra,
  } as unknown as ClientReportPayload;
}

function doc(p: ClientReportPayload): string {
  return buildClientReportDocumentHtml({
    payload: p,
    portfolio: [],
    pdfInsights: [],
    dateFmt: new Intl.DateTimeFormat("lv-LV"),
    formatBytes: () => "0 B",
    lang: "lv",
  });
}

describe("vērtību labojumi - glabāšana", () => {
  it("labojums glabājas `pdfVisibility.values`, oriģinālam vienāds / null - noņemts", () => {
    let v: PdfFieldValues = setPdfFieldValue(undefined, "a", "jauns", "vecs");
    expect(v).toEqual({ a: "jauns" });
    v = setPdfFieldValue(v, "a", "vecs", "vecs");
    expect(v).toEqual({});
    v = setPdfFieldValue({ a: "x", b: "y" }, "a", null);
    expect(v).toEqual({ b: "y" });
    expect(mergePdfVisibility({ values: { a: "1", b: 2, "": "z" } }).values).toEqual({ a: "1" });
    expect(mergePdfVisibility({}).values).toBeUndefined();
  });
});

describe("vērtību labojumi - TheCarApi izsoles", () => {
  function blocks(): WorkspaceSourceBlocks {
    const b = createDefaultSourceBlocks();
    b.cc_vin = {
      ...b.cc_vin,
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
            { key: "seller_name", label: "Pārdevējs", value: "ORIGSELLER" },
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

  it("labotā fakta vērtība iet PDF, oriģināls paliek ierakstā un admin skatā", () => {
    const b = blocks();
    const orig = auctionArchiveLotFacts(b.cc_vin.thecarapiRecords![0]!, { showPrices: true });
    expect(orig.sale.find((x) => x.k === "Pārdevējs")?.v).toBe("ORIGSELLER");
    const values = { [pdfTcaRowKey("autobid", "42", "sale", "Pārdevējs")]: "LABOTSPARDEVEJS" };
    const rec = applyPdfFieldToggles(b, {}, values).cc_vin.thecarapiRecords![0]!;
    const facts = auctionArchiveLotFacts(rec, { showPrices: true });
    expect(facts.sale.find((x) => x.k === "Pārdevējs")?.v).toBe("LABOTSPARDEVEJS");
    expect(rec.fields.find((f) => f.key === "seller_name")?.value).toBe("ORIGSELLER");
    expect(b.cc_vin.thecarapiRecords![0]!.pdfHide).toBeUndefined();
  });

  it("modeļa sadaļas rinda (pamatdati / cenas) arī labojama", () => {
    const b = blocks();
    const model = buildThecarapiPdfModel(b.cc_vin.thecarapiRecords![0]!);
    const row = model.prices[0] ?? model.basics[0];
    expect(row).toBeTruthy();
    const section = model.prices[0] ? "prices" : "basics";
    const values = { [pdfTcaRowKey("autobid", "42", section, row!.label)]: "999 LABOTS" };
    const rec = applyPdfFieldToggles(b, {}, values).cc_vin.thecarapiRecords![0]!;
    const m2 = buildThecarapiPdfModel(rec);
    const list = section === "prices" ? m2.prices : m2.basics;
    expect(list.find((r) => r.label === row!.label)?.value).toBe("999 LABOTS");
  });
});

describe("CARFAX atskaites panelis - ķekši un labojumi", () => {
  function carfaxBlocks(): WorkspaceSourceBlocks {
    const b = createDefaultSourceBlocks();
    const report = {
      ...emptyCarfaxReport(),
      vin: "WDC00000000000002",
      quickChecks: [
        { title: "Accident", titleLv: "Negadījumi", textLv: "NAVNEGADIJUMUX", status: "ok" },
        { title: "Stolen", titleLv: "Zādzība", textLv: "NAVZAGTSX", status: "ok" },
      ],
      mileageCheck: { ...emptyCarfaxReport().mileageCheck, statusLv: "NOBRAUKUMSOKX", status: "ok" },
      vehicle: [{ label: "Dzinējs", value: "DZINEJSORIGX" }],
    } as unknown as NonNullable<WorkspaceSourceBlocks["carfax"]["report"]>;
    b.carfax = { ...b.carfax, report };
    return b;
  }
  function carfaxHtml(t: PdfFieldToggles, v: PdfFieldValues): string {
    const b = applyPdfFieldToggles(carfaxBlocks(), t, v);
    return doc(payloadFrom(b, { carfax: true }, { carfaxBlock: toPdfCarfaxBlock(b.carfax) }));
  }

  it("bez izmaiņām «Ātrā pārbaude» un tehniskie dati ir PDF", () => {
    const h = carfaxHtml({}, {});
    expect(h).toContain("NAVNEGADIJUMUX");
    expect(h).toContain("NAVZAGTSX");
    expect(h).toContain("NOBRAUKUMSOKX");
    expect(h).toContain("DZINEJSORIGX");
  });

  it("izslēgta ātrās pārbaudes rinda un nobraukuma pārbaude PDF nav; labota vērtība ir", () => {
    const h = carfaxHtml(
      {
        [pdfCarfaxKey("report", "quick", "Stolen")]: false,
        [pdfCarfaxKey("report", "quick", CARFAX_MILEAGE_CHECK_LABEL)]: false,
      },
      {
        [pdfCarfaxKey("report", "quick", "Accident")]: "LABOTANEGADIJUMI",
        [pdfCarfaxKey("report", "tech", "Dzinējs")]: "LABOTSDZINEJS",
      },
    );
    expect(h).not.toContain("NAVZAGTSX");
    expect(h).not.toContain("NOBRAUKUMSOKX");
    expect(h).not.toContain("NAVNEGADIJUMUX");
    expect(h).toContain("LABOTANEGADIJUMI");
    expect(h).not.toContain("DZINEJSORIGX");
    expect(h).toContain("LABOTSDZINEJS");
    // Oriģināls blokā nemainīts.
    expect(carfaxBlocks().carfax.report?.quickChecks[0]?.textLv).toBe("NAVNEGADIJUMUX");
  });
});

describe("sludinājuma cenu vēsture - labojumi", () => {
  const rows = [
    { date: "10.11.2026", price: 15000, mileage: 120000, year: 2018, delta: -1000 },
    { date: "01.10.2026", price: 16000, mileage: 119000, year: 2018, delta: 0 },
  ];

  it("labota cena pārrēķina starpību; oriģinālās rindas nemainās", () => {
    const out = applyPriceHistoryValues(rows, { [pdfPriceRowValueKey(rows[1]!, "price")]: "17 500" });
    expect(out[1]!.price).toBe(17500);
    expect(out[0]!.delta).toBe(15000 - 17500);
    expect(rows[1]!.price).toBe(16000);
    expect(applyPriceHistoryValues(rows, {})).toBe(rows);
  });

  it("labotā cena ir klienta PDF HTML, rindas ķeksis turpina strādāt", () => {
    const b = createDefaultSourceBlocks();
    b.tirgus = { ...b.tirgus, priceHistory: rows };
    const v = { [pdfPriceRowValueKey(rows[0]!, "price")]: "14321" };
    const applied = applyPdfFieldToggles(b, {}, v);
    expect(applied.tirgus.priceHistory[0]!.price).toBe(14321);
    const h = doc(payloadFrom(applied, { sludinajums: true }, { tirgusForm: applied.tirgus }));
    expect(h).toMatch(/14[\s  ]?321/);
    const off = applyPdfFieldToggles(b, { [pdfRowKey(PDF_FIELD_ROWS.tirgusPrice, rows[1])]: false }, v);
    expect(off.tirgus.priceHistory.map((r) => r.price)).toEqual([14321]);
  });
});

describe("papildu ķekši", () => {
  it("AutoDNA «Iepriekšējie meklējumi»: rinda un visa grupa", () => {
    const b = createDefaultSourceBlocks();
    const s1 = { dateTime: "20.01.2025 10:01:17", service: "Atskaite autoDNA", ip: "80.89.XXX.XXX", location: "Riga" };
    const s2 = { dateTime: "21.01.2025 11:00:00", service: "Atskaite autoDNA", ip: "80.89.XXX.XXX", location: "Tukums" };
    b.autodna = { ...b.autodna, previousSearches: [s1, s2] } as typeof b.autodna;
    const one = applyPdfFieldToggles(b, { [pdfRowKey(pdfRowsPrefix("autodna", "prevSearch"), s1)]: false });
    expect(one.autodna.previousSearches?.map((r) => r.location)).toEqual(["Tukums"]);
    const none = applyPdfFieldToggles(b, { "autodna:previousSearches": false });
    expect(none.autodna.previousSearches).toEqual([]);
  });

  it("CSDD tehniskās apskates vēstures atsevišķa rinda", () => {
    const b = createDefaultSourceBlocks();
    const ta1 = { date: "12.03.2024", inspectionType: "Kārtējā", ratingLabel: "0", defects: [] };
    const ta2 = { date: "10.03.2022", inspectionType: "Kārtējā", ratingLabel: "1", defects: [] };
    b.csdd = { ...emptyCsddFields(), technicalInspectionHistory: [ta1, ta2] } as unknown as typeof b.csdd;
    const out = applyPdfFieldToggles(b, { [pdfRowKey(PDF_FIELD_ROWS.csddTa, ta2)]: false });
    expect(out.csdd.technicalInspectionHistory.map((r) => r.date)).toEqual(["12.03.2024"]);
  });
});

describe("Citi avoti - ķekši piesaistīti stabilam id", () => {
  function citi(): WorkspaceSourceBlocks {
    const b = createDefaultSourceBlocks();
    const sec = (odo: string) => ({
      ...emptyCitiAvotiSection(),
      serviceHistory: [{ date: "01.01.2020", odometer: odo, country: "Latvija" }],
    });
    b.citi_avoti = { sections: [sec("11111"), sec("22222"), sec("33333")] };
    return b;
  }

  it("vecām sadaļām atslēga = numurs (saglabātie ķekši paliek spēkā)", () => {
    const b = citi();
    expect(citiSectionPdfBlock(b.citi_avoti.sections[2], 2)).toBe("citi_avoti.2");
  });

  it("dzēšot vidējo sadaļu, trešās sadaļas ķeksis paliek pie tās", () => {
    const b = citi();
    const t = { "citi_avoti.2:section": false };
    expect(applyPdfFieldToggles(b, t).citi_avoti.sections.map((s) => s.serviceHistory[0]!.odometer)).toEqual([
      "11111",
      "22222",
    ]);
    // UI dzēšana: vispirms iesaldē numurus kā id, tad izņem sadaļu.
    const after = freezeCitiSectionPdfIds(b.citi_avoti.sections).filter((_, i) => i !== 1);
    expect(after.map((s) => s.pdfId)).toEqual(["0", "2"]);
    const b2 = { ...b, citi_avoti: { sections: after } };
    expect(applyPdfFieldToggles(b2, t).citi_avoti.sections.map((s) => s.serviceHistory[0]!.odometer)).toEqual(["11111"]);
    // id pārdzīvo saglabāšanu.
    const saved = mergeSourceBlocksWithDefaults(JSON.parse(JSON.stringify(b2)));
    expect(saved.citi_avoti.sections.map((s) => s.pdfId)).toEqual(["0", "2"]);
  });

  it("rindas labošana citā sadaļā pēc dzēšanas pāro pēc id", () => {
    const b = citi();
    const sections = freezeCitiSectionPdfIds(b.citi_avoti.sections).filter((_, i) => i !== 1);
    const row = sections[1]!.serviceHistory[0]!;
    const key = pdfRowKey(pdfRowsPrefix("citi_avoti.2", "mileage"), row);
    const edited = {
      sections: [sections[0]!, { ...sections[1]!, serviceHistory: [{ ...row, odometer: "33334" }] }],
    };
    const next = migratePdfRowTogglesOnEdit({ [key]: false }, "citi_avoti", { sections }, edited);
    expect(next).not.toBeNull();
    expect(next![pdfRowKey(pdfRowsPrefix("citi_avoti.2", "mileage"), edited.sections[1]!.serviceHistory[0])]).toBe(false);
  });
});

describe("OneAuto PDF slēdzis ar ieslēgtu dīleri", () => {
  function dealer(): WorkspaceSourceBlocks {
    const b = createDefaultSourceBlocks();
    b.auto_records = {
      ...b.auto_records,
      serviceWorks: [
        { date: "05.05.2021", odometer: "77777", location: "Dealer GmbH", works: "ONEAUTODARBSX" },
        { date: "06.06.2022", odometer: "88888", location: "Serviss SIA", works: "MANUALDARBSX" },
      ],
      oneautoIngest: {
        ...emptyOneautoIngest(),
        lastFetchedVin: "WDC00000000000002",
        serviceTimelineOriginal: [{ date: "05.05.2021", odometer: "77777", place: "Dealer GmbH", works: "Oil service" }],
      },
    } as typeof b.auto_records;
    return b;
  }

  it("strip izņem tikai OneAuto rindas", () => {
    const out = stripOneautoFromAutoRecords(dealer().auto_records);
    expect(out.serviceWorks?.map((r) => r.works)).toEqual(["MANUALDARBSX"]);
    expect(out.oneautoIngest).toBeUndefined();
  });

  it("klienta PDF: oneauto=false - OneAuto rindas nav, citas dīlera rindas ir", () => {
    const b = dealer();
    const on = doc(payloadFrom(b, { auto_records: true, oneauto: true }));
    expect(on).toContain("ONEAUTODARBSX");
    expect(on).toContain("MANUALDARBSX");
    const off = doc(payloadFrom(b, { auto_records: true, oneauto: false }));
    expect(off).not.toContain("ONEAUTODARBSX");
    expect(off).toContain("MANUALDARBSX");
  });

  it("OneAuto dokumentā izslēgtā dīlera rinda un lauks netiek drukāti", () => {
    const b = dealer();
    const html = buildOemDealerDocumentHtml({
      vin: "WDC00000000000002",
      autoRecords: b.auto_records,
      pdfFields: { [pdfRowKey(PDF_FIELD_ROWS.arWorks, b.auto_records.serviceWorks![0])]: false },
    });
    expect(html).not.toMatch(/77[\s  ]?777/);
  });
});
