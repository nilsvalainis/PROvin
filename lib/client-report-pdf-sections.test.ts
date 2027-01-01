import { beforeEach, describe, expect, it } from "vitest";
import { setEcbDailyRatesForTests } from "@/lib/currency-eur-convert";
import {
  createDefaultSourceBlocks,
  emptyAutoRecordsBlock,
  emptyCsddFields,
  emptyCitiAvotiSection,
  emptyTirgusFields,
  SOURCE_BLOCK_LABELS,
  toPdfManualVendorBlocks,
} from "@/lib/admin-source-blocks";
import { KEY_READ_HISTORY_LABEL } from "@/lib/vendor-service-history";
import { LONG_TIMELINE_BODY_A, longTimelineEntriesVendorBlock } from "@/lib/timeline-long-entries.fixture";
import { emptyCcVinBlock } from "@/lib/cc-vin-report";
import {
  buildVehicleLifecycleEvents,
  lifecycleLocationIsCountryName,
  PDF_LIFECYCLE_TITLE,
} from "@/lib/vehicle-lifecycle-timeline";
import {
  buildUnifiedIncidentsTableHtml,
  buildUnifiedMileageTableHtml,
  buildClientReportDocumentHtml,
  type ClientReportPayload,
} from "@/lib/client-report-html";
import { buildOutvinDealerReportPdfInnerHtml } from "@/lib/outvin-dealer-pdf-html";
import { emptyOutvinDealerReport } from "@/lib/outvin-dealer-types";
import { PDF_HERO_BRAND_LOGO_DATA_URI } from "@/lib/pdf-hero-brand-logos";
import { PDF_DEALER_LOGO_DATA_URI, PDF_SOURCE_LOGO_DATA_URI } from "@/lib/pdf-source-brand-logos";
import { emptyLtabCertificate } from "@/lib/ltab-report-extract";
import { emptyOneautoIngest } from "@/lib/oneauto-to-auto-records";
import { mergePdfVisibility } from "@/lib/pdf-visibility";
import { applyCarfaxReportToBlock } from "@/lib/carfax-report";
import { CARFAX_FIXTURE_IT } from "@/lib/carfax-report-parse.fixtures";

beforeEach(() => {
  setEcbDailyRatesForTests({
    date: "2026-10-15",
    rates: { USD: 1.09, GBP: 0.85, PLN: 4.3, SEK: 11.3, CZK: 25 },
  });
});

function minimalPayload(overrides: Partial<ClientReportPayload> = {}): ClientReportPayload {
  return {
    sessionId: "cs_test",
    vin: "WVWZZZ1JZXW000001",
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
    ...overrides,
  } as ClientReportPayload;
}

describe("PDF design system", () => {
  function doc(): string {
    return buildClientReportDocumentHtml({
      payload: minimalPayload({ notes: "Klienta piezīme" }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
  }

  it("declares one set of layout tokens", () => {
    const html = doc();
    expect(html).toContain("--pdf-radius-outer:12px");
    expect(html).toContain("--pdf-radius-inner:8px");
    expect(html).toContain("--pdf-gap-section:1em");
    expect(html).toContain("--pdf-gap-block:1em");
    expect(html).toContain("--pdf-gap-heading:1em");
    expect(html).toContain("--pdf-fs-sec:13px");
    expect(html).toContain("--pdf-comment-bg:#f9f9f9");
    expect(html).not.toContain("background:#F3F8FF");
    expect(html).toContain(".pdf-summary-tile--alert{background:#fff;}");
    expect(html).toContain(".pdf-ltab-loss-history{border-color:var(--pdf-line);background:#fff;");
  });

  it("keeps breathing room before the next heading and between cards", () => {
    const html = doc();
    expect(html).toMatch(
      /\.pdf-source-section-body > \* \+ \*\{[\s\S]*margin-top:var\(--pdf-gap-block\)/,
    );
    expect(html).toMatch(
      /\.pdf-source-section-body > \* \+ \.pdf-subhead[\s\S]*margin-top:var\(--pdf-gap-heading\)/,
    );
    expect(html).toContain(".pdf-report-comment-note-body br + strong");
    expect(html).toMatch(
      /\.pdf-report-comment-note-body br \+ strong[\s\S]*margin-top:var\(--pdf-gap-block\)/,
    );
  });

  it("keeps the digital PDF palette unless print-ink is requested", () => {
    const html = doc();
    expect(html).toContain("--pdf-line:#ededed");
    expect(html).not.toContain('class="provin-report-print-ink"');
    expect(html).not.toContain("--pdf-line:#cccccc");
    expect(html).toContain("Drukāt / PDF");
    expect(html).not.toContain('document.body.innerHTML=""');
    expect(html).toContain("document.fonts.load");
  });

  it("adds a high-contrast print-ink overlay without replacing digital tokens", () => {
    const html = buildClientReportDocumentHtml({
      payload: minimalPayload({ notes: "Klienta piezīme" }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
      printInk: true,
    });
    expect(html).toContain('class="provin-report-print-ink"');
    expect(html).toContain("--pdf-line:#ededed");
    expect(html).toContain("--pdf-line:#cccccc");
    expect(html).not.toContain("--pdf-line:#111827");
    expect(html).toContain("Drukājamā versija");
    expect(html).toContain("Drukāt (augsts kontrasts)");
    expect(html).toContain('class="no-print pdf-print-chrome"');
    expect(html).toContain(".no-print,.pdf-print-chrome,.pdf-print-ink-banner{display:none!important");
    const body = html.slice(html.indexOf("<body"));
    expect(body.indexOf("pdf-print-chrome")).toBeLessThan(body.indexOf('class="sheet"'));
  });

  it("uses tokens instead of per-section radii and paddings", () => {
    const html = doc();
    const zoneCss = html.slice(html.indexOf(".pdf-unified-mileage-zone{"));
    expect(zoneCss.slice(0, 260)).toContain("border-radius:var(--pdf-radius-outer)");
    expect(html).not.toContain("border-radius:10px;box-shadow");
    expect(html).not.toContain("font-size:8pt");
  });

  it("opens with summary tiles above the source list and the about block", () => {
    const csdd = emptyCsddFields();
    csdd.registrationStatus = "Reģistrēts";
    csdd.ownerCountLatvia = "2";
    const html = buildClientReportDocumentHtml({
      payload: minimalPayload({
        csddForm: csdd,
        notes: "Klienta piezīme",
        manualVendorBlocks: [
          {
            title: "AutoDNA",
            mileageRows: [{ date: "2020-07-01", odometer: "120000", country: "DE" }],
            incidentRows: [{ csngDate: "01.06.2021", lossAmount: "3500", incidentNo: "Latvija" }],
            comments: "AutoDNA komentārs",
          },
        ],
      } as Partial<ClientReportPayload>),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
    // 24.11 makets 6a: 1. lapas augšdaļa aizstāj «ATSKAITES KOPSAVILKUMS» un «Kas tika pārbaudīts».
    expect(html).toContain('class="pdf-top6"');
    expect(html).not.toContain("ATSKAITES KOPSAVILKUMS");
    expect(html).toContain("pdf-top6-card__v s-alert");
    expect(html).toContain("1 bojājumu ieraksts");
    expect(html).toContain("120 000");
    expect(html).toContain(">Īpašnieki<");
    expect(html).toContain("Latvijā 2");
    expect(html).not.toContain("Latvijā: 2");
    expect(html).not.toContain("2 īpašnieki");
    expect(html).toContain("atskaites ģenerēšanā izmantotie avoti");
    expect(html).toContain('alt="autoDNA"');
    expect(html).toContain("PASŪTĪJUMA DATI");
    expect(html.indexOf('class="pdf-top6"')).toBeLessThan(html.indexOf("NOBRAUKUMA VĒSTURE"));
    expect(html.indexOf("NOBRAUKUMA VĒSTURE")).toBeLessThan(html.indexOf("PASŪTĪJUMA DATI"));
  });

  it("keeps history hub sections when CSDD-step unified flags were saved off", () => {
    const autoRecords = {
      ...createDefaultSourceBlocks().auto_records,
      serviceHistory: [{ date: "24.07.2024", odometer: "262546", country: "Vācija" }],
    };
    const html = buildClientReportDocumentHtml({
      payload: minimalPayload({
        autoRecordsBlock: autoRecords,
        manualVendorBlocks: [
          {
            title: "AutoDNA",
            mileageRows: [{ date: "13.08.2019", odometer: "189858", country: "Vācija" }],
            incidentRows: [{ csngDate: "01.05.2023", lossAmount: "5500-6000", incidentNo: "Vācija" }],
            comments: "Bojājumu zonas",
          },
        ],
        pdfVisibility: mergePdfVisibility({ unifiedMileage: false, unifiedIncidents: false, csdd: false }),
      } as Partial<ClientReportPayload>),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
    expect(html).toContain(PDF_LIFECYCLE_TITLE);
    expect(html).toContain("NOBRAUKUMA VĒSTURE");
    expect(html).toContain("BOJĀJUMU VĒSTURE");
    expect(html).toContain("189 858");
    expect(html).toContain("01.05.2023");
  });

  it("puts reconciled Latvia + Sweden owner counts on the owner-count tile", () => {
    const csdd = emptyCsddFields();
    csdd.registrationStatus = "Uzskaitē";
    csdd.ownerCountLatvia = "2";
    const html = buildClientReportDocumentHtml({
      payload: minimalPayload({
        csddForm: csdd,
        manualVendorBlocks: [
          {
            title: SOURCE_BLOCK_LABELS.carinfo,
            mileageRows: [],
            incidentRows: [],
            comments: "",
            ownersSummary: "6 īpašnieki",
          },
          {
            title: SOURCE_BLOCK_LABELS.carvertical,
            mileageRows: [],
            incidentRows: [],
            comments: "3 īpašnieki",
          },
        ],
      } as Partial<ClientReportPayload>),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
    expect(html).toContain(">Īpašnieki<");
    expect(html).toContain("Latvijā 2");
    expect(html).toContain("Zviedrijā 6");
    expect(html).not.toContain("8 īpašnieki");
    expect(html).not.toContain("kopā 8");
    expect(html).not.toContain("pdf-summary-owner-chip");
    expect(html).not.toContain("Latvijā: 2");
    expect(html).not.toContain("Īpašnieki Latvijā: 2 + Īpašnieki Zviedrijā: 6");
    expect(html).toContain(SOURCE_BLOCK_LABELS.carinfo);
  });

  it("does not show Latvian owner count when CSDD has no Latvian registration", () => {
    const csdd = emptyCsddFields();
    csdd.comments = "Dati nav pieejami.";
    csdd.ownerCountLatvia = "2";
    const html = buildClientReportDocumentHtml({
      payload: minimalPayload({
        csddForm: csdd,
        manualVendorBlocks: [
          {
            title: SOURCE_BLOCK_LABELS.autodna,
            mileageRows: [],
            incidentRows: [],
            comments: "Pirms importa Latvijā. 2 īpašnieki",
          },
        ],
      } as Partial<ClientReportPayload>),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
    expect(html).toContain(">Īpašnieki<");
    expect(html).not.toContain("Latvijā 2");
    expect(html).not.toContain("Latvijā: 2");
  });

  it("keeps payment, client and notes in one about block at the end", () => {
    const html = buildClientReportDocumentHtml({
      payload: minimalPayload({
        listingUrl: "https://www.ss.lv/msg/lv/transport/cars/audi/a6/abcd.html",
        customerName: "Jānis Bērziņš",
        notes: "Interesē tikai bojājumi",
      }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
    const aboutCount = (html.match(/pdf-about-report/g) ?? []).length;
    expect(aboutCount).toBe(1);
    expect(html).toContain("Maksājums");
    expect(html).toContain("Klients");
    expect(html).toContain("Jānis Bērziņš");
    expect(html).toContain("Interesē tikai bojājumi");
    // Auto identitāte ir 1. lapas augšdaļā, ne «Pasūtījuma dati» blokā.
    expect(html.slice(html.indexOf("PASŪTĪJUMA DATI"))).not.toContain("Transportlīdzeklis");
    expect(html.indexOf('class="pdf-top6"')).toBeLessThan(html.indexOf("PASŪTĪJUMA DATI"));
  });

  it("marks each source zone with its own accent and record count", () => {
    const html = buildClientReportDocumentHtml({
      payload: minimalPayload({
        manualVendorBlocks: [
          {
            title: "AutoDNA",
            mileageRows: [{ date: "2020-07-01", odometer: "120000", country: "DE" }],
            incidentRows: [{ csngDate: "01.06.2021", lossAmount: "3500", incidentNo: "Latvija" }],
            comments: "AutoDNA komentārs",
          },
        ],
      } as Partial<ClientReportPayload>),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
    expect(html).toContain("pdf-src-zone pdf-src-zone--autodna");
    expect(html).toContain("pdf-src-count-badge pdf-src-count-badge--ok");
    expect(html).toContain("2 ieraksti");
    // 03.12 (Nils): ierakstu skaits pelēks, bez krāsaina teksta.
    expect(html).toContain(".pdf-src-count-badge--ok{background:#f4f4f4;color:#000000;}");
    expect(html).toContain(".pdf-src-zone--autodna{border-top-color:#1E3A8A;");
    expect(html).toContain("background:linear-gradient(180deg,#FFF1E8 0%,#fff 42%)");
    expect(html).toContain('class="pdf-ico pdf-ico--brand-logo"');
    expect(html).toContain("pdf-sec-brand-mark");
    expect(html).toContain(PDF_HERO_BRAND_LOGO_DATA_URI.autodna);
  });

  it("embeds a shared-scale mileage spark in the AutoDNA source zone", () => {
    const csdd = emptyCsddFields();
    csdd.mileageHistory.push({ date: "01.06.2020", odometer: "120000", country: "LV" });
    csdd.mileageHistory.push({ date: "01.06.2021", odometer: "130000", country: "LV" });
    csdd.mileageHistory.push({ date: "01.06.2022", odometer: "140000", country: "LV" });
    const html = buildClientReportDocumentHtml({
      payload: minimalPayload({
        csddForm: csdd,
        manualVendorBlocks: [
          {
            title: "AutoDNA",
            mileageRows: [
              { date: "01.03.2016", odometer: "80000", country: "DE" },
              { date: "01.06.2017", odometer: "88000", country: "DE" },
              { date: "01.06.2018", odometer: "95000", country: "DE" },
            ],
            incidentRows: [],
            comments: "AutoDNA komentārs",
          },
        ],
      } as Partial<ClientReportPayload>),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
    expect(html).toContain("pdf-src-mileage-spark");
    expect(html).toContain('data-src-spark="autodna"');
    expect(html).toContain('data-src-spark="csdd"');
    const zoneAt = html.indexOf("pdf-src-zone pdf-src-zone--autodna");
    const nextZone = html.indexOf("pdf-src-zone pdf-src-zone--", zoneAt + 10);
    const autodnaZone = html.slice(zoneAt, nextZone > 0 ? nextZone : undefined);
    expect(autodnaZone).toContain('data-src-spark="autodna"');
    expect(autodnaZone).toContain("01.03.2016");
    expect(autodnaZone).toContain("pdf-svc-span");
    expect(autodnaZone).toContain("80 000 km");
    expect(autodnaZone).toContain("95 000 km");
    expect(autodnaZone).toContain("3 rādījumi");
    expect(html).toContain(".pdf-src-mileage-spark-nodata");
    expect(html).toContain(".pdf-src-mileage-spark .pdf-svc-span");
  });

  it("uses the homepage hero CarVertical logo and greens the record count when there is at least one row", () => {
    const html = buildClientReportDocumentHtml({
      payload: minimalPayload({
        manualVendorBlocks: [
          {
            title: SOURCE_BLOCK_LABELS.carvertical,
            mileageRows: [{ date: "2021-03-01", odometer: "90000", country: "LT" }],
            incidentRows: [],
            comments: "CarVertical komentārs",
          },
        ],
      } as Partial<ClientReportPayload>),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
    expect(html).toContain("pdf-src-zone pdf-src-zone--carvertical");
    expect(html).toContain("1 ieraksts");
    expect(html).toContain("pdf-src-count-badge--ok");
    expect(html).toContain(PDF_HERO_BRAND_LOGO_DATA_URI.carvertical);
  });

  it("CARFAX: avota zona ar ikonu, faktu karti, 1. lapas logo un nobraukumu vienotajā vēsturē", () => {
    const blocks = createDefaultSourceBlocks();
    const applied = applyCarfaxReportToBlock(blocks.carfax, CARFAX_FIXTURE_IT)!;
    const html = buildClientReportDocumentHtml({
      payload: minimalPayload({
        manualVendorBlocks: toPdfManualVendorBlocks({ ...blocks, carfax: applied.block }),
      } as Partial<ClientReportPayload>),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
    expect(html).toContain("pdf-src-zone pdf-src-zone--carfax");
    expect(html).toContain(".pdf-src-dot--carfax{background:#000000;}");
    expect(html).toContain("Īpašnieku skaits");
    expect(html).toContain("194 280");
    expect(html).toContain('alt="CARFAX"');
    const hidden = buildClientReportDocumentHtml({
      payload: minimalPayload({
        manualVendorBlocks: toPdfManualVendorBlocks({ ...blocks, carfax: applied.block }),
        pdfVisibility: mergePdfVisibility({ carfax: false }),
      } as Partial<ClientReportPayload>),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
    expect(hidden).not.toContain("pdf-src-zone pdf-src-zone--carfax");
  });

  it("CARFAX negadījums renderējas ar tām pašām klasēm / siluetu / summu kā CarVertical", () => {
    const incidentZone = (title: string) => {
      const html = buildClientReportDocumentHtml({
        payload: minimalPayload({
          manualVendorBlocks: [
            {
              title,
              mileageRows: [],
              incidentRows: [{ csngDate: "05.2024", lossAmount: "250 - 500 €", incidentNo: "Itālija" }],
              comments: "",
              damageDetails: [
                {
                  date: "05.2024",
                  country: "Itālija",
                  lossAmount: "250 - 500 €",
                  damagedSides: "Kreisā sāna priekšpuse",
                  damageGroups: "Ārējais apgaismojums",
                },
              ],
            },
          ],
        } as Partial<ClientReportPayload>),
        portfolio: [],
        pdfInsights: [],
        dateFmt: new Intl.DateTimeFormat("lv-LV"),
        formatBytes: () => "0 B",
      });
      const at = html.indexOf('<div class="pdf-page-flow-chunk pdf-unified-incidents-zone');
      const end = html.indexOf("</article>", at);
      expect(at).toBeGreaterThan(0);
      return html
        .slice(at, end)
        .replace(new RegExp(title, "gi"), "AVOTS");
    };
    const cv = incidentZone(SOURCE_BLOCK_LABELS.carvertical);
    const cf = incidentZone(SOURCE_BLOCK_LABELS.carfax);
    expect(cv).toContain("pdf-incident-card--with-dmg");
    expect(cv).toContain("250 - 500 €");
    expect(cf).toBe(cv);
  });

  it("renders every section head with the same icon bubble and title style", () => {
    const html = doc();
    expect(html).toContain("font-size:var(--pdf-fs-sec);font-weight:700");
    // Paneļu galvai vairs nav atsevišķas zilās strīpas
    const panelHead = html.slice(html.indexOf(".pdf-v1-panel-head{"));
    expect(panelHead.slice(0, 160)).not.toContain("border-left");
  });
});

describe("PDF source-section brand logos", () => {
  it("uses the CSDD, CAR INFO, and LTAB marks on those source heads", () => {
    const csdd = emptyCsddFields();
    csdd.registrationStatus = "Reģistrēts";
    const html = buildClientReportDocumentHtml({
      payload: minimalPayload({
        csddForm: csdd,
        manualVendorBlocks: [
          {
            title: SOURCE_BLOCK_LABELS.carinfo,
            mileageRows: [],
            incidentRows: [],
            comments: "Zviedrijas reģistrs",
          },
        ],
        manualLtabBlock: {
          rows: [],
          comments: "LTAB komentārs",
          certificate: { ...emptyLtabCertificate(), accidentCount: "0" },
        },
      } as Partial<ClientReportPayload>),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
    expect(html).toContain(PDF_SOURCE_LOGO_DATA_URI.csdd);
    expect(html).toContain(PDF_SOURCE_LOGO_DATA_URI.carinfo);
    expect(html).toContain(PDF_SOURCE_LOGO_DATA_URI.ltab);
  });

  it("puts the hero dealer manufacturer logo on OFICIĀLĀ DĪLERA DATI when make is known", () => {
    const csdd = emptyCsddFields();
    csdd.makeModel = "AUDI A6";
    const html = buildClientReportDocumentHtml({
      payload: minimalPayload({
        csddForm: csdd,
        autoRecordsBlock: {
          ...emptyAutoRecordsBlock(),
          comments: "Dīlera servisa vēsture",
        },
      }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
    expect(html).toContain("OFICIĀLĀ DĪLERA DATI");
    expect(html).toContain(PDF_DEALER_LOGO_DATA_URI.audi);
  });

  it("prints OneAuto OEM tables under OFICIĀLĀ DĪLERA DATI", () => {
    const html = buildClientReportDocumentHtml({
      payload: minimalPayload({
        oneautoBlock: {
          ...createDefaultSourceBlocks().oneauto,
          display: {
            powertrain: [{ label: "Dzinējs", value: "D4204T14" }],
            equipment: [{ label: "Panorāmas jumts", value: "Jā" }],
            serviceTimeline: [
              {
                date: "23.12.2020",
                odometer: "142220",
                place: "Volvo",
                works: "Eļļas maiņa",
              },
            ],
          },
        },
        pdfVisibility: mergePdfVisibility({ auto_records: true }),
      }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
    expect(html).toContain("OFICIĀLĀ DĪLERA DATI");
    expect(html).toContain("23.12.2020");
    expect(html).toContain("142 220 km");
    expect(html).toContain("Eļļas maiņa");
    expect(html).toContain("D4204T14");
    expect(html).toContain("Panorāmas jumts");
  });

  it("uses ss.lv / auto24.ee / mobile.de logos from the listing URL, otherwise the search icon", () => {
    const listing = {
      ...createDefaultSourceBlocks().listing_analysis,
      sellerPortrait: "Privāts pārdevējs.",
    };
    const sslv = buildClientReportDocumentHtml({
      payload: minimalPayload({
        listingUrl: "https://www.ss.lv/msg/lv/transport/cars/audi/a6/abcd.html",
        listingAnalysis: listing,
      }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
    expect(sslv).toContain(PDF_SOURCE_LOGO_DATA_URI.sslv);

    const auto24 = buildClientReportDocumentHtml({
      payload: minimalPayload({
        listingUrl: "https://www.auto24.ee/used/12345",
        listingAnalysis: listing,
      }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
    expect(auto24).toContain(PDF_SOURCE_LOGO_DATA_URI.auto24);

    const mobile = buildClientReportDocumentHtml({
      payload: minimalPayload({
        listingUrl: "https://suchen.mobile.de/fahrzeuge/details.html?id=1",
        listingAnalysis: listing,
      }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
    expect(mobile).toContain(PDF_SOURCE_LOGO_DATA_URI.mobilede);

    const other = buildClientReportDocumentHtml({
      payload: minimalPayload({
        listingUrl: "https://www.andelemandele.lv/item/1",
        listingAnalysis: listing,
      }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
    expect(other).not.toContain(PDF_SOURCE_LOGO_DATA_URI.sslv);
    expect(other).not.toContain(PDF_SOURCE_LOGO_DATA_URI.auto24);
    expect(other).not.toContain(PDF_SOURCE_LOGO_DATA_URI.mobilede);
    expect(other).toContain("SLUDINĀJUMA ANALĪZE");
  });
});

describe("Pasūtījuma dati", () => {
  it("returns CSDD vehicle spec to the CSDD zone and puts identity on the summary", () => {
    const csdd = emptyCsddFields();
    csdd.makeModel = "BMW 520d";
    csdd.fuelType = "Dīzelis";
    csdd.enginePowerKw = "140";
    csdd.engineDisplacementCm3 = "1995";
    csdd.registrationNumber = "AB1234";
    csdd.registrationStatus = "Reģistrēts";
    csdd.ownerCountLatvia = "3";
    const html = buildClientReportDocumentHtml({
      payload: minimalPayload({ vin: "SADCA2BK5HA090003", csddForm: csdd }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
    expect(html).toContain("PASŪTĪJUMA DATI");
    expect(html).not.toContain("TRANSPORTLĪDZEKĻA DATI");
    expect(html).toMatch(/class="pdf-top6__model"[^>]*>BMW 520D<\/h1>/);
    expect(html).toContain("<b>VIN</b>SADCA2BK5HA090003");
    // Dzinējs / degviela no CSDD 1. lapas augšdaļā.
    expect(html).toMatch(/class="pdf-top6__spec"[^>]*>Dīzelis · 2,0 l · 140 kW</);
    expect(html).not.toContain("Marka / modelis");
    expect(html.indexOf('class="pdf-top6__model"')).toBeLessThan(html.indexOf('class="pdf-top6__grid"'));
    expect(html.indexOf('class="pdf-top6"')).toBeLessThan(html.indexOf("PASŪTĪJUMA DATI"));
    const csddZone = html.slice(html.indexOf("pdf-src-zone pdf-src-zone--csdd"));
    expect(csddZone).toContain("AB1234");
    expect(csddZone).toContain("Degvielas veids:");
    expect(csddZone).toContain("Dīzelis");
    expect(csddZone).toContain("Marka, modelis:");
    expect((html.match(/Īpašnieku skaits Latvijā:/g) ?? []).length).toBeLessThanOrEqual(1);
  });
});

describe("Vēstures kopsavilkums", () => {
  it("adds listing first price and later price-change points", () => {
    const events = buildVehicleLifecycleEvents({
      tirgusForm: {
        ...emptyTirgusFields(),
        listingCreated: "01.12.2025",
        priceHistory: [
          { date: "10.03.2026", price: 9500, mileage: 190000, year: 2012, delta: 0 },
          { date: "15.01.2026", price: 10000, mileage: 180000, year: 2012, delta: 500 },
        ],
      },
    });
    const listed = events.filter((e) => e.kind === "listed");
    expect(listed).toHaveLength(2);
    expect(listed[0]?.date).toBe("01.12.2025");
    expect(listed[0]?.detail).toBe("10 000 €");
    expect(listed[0]?.priceDelta).toBe(0);
    expect(listed[1]?.detail).toBe("9 500 €");
    expect(listed[1]?.priceDelta).toBe(-500);
  });

  it("rāda Izsoļu portālu arhīva pārdošanas summu kopsavilkuma joslā", () => {
    const ccVin = emptyCcVinBlock();
    ccVin.sales = [
      {
        date: "20.11.2019",
        venue: "Bmw Of Murrieta (Murrieta, CA)",
        odometer: "5 660",
        price: "38 745 USD",
        status: "Pārdots",
      },
    ];
    const events = buildVehicleLifecycleEvents({ ccVinBlock: ccVin });
    const sale = events.find((e) => e.kind === "sale");
    expect(sale).toBeTruthy();
    expect(sale!.date).toBe("20.11.2019");
    expect(sale!.detail).toBe("35 650 €");
    expect(sale!.title).toContain("Bmw Of Murrieta");
  });


  it("keeps a month-only clustered incident in the timeline (CarVertical 01.MM + LTAB day)", () => {
    const events = buildVehicleLifecycleEvents({
      manualVendorBlocks: [
        {
          title: "carVertical",
          mileageRows: [],
          incidentRows: [{ csngDate: "01.05.2016", lossAmount: "1 501 - 2 000 €", incidentNo: "Latvija" }],
          comments: "",
        },
      ],
      manualLtabBlock: {
        rows: [{ csngDate: "16.05.2016", lossAmount: "1 521,14 €", incidentNo: "Latvija" }],
        comments: "",
      },
    });
    const incident = events.find((e) => e.kind === "incident");
    expect(incident).toBeTruthy();
    expect(incident!.title).toBe("Negadījums");
    expect(incident!.date).toBe("05.2016");
    expect(incident!.time).toBe(Date.UTC(2016, 4, 16));
    expect(incident!.year).toBe("2016");
  });

  it("keeps a CarVertical MM.YYYY-only incident in the timeline", () => {
    const events = buildVehicleLifecycleEvents({
      manualVendorBlocks: [
        {
          title: "carVertical",
          mileageRows: [],
          incidentRows: [{ csngDate: "05.2016", lossAmount: "1 636 €", incidentNo: "Latvija" }],
          comments: "",
        },
      ],
    });
    const incident = events.find((e) => e.kind === "incident");
    expect(incident).toBeTruthy();
    expect(incident!.date).toBe("05.2016");
    expect(incident!.time).toBeGreaterThan(0);
    expect(incident!.year).toBe("2016");
  });

  it("builds one chronological lifecycle from all sources", () => {
    const csdd = emptyCsddFields();
    csdd.firstRegistration = "12.05.2016";
    csdd.previousRegistrationCountry = "Vācija";
    csdd.ownerRegistrationEvents = [{ date: "03.02.2021", label: "Reģistrēts uz jaunu īpašnieku" }];
    csdd.technicalInspectionHistory = [
      {
        date: "10.03.2022",
        inspectionType: "Kārtējā",
        ratingLabel: "Bez trūkumiem",
        ratingLevel: 1,
        maxDefectLevel: null,
        smokeCoefficient: "",
        notes: "",
        defects: [],
      },
    ];
    const events = buildVehicleLifecycleEvents({
      csddForm: csdd,
      manualVendorBlocks: [
        {
          title: "AutoDNA",
          mileageRows: [{ date: "01.07.2019", odometer: "90000", country: "Vācija" }],
          incidentRows: [{ csngDate: "01.06.2021", lossAmount: "3500", incidentNo: "Latvija" }],
          comments: "",
        },
      ],
    });
    const kinds = events.map((e) => e.kind);
    expect(kinds).toContain("first_registration");
    expect(kinds).toContain("registration");
    expect(kinds).toContain("inspection");
    expect(kinds).toContain("incident");
    expect(kinds).toContain("import");
    const times = events.map((e) => e.time);
    expect([...times].sort((a, b) => a - b)).toEqual(times);
  });

  it("attaches same-month odometer readings to the fact instead of a separate row", () => {
    const events = buildVehicleLifecycleEvents({
      autoRecordsBlock: {
        ...emptyAutoRecordsBlock(),
        serviceWorks: [
          { date: "05.09.2022", odometer: "120000", location: "BMW Bonn", works: "Eļļas maiņa" },
        ],
      },
      manualVendorBlocks: [
        {
          title: "AutoDNA",
          mileageRows: [{ date: "07.09.2022", odometer: "120000", country: "Vācija" }],
          incidentRows: [],
          comments: "",
        },
      ],
    });
    const service = events.filter((e) => e.kind === "service");
    expect(service).toHaveLength(1);
    expect(service[0]!.odometer).toBe("120000");
    expect(events.filter((e) => e.kind === "odometer")).toHaveLength(0);
  });

  it("marks long silences between records", () => {
    const events = buildVehicleLifecycleEvents({
      manualVendorBlocks: [
        {
          title: "AutoDNA",
          mileageRows: [
            { date: "01.01.2016", odometer: "10000", country: "Vācija" },
            { date: "01.01.2021", odometer: "80000", country: "Vācija" },
          ],
          incidentRows: [],
          comments: "",
        },
      ],
    });
    const gap = events.find((e) => e.kind === "gap");
    expect(gap).toBeTruthy();
    expect(gap!.title).toMatch(/^Aptuveni \d+ mēneši bez ierakstiem$/);
    expect(gap!.detail).toBe("");
    expect(gap!.tone).toBe("info");
  });

  it("skips AutoDNA/CarVertical laikposma rindas, kam operators nav ieslēdzis PDF", () => {
    const events = buildVehicleLifecycleEvents({
      manualVendorBlocks: [
        {
          title: SOURCE_BLOCK_LABELS.autodna,
          mileageRows: [],
          incidentRows: [],
          comments: "",
          vehicleHistoryTimeline: [
            {
              date: "13.10.2025",
              country: "Latvija",
              description: "Veikta tehniskā apskate",
              odometer: "254941",
              includeInPdf: false,
            },
            {
              date: "24.10.2019",
              country: "Čehija",
              description: "Pārdošanai piedāvātas automašīnas",
              includeInPdf: true,
            },
          ],
        },
      ],
    });
    expect(events.some((e) => /tehnisk/i.test(e.title) && e.date.includes("2025"))).toBe(false);
    const listed = events.find((e) => e.kind === "listed");
    expect(listed).toBeTruthy();
    expect(listed!.title).toBe("Sludinājums");
    expect(listed!.detail).toMatch(/Pārdošanai/);
    expect(listed!.timelineInformational).toBe(true);
    expect(listed!.countryUnverified).toBeFalsy();
  });

  it("renders laikposma rows in listing style without the unconfirmed note and without country-change cards", () => {
    const html = buildClientReportDocumentHtml({
      payload: minimalPayload({
        manualVendorBlocks: [
          {
            // Neoficiāla «Citi avoti» sadaļa (Histovec kopš 19.12 ir oficiāls reģistrs - sk. lifecycle testus).
            title: "CITI AVOTI - Avots 1",
            mileageRows: [
              { date: "10.01.2020", odometer: "12000", country: "Vācija" },
              { date: "01.08.2022", odometer: "48000", country: "Vācija" },
            ],
            incidentRows: [],
            comments: "",
            vehicleHistoryTimeline: [
              { date: "23.06.2021", country: "Francija", description: "Cesija", includeInPdf: true },
            ],
          },
        ],
      }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
    expect(html).toContain("Cesija");
    expect(html).toContain("pdf-life-country--unverified");
    expect(html).toContain("pdf-life-item--info");
    expect(html).not.toContain("(pēc sludinājuma, nav apstiprināts)");
    expect(html).not.toContain("pdf-life-item--import");
    expect(html).not.toMatch(/Francija → Vācija|Vācija → Francija/);
  });

  it("keeps the unconfirmed note on the actual sales listing, not on laikposma rows", () => {
    const html = buildClientReportDocumentHtml({
      payload: minimalPayload({
        tirgusForm: {
          ...emptyTirgusFields(),
          listingCreated: "02.09.2026",
          listingMileageOdometer: "243000",
        },
        listingUrl: "https://www.ss.lv/lv/transport/cars/bmw/x5/some-listing.html",
        manualVendorBlocks: [
          {
            title: SOURCE_BLOCK_LABELS.autodna,
            mileageRows: [{ date: "08.01.2026", odometer: "236920", country: "Vācija" }],
            incidentRows: [],
            comments: "",
            vehicleHistoryTimeline: [
              { date: "23.06.2021", country: "Francija", description: "Cesija", includeInPdf: true },
            ],
          },
        ],
      }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
    expect(html).toContain("(pēc sludinājuma, nav apstiprināts)");
    const cesijaLi = html.match(/Cesija[\s\S]*?<\/li>/)?.[0] ?? "";
    expect(cesijaLi).not.toContain("(pēc sludinājuma, nav apstiprināts)");
    expect(html).toContain("Cesija");
  });

  it("puts tjekbil registry timeline events into the history summary with km", () => {
    const events = buildVehicleLifecycleEvents({
      manualVendorBlocks: [
        {
          title: SOURCE_BLOCK_LABELS.tjekbil,
          mileageRows: [{ date: "18.12.2017", odometer: "29000", country: "Dānija" }],
          incidentRows: [],
          comments: "",
          vehicleHistoryTimeline: [
            { date: "18.12.2013", country: "Vācija", description: "Pirmā reģistrācija", odometer: "17" },
            {
              date: "18.12.2017",
              country: "Dānija",
              description: "Tehniskā apskate: izieta ar pirmo reizi",
              odometer: "29000",
            },
            { date: "12.08.2026", country: "Dānija", description: "Noņemts no uzskaites" },
          ],
        },
      ],
    });
    const first = events.find((e) => e.kind === "first_registration");
    expect(first?.title).toBe("Pirmā reģistrācija");
    expect(first?.odometer).toBe("17");
    expect(first?.country).toBe("Vācija");
    const inspection = events.find((e) => e.kind === "inspection");
    expect(inspection?.title).toBe("Tehniskā apskate");
    expect(inspection?.detail).toMatch(/izieta ar pirmo reizi/);
    expect(inspection?.odometer).toBe("29000");
    expect(events.some((e) => /Noņemts no uzskaites/.test(e.title))).toBe(true);
  });

  it("puts Somijas reģistra bojājuma noņemšanu PDF hronoloģijā kā incidentu", () => {
    const events = buildVehicleLifecycleEvents({
      manualVendorBlocks: [
        {
          title: SOURCE_BLOCK_LABELS.traficom_fi,
          mileageRows: [],
          incidentRows: [],
          comments: "",
          vehicleHistoryTimeline: [
            { date: "08.11.2021", country: "Somija", description: "Pirmā reģistrācija Somijā" },
            { date: "12.12.2024", country: "Somija", description: "Noņemts no reģistra bojājuma dēļ" },
          ],
        },
      ],
    });
    const first = events.find((e) => e.kind === "first_registration");
    expect(first?.country).toBe("Somija");
    const damage = events.find((e) => e.kind === "incident");
    expect(damage?.title).toMatch(/bojājuma dēļ/);
    expect(damage?.country).toBe("Somija");
    expect(damage?.sources).toContain(SOURCE_BLOCK_LABELS.traficom_fi);
  });

  it("prints the timeline before the mileage section", () => {
    const csdd = emptyCsddFields();
    csdd.firstRegistration = "12.05.2016";
    csdd.mileageHistory = [{ date: "01.06.2020", odometer: "120000", country: "LV" }];
    const html = buildClientReportDocumentHtml({
      payload: minimalPayload({ csddForm: csdd }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
    expect(html).toContain(PDF_LIFECYCLE_TITLE);
    expect(html).toContain("pdf-life-year__num");
    expect(html).toContain("pdf-life-card");
    expect(html).toContain("Pirmā reģistrācija");
    expect(html).toContain('<span class="pdf-life-srcs">');
    expect(html).toContain("pdf-life-rail");
    expect(html).not.toContain("pdf-life-tags");
    // 18.12 (Nils): gada josla - maigs neitrāls gradients.
    expect(html).toMatch(/\.pdf-life-year\{[^}]*background:linear-gradient\(180deg,#f1f1f1/);
    expect(html.indexOf(PDF_LIFECYCLE_TITLE)).toBeLessThan(html.indexOf("NOBRAUKUMA VĒSTURE"));
  });

  it("highlights an odometer contradiction as a red alert in the timeline and mileage table", () => {
    const html = buildClientReportDocumentHtml({
      payload: minimalPayload({
        manualVendorBlocks: [
          {
            title: SOURCE_BLOCK_LABELS.autodna,
            mileageRows: [
              { date: "01.01.2020", odometer: "150000", country: "Nīderlande" },
              { date: "01.01.2022", odometer: "80000", country: "Latvija" },
            ],
            incidentRows: [],
            comments: "",
          },
        ],
      }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
    // 18.12 (Nils, V1): laika joslā īsi «Odometra pretruna»; labajā pusē starpība, salīdzinājuma teksta nav.
    expect(html).toContain(">Odometra pretruna<");
    expect(html).toContain("pdf-life-km--drop");
    expect(html).toContain("pdf-life-item--alert");
    expect(html).toContain("pdf-life-card--alert");
    expect(html).toContain("pdf-mileage-history-row--anomaly");
    expect(html).toContain("pdf-num-warn--red");
    expect(html).toContain(".pdf-life-card.pdf-life-card--alert{background:linear-gradient(180deg,#F8EAE8 0%,#FCF5F4 40%,#fff 78%);background-origin:border-box;background-repeat:no-repeat;border-color:#cea0a0;}");
    expect(html).not.toContain('class="pdf-life-alert-edge"');
    expect(html).not.toContain("pdf-life-alert-edge--end");
    expect(html).not.toMatch(/\.pdf-life-alert-edge--end/);
    expect(html).toMatch(/\.pdf-mileage-history-row--anomaly td\{[^}]*background:#F9F0EF/);
  });

  it("does not fabricate a round-trip border crossing from an ss.lv listing's forced-Latvija odometer", () => {
    const csdd = emptyCsddFields();
    csdd.mileageHistory = [
      { date: "12.01.2026", odometer: "330488", country: "Nīderlande" },
      // Real import happens later, confirmed by an independent CSDD reading.
      { date: "29.06.2026", odometer: "330779", country: "Latvija" },
      { date: "28.07.2026", odometer: "332651", country: "Latvija" },
    ];
    const events = buildVehicleLifecycleEvents({
      csddForm: csdd,
      tirgusForm: {
        ...emptyTirgusFields(),
        listingCreated: "22.03.2026",
        listingMileageOdometer: "300000",
      },
      listingUrl: "https://www.ss.lv/lv/transport/cars/bmw/x5/some-listing.html",
    });

    const anomaly = events.find((e) => e.kind === "anomaly");
    expect(anomaly).toBeTruthy();
    expect(anomaly!.country).toBe("Latvija");
    expect(anomaly!.countryUnverified).toBe(true);

    // Only the real, CSDD-confirmed import survives; no phantom NL→LV→NL pair around the listing anomaly.
    const imports = events.filter((e) => e.kind === "import");
    expect(imports).toHaveLength(1);
    expect(imports[0]!.detail).toBe("Nīderlande → Latvija");
    expect(imports[0]!.time).toBeGreaterThan(anomaly!.time);
    const lastCsdd = events.find((e) => e.odometer === "332651");
    expect(imports[0]!.time).toBeLessThan(lastCsdd!.time);
  });

  it("shows the listing's own country on its price-change events instead of an unrelated same-month reading", () => {
    const csdd = emptyCsddFields();
    csdd.mileageHistory = [
      // Real, unrelated NL reading that happens to fall in the same calendar month as the listing.
      { date: "05.03.2026", odometer: "329000", country: "Nīderlande" },
      { date: "29.06.2026", odometer: "330779", country: "Latvija" },
    ];
    const events = buildVehicleLifecycleEvents({
      csddForm: csdd,
      tirgusForm: {
        ...emptyTirgusFields(),
        listingCreated: "22.03.2026",
        listingMileageOdometer: "300000",
        priceHistory: [
          { date: "22.03.2026", price: 7999, mileage: 300000, year: 2012, delta: 0 },
          { date: "13.04.2026", price: 7850, mileage: 300000, year: 2012, delta: -149 },
        ],
      },
      listingUrl: "https://www.ss.lv/lv/transport/cars/bmw/x5/some-listing.html",
    });

    const listed = events.filter((e) => e.kind === "listed");
    expect(listed.length).toBeGreaterThan(0);
    for (const e of listed) {
      expect(e.country).toBe("Latvija");
      expect(e.countryUnverified).toBe(true);
    }
  });

  it("keeps a same-month CSDD confirmation as its own record instead of absorbing it into the listing card, so a real border crossing still shows", () => {
    const csdd = emptyCsddFields();
    csdd.mileageHistory = [
      { date: "08.01.2026", odometer: "236920", country: "Vācija" },
      // Legal confirmation lands in the same calendar month as the listing - it must stay
      // its own record, not merge into the "Sludinājums" card, so it can drive the real import.
      { date: "01.09.2026", odometer: "243200", country: "Latvija" },
    ];
    const events = buildVehicleLifecycleEvents({
      csddForm: csdd,
      tirgusForm: {
        ...emptyTirgusFields(),
        listingCreated: "02.09.2026",
        listingMileageOdometer: "243000",
      },
      listingUrl: "https://www.ss.lv/lv/transport/cars/bmw/x5/some-listing.html",
    });

    const listing = events.find((e) => e.kind === "listed");
    expect(listing).toBeTruthy();
    expect(listing!.country).toBe("Latvija");
    expect(listing!.countryUnverified).toBe(true);
    expect(listing!.sources).not.toContain("CSDD");

    // The CSDD confirmation is a separate, verified record in the same month.
    const csddConfirmation = events.find(
      (e) => e.kind === "odometer" && e.odometer === "243200" && !e.countryUnverified,
    );
    expect(csddConfirmation).toBeTruthy();
    expect(csddConfirmation!.country).toBe("Latvija");
    expect(csddConfirmation!.sources).toContain("CSDD");

    // The real border crossing is now derivable again.
    const imports = events.filter((e) => e.kind === "import");
    expect(imports).toHaveLength(1);
    expect(imports[0]!.detail).toBe("Vācija → Latvija");
  });

  it("merges the listing's own odometer row into its own Sludinājums card instead of duplicating it", () => {
    const csdd = emptyCsddFields();
    csdd.mileageHistory = [{ date: "08.01.2026", odometer: "236920", country: "Vācija" }];
    const events = buildVehicleLifecycleEvents({
      csddForm: csdd,
      tirgusForm: {
        ...emptyTirgusFields(),
        listingCreated: "02.09.2026",
        listingMileageOdometer: "243000",
        priceHistory: [{ date: "02.09.2026", price: 6750, mileage: 243000, year: 2012, delta: 0 }],
      },
      listingUrl: "https://www.ss.lv/lv/transport/cars/bmw/x5/some-listing.html",
    });

    const listed = events.filter((e) => e.kind === "listed");
    expect(listed).toHaveLength(1);
    expect(listed[0]!.country).toBe("Latvija");
    expect(listed[0]!.countryUnverified).toBe(true);

    // No separate standalone card duplicating the exact same listing data point.
    const duplicateCards = events.filter(
      (e) => (e.kind === "odometer" || e.kind === "anomaly") && e.country === "Latvija",
    );
    expect(duplicateCards).toHaveLength(0);
  });

  it("keeps an official same-month confirmation as its own confidently-verified record and derives the real import", () => {
    const csdd = emptyCsddFields();
    csdd.mileageHistory = [
      { date: "08.01.2026", odometer: "236920", country: "Vācija" },
      { date: "01.09.2026", odometer: "250000", country: "Latvija" },
    ];
    const events = buildVehicleLifecycleEvents({
      csddForm: csdd,
      tirgusForm: {
        ...emptyTirgusFields(),
        listingCreated: "02.09.2026",
        listingMileageOdometer: "243000",
        priceHistory: [{ date: "02.09.2026", price: 6750, mileage: 243000, year: 2012, delta: 0 }],
      },
      listingUrl: "https://www.ss.lv/lv/transport/cars/bmw/x5/some-listing.html",
    });

    const listed = events.find((e) => e.kind === "listed");
    expect(listed).toBeTruthy();
    expect(listed!.countryUnverified).toBe(true);
    expect(listed!.sources).not.toContain("CSDD");

    const official = events.find((e) => e.kind === "odometer" && e.odometer === "250000");
    expect(official).toBeTruthy();
    expect(official!.country).toBe("Latvija");
    expect(official!.countryUnverified).toBeFalsy();
    expect(official!.sources).toContain("CSDD");

    const imports = events.filter((e) => e.kind === "import");
    expect(imports).toHaveLength(1);
    expect(imports[0]!.detail).toBe("Vācija → Latvija");
  });

  it("never leaves the unverified listing annotation on a record once an independent official source confirms it (defense in depth)", () => {
    const csdd = emptyCsddFields();
    csdd.mileageHistory = [
      { date: "08.01.2026", odometer: "236920", country: "Vācija" },
      { date: "05.09.2026", odometer: "300000", country: "Latvija" },
    ];
    const events = buildVehicleLifecycleEvents({
      csddForm: csdd,
      tirgusForm: {
        ...emptyTirgusFields(),
        // Non-ss.lv listing where the mileage-row date can drift from the listing-created date,
        // landing the listing's own odometer row in a different month than its own "listed" card.
        listingCreated: "10.03.2026",
        listingMileageOdometer: "243000",
        listingMileageDate: "01.09.2026",
        listingMileageCountry: "Latvija",
      },
      listingUrl: "https://www.example-autoportal.lv/car/123",
    });

    for (const e of events) {
      if (e.countryUnverified) expect(e.sources).not.toContain("CSDD");
    }
    const merged = events.find(
      (e) => e.kind === "odometer" && e.sources.includes("CSDD") && e.time > Date.UTC(2026, 7, 1),
    );
    expect(merged).toBeTruthy();
    expect(merged!.countryUnverified).toBeFalsy();
  });

  it("long record gap is a neutral grey line (no yellow warning icon)", () => {
    const html = buildClientReportDocumentHtml({
      payload: minimalPayload({
        manualVendorBlocks: [
          {
            title: SOURCE_BLOCK_LABELS.autodna,
            mileageRows: [
              { date: "01.01.2016", odometer: "10000", country: "Vācija" },
              { date: "01.01.2021", odometer: "80000", country: "Vācija" },
            ],
            incidentRows: [],
            comments: "",
          },
        ],
      }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
    expect(html).toContain("mēneši bez ierakstiem");
    expect(html).not.toContain("bez neviena ieraksta nevienā avotā");
    expect(html).toContain("pdf-life-break--gap");
    expect(html).toContain("pdf-life-break__chip");
    expect(html).toContain("pdf-life-break__title");
    expect(html).toContain("pdf-life-rail--dash");
    expect(html).not.toContain("pdf-life-gap-edge");
    expect(html).not.toMatch(/\.pdf-life-break--gap \.pdf-life-break__chip\{[^}]*background:#FFFCF3/);
    const gapLi = html.match(/<li class="pdf-life-break pdf-life-break--gap">[\s\S]*?<\/li>/);
    expect(gapLi?.[0]).toContain("pdf-life-rail--dash");
    expect(gapLi?.[0]).not.toContain("pdf-life-break__detail");
    expect(gapLi?.[0]).not.toContain("pdf-data-alert-ico");
  });

  it("nezināma valsts («Nezināmā») laika joslā netiek rādīta vispār", () => {
    const html = buildClientReportDocumentHtml({
      payload: minimalPayload({
        manualVendorBlocks: [
          {
            title: SOURCE_BLOCK_LABELS.autodna,
            mileageRows: [
              { date: "01.01.2020", odometer: "10000", country: "Nezināmā" },
              { date: "01.01.2021", odometer: "20000", country: "Nezināmā" },
            ],
            incidentRows: [],
            comments: "",
          },
        ],
      }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
    const life = html.slice(html.indexOf('class="pdf-life-list"'));
    expect(life.slice(0, life.indexOf("</ol>"))).not.toContain("Nezināmā");
  });

  it("renders a country change as a centered flag card without a Valsts maiņa label", () => {
    const html = buildClientReportDocumentHtml({
      payload: minimalPayload({
        manualVendorBlocks: [
          {
            title: SOURCE_BLOCK_LABELS.autodna,
            mileageRows: [
              { date: "01.01.2019", odometer: "80000", country: "Zviedrija" },
              { date: "01.01.2020", odometer: "100000", country: "Zviedrija" },
              { date: "01.06.2021", odometer: "120000", country: "Latvija" },
            ],
            incidentRows: [],
            comments: "",
          },
        ],
      }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
    expect(html).toContain("pdf-life-card--import");
    expect(html).toContain("pdf-life-imp");
    expect(html).toMatch(/aria-label="Zviedrija → Latvija"/);
    expect(html).not.toContain("Valsts maiņa");
    const importLi = html.match(/<li class="pdf-life-item pdf-life-item--import">[\s\S]*?<\/li>/);
    expect(importLi?.[0]).toContain("Zviedrija");
    expect(importLi?.[0]).toContain("Latvija");
    expect(importLi?.[0]).toContain("→");
    expect(importLi?.[0]).toContain("pdf-life-rail");
    expect(importLi?.[0]).not.toContain("pdf-life-card__kind");
  });

  it("puts long timeline text under the title row, full card width", () => {
    const html = buildClientReportDocumentHtml({
      payload: minimalPayload({
        manualVendorBlocks: [longTimelineEntriesVendorBlock()],
      }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
    expect(html).toContain("pdf-life-card__body");
    expect(html).toContain("pdf-life-card__body-text");
    expect(html).toContain("pdf-life-card__more");
    expect(html).toContain('data-life-more');
    expect(html).toContain(LONG_TIMELINE_BODY_A);
    const kind = html.match(/pdf-life-card__kind[\s\S]*?<span>([^<]+)<\/span>/g) ?? [];
    expect(kind.some((row) => row.includes("Ieraksts reģistrā"))).toBe(true);
    expect(kind.some((row) => row.includes(LONG_TIMELINE_BODY_A))).toBe(false);
    expect(html).toContain("-webkit-line-clamp:2");
    expect(html).toMatch(/@media print\{[\s\S]*pdf-life-card__more\{display:none/);
    expect(html).toContain("Cesija");
    expect(html).toContain("Sludinājums");
  });

  it("renders hub incidents as the same hanging cards as other events", () => {
    const html = buildClientReportDocumentHtml({
      payload: minimalPayload({
        manualVendorBlocks: [
          {
            title: "carVertical",
            mileageRows: [],
            incidentRows: [{ csngDate: "05.2016", lossAmount: "913 €", incidentNo: "Latvija" }],
            comments: "",
          },
        ],
      }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
    const zoneStart = html.indexOf('pdf-lifecycle-zone" role="region"');
    const incidentsStart = html.indexOf(">BOJĀJUMU VĒSTURE<");
    const zone = html.slice(zoneStart, incidentsStart);
    // 18.12 (Nils): izskats kā līdz šim; 913 € < 1 000 € - tonis oranžs (agrāk vienmēr sarkans).
    expect(zone).toContain("pdf-life-item--incident pdf-life-item--incident-warn");
    expect(zone).toContain("pdf-life-card__grid");
    expect(zone).toContain("pdf-life-km--loss");
    expect(zone).toContain("pdf-num-warn--yellow");
    expect(zone).toContain("pdf-warn-tri-ico--lg");
    expect(zone).not.toContain("pdf-num-warn--red");
    expect(zone).toContain("Bojājumu ieraksts");
    expect(zone).toContain("Latvija");
    expect(zone).not.toContain("pdf-incident-card--hub");
    expect(zone).not.toContain("pdf-life-card--incident");
    expect(zone).not.toContain("pdf-life-item--alert");
    expect(zone).not.toContain("pdf-incident-card__datecol");
    expect(zone).not.toContain("pdf-incident-card__srcs");
    expect(zone).not.toContain("pdf-dmg-sil");
    const incidentsSection = html.slice(incidentsStart);
    expect(incidentsSection).toContain("pdf-incident-card");
    expect(incidentsSection).toContain("pdf-incident-card__srcs");
  });

  it("keeps only the flagged country line when location is just a country name", () => {
    expect(lifecycleLocationIsCountryName("Vācija")).toBe(true);
    expect(lifecycleLocationIsCountryName("B&K Deutschland GmbH, Osnabrück")).toBe(false);

    const events = buildVehicleLifecycleEvents({
      autoRecordsBlock: {
        ...emptyAutoRecordsBlock(),
        serviceWorks: [
          {
            date: "05.07.2021",
            odometer: "221195",
            location: "Vācija",
            works: "Apkope",
          },
          {
            date: "28.06.2021",
            odometer: "221000",
            location: "B&K Deutschland GmbH, Osnabrück",
            works: "Eļļas maiņa",
          },
        ],
      },
      manualVendorBlocks: [
        {
          title: "carVertical",
          mileageRows: [
            { date: "05.07.2021", odometer: "221195", country: "Vācija" },
            { date: "28.06.2021", odometer: "221000", country: "Vācija" },
          ],
          incidentRows: [],
          comments: "",
        },
      ],
    });
    const countryOnly = events.find((e) => e.kind === "service" && e.date === "05.07.2021");
    expect(countryOnly).toBeTruthy();
    expect(countryOnly!.detail).toBe("");
    expect(countryOnly!.country).toBe("Vācija");
    const workshop = events.find((e) => e.kind === "service" && e.date === "28.06.2021");
    expect(workshop!.detail).toBe("B&K Deutschland GmbH, Osnabrück");
    expect(workshop!.country).toBe("Vācija");

    const html = buildClientReportDocumentHtml({
      payload: minimalPayload({
        autoRecordsBlock: {
          ...emptyAutoRecordsBlock(),
          serviceWorks: [
            {
              date: "05.07.2021",
              odometer: "221195",
              location: "Vācija",
              works: "Apkope",
            },
            {
              date: "28.06.2021",
              odometer: "221000",
              location: "B&K Deutschland GmbH, Osnabrück",
              works: "Eļļas maiņa",
            },
          ],
        },
        manualVendorBlocks: [
          {
            title: "carVertical",
            mileageRows: [
              { date: "05.07.2021", odometer: "221195", country: "Vācija" },
              { date: "28.06.2021", odometer: "221000", country: "Vācija" },
            ],
            incidentRows: [],
            comments: "",
          },
        ],
      }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
    const list = html.match(/<ol class="pdf-life-list">[\s\S]*?<\/ol>/)?.[0] ?? "";
    expect(list).not.toMatch(/pdf-life-card__sub">Vācija</);
    expect(list).toContain("B&amp;K Deutschland GmbH, Osnabrück");
    const julyCard = list.match(/05\.07\.2021[\s\S]*?<\/li>/)?.[0] ?? "";
    expect((julyCard.match(/Vācija/g) ?? []).length).toBe(1);
  });

  it("keeps the lifecycle in date order after an odometer rollback (X5 90599 → 63595)", () => {
    const events = buildVehicleLifecycleEvents({
      autoRecordsBlock: {
        ...emptyAutoRecordsBlock(),
        serviceWorks: [
          { date: "02.10.2009", odometer: "58589", location: "Itālija", works: "Apkope" },
          { date: "22.12.2009", odometer: "90599", location: "Itālija", works: "Apkope" },
          { date: "23.12.2011", odometer: "63595", location: "Itālija", works: "Apkope" },
          { date: "02.02.2016", odometer: "87378", location: "Nīderlande", works: "Apkope" },
          { date: "30.06.2016", odometer: "93195", location: "Nīderlande", works: "Apkope" },
        ],
      },
    });

    const dated = events.filter((e) => e.kind !== "gap");
    const times = dated.map((e) => e.time);
    expect([...times].sort((a, b) => a - b)).toEqual(times);

    const order = dated.map((e) => e.date);
    expect(order.indexOf("22.12.2009")).toBeLessThan(order.indexOf("23.12.2011"));
    expect(order.indexOf("23.12.2011")).toBeLessThan(order.indexOf("02.02.2016"));

    // Auto nav divreiz ceļojis uz Itāliju un atpakaļ: km secība nedrīkst radīt valstu maiņas.
    expect(events.filter((e) => e.kind === "import")).toHaveLength(1);

    // Robs ir starp 2009. un 2011. gada vizīti, nevis starp 2009. un 2016. gadu.
    const gapTitles = events.filter((e) => e.kind === "gap").map((e) => e.title);
    expect(gapTitles).toContain("Aptuveni 24 mēneši bez ierakstiem");
    expect(gapTitles).not.toContain("Aptuveni 78 mēneši bez ierakstiem");
  });

  it("omits opaque dealer ID codes from the lifecycle caption", () => {
    const events = buildVehicleLifecycleEvents({
      autoRecordsBlock: {
        ...emptyAutoRecordsBlock(),
        serviceWorks: [
          { date: "12.05.2026", odometer: "303616", location: "Dīlera ID: 00863-3", works: "Apkope" },
        ],
      },
    });
    const service = events.find((e) => e.kind === "service");
    expect(service).toBeTruthy();
    expect(service!.detail).toBe("");
    expect(service!.title).toBe("Servisa apmeklējums");
  });

  it("keeps a real workshop name next to a stripped dealer ID", () => {
    const events = buildVehicleLifecycleEvents({
      autoRecordsBlock: {
        ...emptyAutoRecordsBlock(),
        serviceWorks: [
          {
            date: "12.05.2026",
            odometer: "303616",
            location: "BMW Bonn, Dīlera ID: 00863 - 3",
            works: "Apkope",
          },
        ],
      },
    });
    expect(events.find((e) => e.kind === "service")!.detail).toBe("BMW Bonn");
  });

  it("keeps detailed service work lists off the lifecycle hub", () => {
    const events = buildVehicleLifecycleEvents({
      autoRecordsBlock: {
        ...emptyAutoRecordsBlock(),
        serviceWorks: [
          {
            date: "05.09.2022",
            odometer: "120000",
            location: "BMW Bonn",
            works: "Eļļas maiņa, filtri, bremžu šķidrums",
          },
        ],
      },
    });
    const service = events.find((e) => e.kind === "service");
    expect(service).toBeTruthy();
    expect(service!.title).toBe("Apkope");
    expect(service!.detail).toBe("BMW Bonn");
    expect(service!.detail).not.toMatch(/eļļas|filtri|bremžu/i);

    const html = buildClientReportDocumentHtml({
      payload: minimalPayload({
        autoRecordsBlock: {
          ...emptyAutoRecordsBlock(),
          serviceWorks: [
            {
              date: "05.09.2022",
              odometer: "120000",
              location: "BMW Bonn",
              works: "Eļļas maiņa, filtri, bremžu šķidrums",
            },
          ],
        },
      }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
    const list = html.match(/<ol class="pdf-life-list">[\s\S]*?<\/ol>/)?.[0] ?? "";
    expect(list).toContain("Apkope");
    expect(list).toContain("BMW Bonn");
    expect(list).not.toContain("Eļļas maiņa");
    expect(list).not.toContain("bremžu šķidrums");
  });

  it("dealer-data-only PDF keeps Key Read and empty mileage; AUDITS condenses", () => {
    const autoRecords = {
      ...emptyAutoRecordsBlock(),
      serviceWorks: [
        { date: "01.04.2025", odometer: "88000", location: "BMW Bonn", works: KEY_READ_HISTORY_LABEL },
        { date: "01.06.2023", odometer: "60000", location: "BMW Bonn", works: "Eļļas maiņa" },
      ],
      serviceHistory: [{ date: "01.02.2020", odometer: "12000", country: "DE" }],
    };
    const dealerOnly = buildClientReportDocumentHtml({
      payload: minimalPayload({
        pdfReportKind: "dealer",
        checkoutLine: "dealer",
        amountTotal: 2499,
        autoRecordsBlock: autoRecords,
      }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
    expect(dealerOnly).toContain(KEY_READ_HISTORY_LABEL);
    expect(dealerOnly).toMatch(/pdf-svc-date[^>]*>01\.02\.2020/);
    expect(dealerOnly).toContain("pdf-svc-summary");
    expect(dealerOnly).toContain("Vizītes");

    const audit = buildClientReportDocumentHtml({
      payload: minimalPayload({
        pdfReportKind: "full",
        checkoutLine: "audits",
        amountTotal: 9999,
        autoRecordsBlock: autoRecords,
      }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
    expect(audit).not.toContain(KEY_READ_HISTORY_LABEL);
    expect(audit).not.toMatch(/pdf-svc-date[^>]*>01\.02\.2020/);
    expect(audit).toContain("Eļļas maiņa");
  });

  it("does not label Key Read snapshots as Apkope", () => {
    const events = buildVehicleLifecycleEvents({
      autoRecordsBlock: {
        ...emptyAutoRecordsBlock(),
        serviceWorks: [
          { date: "01.04.2025", odometer: "88000", location: "BMW Bonn", works: KEY_READ_HISTORY_LABEL },
          { date: "18.06.2021", odometer: "124100", location: "BMW Bonn", works: "Update DVD Road Map Europe Professional" },
        ],
      },
    });
    expect(events.find((e) => e.odometer === "88000")!.title).toBe("Dīlera nolasījums");
    expect(events.find((e) => e.odometer === "124100")!.title).toBe("Citi darbi");
    expect(events.filter((e) => e.kind === "service").every((e) => e.title !== "Apkope")).toBe(true);
  });

  it("puts the manufacturer logo on official-dealer hub cards", () => {
    const csdd = emptyCsddFields();
    csdd.makeModel = "BMW X5";
    const html = buildClientReportDocumentHtml({
      payload: minimalPayload({
        csddForm: csdd,
        autoRecordsBlock: {
          ...emptyAutoRecordsBlock(),
          serviceWorks: [
            { date: "18.06.2021", odometer: "124100", location: "BMW Bonn", works: "Eļļas maiņa" },
          ],
        },
      }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
    const list = html.match(/<ol class="pdf-life-list">[\s\S]*?<\/ol>/)?.[0] ?? "";
    expect(list).toContain("pdf-life-ico--brand");
    expect(list).toContain(PDF_DEALER_LOGO_DATA_URI.bmw);
    expect(list).toContain("Apkope");
  });

  it("wraps more than four source dots so they do not overflow the odometer", () => {
    const csdd = emptyCsddFields();
    csdd.mileageHistory = [{ date: "12.05.2026", odometer: "303616", country: "DE" }];
    const html = buildClientReportDocumentHtml({
      payload: minimalPayload({
        csddForm: csdd,
        autoRecordsBlock: {
          ...emptyAutoRecordsBlock(),
          serviceWorks: [
            { date: "12.05.2026", odometer: "303616", location: "Dīlera ID: 00863-3", works: "Apkope" },
          ],
        },
        manualVendorBlocks: [
          {
            title: "AutoDNA",
            mileageRows: [{ date: "12.05.2026", odometer: "303616", country: "Vācija" }],
            incidentRows: [],
            comments: "",
          },
          {
            title: "CarVertical",
            mileageRows: [{ date: "12.05.2026", odometer: "303616", country: "Vācija" }],
            incidentRows: [],
            comments: "",
          },
          {
            title: SOURCE_BLOCK_LABELS.cc_vin,
            mileageRows: [{ date: "12.05.2026", odometer: "303616", country: "Vācija" }],
            incidentRows: [],
            comments: "",
          },
        ],
      }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
    const zone = html.slice(html.indexOf("pdf-lifecycle-zone"), html.indexOf("NOBRAUKUMA VĒSTURE"));
    expect(zone).toContain("pdf-life-srcs--wrap");
    expect(zone).not.toContain("Dīlera ID");
    expect(html).toMatch(/\.pdf-life-srcs\{[^}]*flex-wrap:wrap/);
    expect(html).not.toMatch(/\.pdf-life-srcs\{[^}]*max-width:44px/);
  });

  it("keeps the flagged country on one line under a long TA rating", () => {
    const csdd = emptyCsddFields();
    csdd.technicalInspectionHistory = [
      {
        date: "13.06.2024",
        inspectionType: "Kārtējā",
        ratingLabel: "2 - Ar mēneša laikā labojamiem defektiem",
        ratingLevel: 2,
        maxDefectLevel: 2,
        smokeCoefficient: "",
        notes: "",
        defects: [],
      },
    ];
    const html = buildClientReportDocumentHtml({
      payload: minimalPayload({ csddForm: csdd }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
    const list = html.match(/<ol class="pdf-life-list">[\s\S]*?<\/ol>/)?.[0] ?? "";
    expect(list).toContain("pdf-life-ta--warn");
    expect(list).toContain("2 - Ar mēneša laikā labojamiem defektiem");
    expect(list).toMatch(/pdf-life-country[\s\S]*pdf-country-flag[\s\S]*Latvija/);
    expect(html).toMatch(/\.pdf-life-country\{[^}]*white-space:nowrap/);
    expect(html).toMatch(/\.pdf-life-card__grid\{[^}]*minmax\(0,1fr\)/);
  });
});

describe("unified PDF sections single block", () => {
  it("mileage zone is one card: chart, table, source count, comment", () => {
    const csdd = emptyCsddFields();
    csdd.mileageHistory.push({ date: "2020-06-01", odometer: "120000", country: "LV" });
    const html = buildUnifiedMileageTableHtml({
      csddForm: csdd,
      mileageComment: "Nobraukuma komentārs",
    });
    expect(html).toContain("pdf-unified-mileage-zone__body");
    expect(html).not.toContain("pdf-unified-mileage-zone--continued");
    expect(html.indexOf("NOBRAUKUMA VĒSTURE")).toBeLessThan(html.indexOf("Nobraukuma komentārs"));
    expect(html.indexOf("Grafika ģenerēšanā izmantotais avotu skaits:")).toBeLessThan(
      html.indexOf("Nobraukuma komentārs"),
    );
  });

  it("merges same km from multiple sources into one row with multiple stripes", () => {
    const csdd = emptyCsddFields();
    csdd.mileageHistory.push({ date: "2020-06-01", odometer: "120000", country: "LV" });
    const html = buildUnifiedMileageTableHtml({
      csddForm: csdd,
      manualVendorBlocks: [
        {
          title: "AutoDNA",
          mileageRows: [{ date: "2020-07-01", odometer: "120000", country: "DE" }],
          incidentRows: [],
          comments: "",
        },
      ],
    });
    const rowMatches = html.match(/pdf-mileage-history-row/g) ?? [];
    expect(rowMatches.length).toBe(1);
    expect(html).toContain("pdf-src-dots");
    expect(html).toContain("pdf-src-dot--csdd");
    expect(html).toContain("pdf-src-dot--autodna");
  });

  it("plots ss.lv listing odometer on first publication date in the unified chart", () => {
    const html = buildUnifiedMileageTableHtml({
      listingUrl: "https://www.ss.lv/msg/lv/transport/cars/audi/q7/bcdpnx.html",
      tirgusForm: {
        ...emptyTirgusFields(),
        listingCreated: "16.07.2026",
        listingMileageDate: "01.08.2026",
        listingMileageOdometer: "233 000",
        listingMileageCountry: "Vācija",
      },
    });
    expect(html).toContain("16.07.2026");
    expect(html).toContain("233");
    expect(html).toContain("ss.lv");
    expect(html).toContain("pdf-src-dot--sslv");
    expect(html).not.toContain("01.08.2026");
  });

  it("incidents zone is one card: table, source count, kopsavilkums", () => {
    const p = minimalPayload({
      internalComment: "Kopsavilkuma teksts",
      manualVendorBlocks: [
        {
          title: "AutoDNA",
          mileageRows: [],
          incidentRows: [{ csngDate: "2021-06-01", lossAmount: "1200", incidentNo: "LV" }],
          comments: "",
          pdfChecklist: { incidents: false, mileageHistory: false, mileageLine: false },
        },
      ],
    });
    const vis = mergePdfVisibility({ unifiedIncidents: true });
    const html = buildUnifiedIncidentsTableHtml(p, vis);
    expect(html).toContain("pdf-unified-incidents-zone__body");
    expect(html).not.toContain("pdf-unified-incidents-zone--continued");
    expect(html).toContain("BOJĀJUMU VĒSTURES KOPSAVILKUMS");
    expect(html).toContain("pdf-incident-history-card");
    expect(html).toContain("pdf-inc-list");
    expect(html).toContain("pdf-inc-item");
    expect(html).toContain("pdf-incident-count");
    expect(html).toContain("1 bojājumu ieraksts");
    expect(html).not.toContain("Negadījumi:");
    expect(html.indexOf("pdf-incident-count")).toBeLessThan(html.indexOf("pdf-incident-card"));
    expect(html).not.toContain("Apvienotie negadījumi");
    expect(html).not.toContain("Vidējā zaudējumu summa pa avotiem");
    expect(html).not.toContain("Kopā:");
    expect(html).not.toContain("Vidēji:");
    expect(html.indexOf("pdf-incident-history-card")).toBeLessThan(html.indexOf("Kopsavilkuma teksts"));
  });

  it("renders incident photos directly under the incidents summary comment", () => {
    const photoId = "inc_ph_aabbccddeeff001122334455";
    const p = minimalPayload({
      internalComment: "Kopsavilkuma teksts",
      incidentPhotos: [{ id: photoId }],
      incidentPhotoGroups: [{ id: "inc_phg_aabbccddeeff001122334455", title: "", photos: [{ id: photoId }] }],
      manualVendorBlocks: [
        {
          title: "AutoDNA",
          mileageRows: [],
          incidentRows: [{ csngDate: "2021-06-01", lossAmount: "1200", incidentNo: "LV" }],
          comments: "",
          pdfChecklist: { incidents: false, mileageHistory: false, mileageLine: false },
        },
      ],
    });
    const vis = mergePdfVisibility({ unifiedIncidents: true });
    const urls = new Map<string, string>([[photoId, "data:image/jpeg;base64,/9j/4AAQ"]]);
    const html = buildUnifiedIncidentsTableHtml(p, vis, urls);
    expect(html).toContain("pdf-incident-photos");
    expect(html).toContain("pdf-listing-photo-img");
    expect(html).toContain("data:image/jpeg;base64,/9j/4AAQ");
    expect(html.indexOf("Kopsavilkuma teksts")).toBeLessThan(html.indexOf("pdf-incident-photos"));
  });

  it("renders source valuations as colored pills in one row", () => {
    const p = minimalPayload({
      manualVendorBlocks: [
        {
          title: "AutoDNA",
          mileageRows: [],
          // 19.11: vienam notikumam no trim avotiem summām jābūt salīdzināmām (citādi tie ir atsevišķi negadījumi).
          incidentRows: [{ csngDate: "01.06.2021", lossAmount: "2700", incidentNo: "Latvija" }],
          comments: "",
        },
        {
          title: "CarVertical",
          mileageRows: [],
          incidentRows: [{ csngDate: "01.06.2021", lossAmount: "2584", incidentNo: "Latvija" }],
          comments: "",
        },
      ],
      manualLtabBlock: {
        rows: [{ csngDate: "16.06.2021", lossAmount: "2778", incidentNo: "Latvija" }],
        comments: "",
      },
    });
    const vis = mergePdfVisibility({ unifiedIncidents: true });
    const html = buildUnifiedIncidentsTableHtml(p, vis);
    expect(html).toContain("pdf-src-tags pdf-incident-card__srcs");
    expect(html).toContain("pdf-src-dot--ltab");
    expect(html).toContain("pdf-src-dot--autodna");
    expect(html).toContain("pdf-src-dot--carvertical");
    expect(html).not.toContain("pdf-incident-source-vals");
    expect(html).not.toMatch(/~[\d\s]+€/);
    expect(html).toContain("2 584 - 2 778 €");
    expect(html).not.toContain("vid.");
  });

  it("renders damage zones and top-down silhouette on incident cards", () => {
    const p = minimalPayload({
      internalComment: "Kopsavilkums",
      manualVendorBlocks: [
        {
          title: SOURCE_BLOCK_LABELS.carvertical,
          mileageRows: [],
          incidentRows: [{ csngDate: "01.06.2024", lossAmount: "5001 € - 10 000 €", incidentNo: "Šveice" }],
          comments: "",
          damageDetails: [
            {
              date: "01.06.2024",
              country: "Šveice",
              lossAmount: "5001 € - 10 000 €",
              damagedSides: "Kreisā puse / Buferis Priekšpuse",
              damageGroups: "Ārējās virsbūves detaļas",
            },
          ],
        },
      ],
    });
    const vis = mergePdfVisibility({ unifiedIncidents: true });
    const html = buildUnifiedIncidentsTableHtml(p, vis);
    expect(html).toContain("01.06.2024");
    expect(html).toContain("pdf-incident-card--with-dmg");
    expect(html).toContain("pdf-incident-card__main");
    expect(html).toContain("pdf-incident-card__body");
    expect(html).toContain("pdf-inc-amount");
    expect(html).toContain("pdf-dmg-sil");
    // 03.12 (maketa v4 A): zonas/detaļas/grupas teksta rindās, nevis čipos.
    expect(html).toContain("pdf-incident-dmg__val");
    expect(html).toContain("pdf-incident-dmg__lab");
    expect(html).toContain(">Zonas<");
    expect(html).toContain(">Detaļas<");
    expect(html).toContain(">Grupas<");
    expect(html).not.toContain("Bojājumu zonas");
    expect(html).not.toContain("Bojājumu grupas");
    expect(html).toContain("Kreisais sāns");
    expect(html).toContain("Priekšpuse");
    expect(html).toContain("Kreisā puse / Buferis");
    expect(html).toContain("Ārējās virsbūves detaļas");
    expect(html).not.toContain("pdf-cv-damage-sub");
    expect(html).not.toContain("pdf-cv-damage-chart");
  });

  it("renders silhouette from AutoDNA sourceRaw when damageDetails were never saved", () => {
    const p = minimalPayload({
      manualVendorBlocks: [
        {
          title: "AutoDNA",
          mileageRows: [],
          incidentRows: [{ csngDate: "01.10.2020", lossAmount: "1300 - 1400 EUR", incidentNo: "Latvija" }],
          comments: "",
          sourceRaw: `
10.2020
Transportlīdzekļa zaudējumu apjoms
Summa 1 300 - 1 400 EUR
Detaļu grupa - Virsbūves ārējās daļas
Valsts Latvija
Bojājumu zona
- Priekšpuse
- Labā sāna priekšpuse
- Kreisā sāna priekšpuse
`,
        },
      ],
    });
    const vis = mergePdfVisibility({ unifiedIncidents: true });
    const html = buildUnifiedIncidentsTableHtml(p, vis);
    expect(html).toContain("pdf-dmg-sil");
    // 03.12 (maketa v4 A): zonas/detaļas/grupas teksta rindās, nevis čipos.
    expect(html).toContain("pdf-incident-dmg__val");
    expect(html).toContain(">Zonas<");
    expect(html).toContain(">Grupas<");
    expect(html).not.toContain(">Detaļas<");
    expect(html).not.toContain("Bojājumu zonas");
    expect(html).toContain("Priekšpuse");
  });

  it("always draws the car silhouette even when the incident has no zone data", () => {
    const p = minimalPayload({
      manualVendorBlocks: [
        {
          title: "CarVertical",
          mileageRows: [],
          incidentRows: [{ csngDate: "01.02.2023", lossAmount: "2376", incidentNo: "Spānija" }],
          comments: "",
        },
      ],
    });
    const vis = mergePdfVisibility({ unifiedIncidents: true });
    const html = buildUnifiedIncidentsTableHtml(p, vis);
    expect(html).toContain("pdf-dmg-sil");
    expect(html).toContain("01.02.2023");
    expect(html).toContain("Spānija");
    expect(html).not.toContain("pdf-incident-chips");
  });
});

describe("CITI AVOTI and Outvin PDF labels", () => {
  it("renders Auto Records Servisa vēsture in client PDF", () => {
    const autoRecords = {
      ...createDefaultSourceBlocks().auto_records,
      serviceHistoryNotes: "12.03.2019 | 87450 km | Eļļas maiņa\n01.06.2020 | 102300 km | Bremžu kluči",
      comments: "",
    };
    const doc = buildClientReportDocumentHtml({
      payload: minimalPayload({
        autoRecordsBlock: autoRecords,
        pdfVisibility: mergePdfVisibility({ auto_records: true }),
      }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
    expect(doc).toContain("Servisa vēsture");
    expect(doc).toContain("Eļļas maiņa");
    expect(doc).toContain("102300");
  });

  it("renders Auto Records Eļļas maiņas intervāli in client PDF", () => {
    const autoRecords = {
      ...createDefaultSourceBlocks().auto_records,
      oilChangeIntervalNotes:
        "Fiksētas 3 eļļas maiņas. Intervāli starp tām ir 18 000-22 000 km. Tas pārsniedz ražotāja 15 000 km intervālu.",
      comments: "",
    };
    const doc = buildClientReportDocumentHtml({
      payload: minimalPayload({
        autoRecordsBlock: autoRecords,
        pdfVisibility: mergePdfVisibility({ auto_records: true }),
      }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
    expect(doc).toContain("Eļļas maiņas intervāli");
    expect(doc).toContain("18 000-22 000 km");
    // LAW 01.01.2027: nepierādīts ražotāja intervāls klienta PDF nenonāk.
    expect(doc).not.toContain("pārsniedz ražotāja 15 000 km");
  });

  it("builds an oil-interval table from dealer service works", () => {
    const autoRecords = {
      ...createDefaultSourceBlocks().auto_records,
      serviceWorks: [
        {
          date: "03.04.2016",
          odometer: "31400",
          location: "BMW Bonn",
          works: "Eļļas maiņa",
        },
        {
          date: "12.03.2018",
          odometer: "61200",
          location: "BMW Bonn",
          works: "Regulārā apkope: eļļas maiņa",
        },
      ],
      comments: "",
    };
    const doc = buildClientReportDocumentHtml({
      payload: minimalPayload({
        autoRecordsBlock: autoRecords,
        pdfVisibility: mergePdfVisibility({ auto_records: true }),
      }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
    expect(doc).toContain("pdf-oil-int__table");
    expect(doc).toContain("pdf-oil-int__cov");
    expect(doc).toContain("pdf-oil-int__kpis");
    expect(doc).toContain("pdf-oil-int__caution");
    expect(doc).toContain("Par apkopes datiem");
    expect(doc).not.toContain("Svarīgi par apkopes datiem");
    // Nils 01.12: piezīme vairs nav eļļas tabulas iekšā (tā ir zem dīlera komentāriem).
    expect(doc.indexOf('class="pdf-oil-int__caution"')).toBeGreaterThan(doc.indexOf("</table>", doc.indexOf('class="pdf-oil-int__table"')));
    expect(doc).not.toContain("pdf-oil-int__ring");
    expect(doc).toContain("fiksētas maiņas");
    expect(doc).toContain("vidējais intervāls");
    expect(doc).toContain("vidējais laiks");
    expect(doc).toContain("29 800 km");
    expect(doc).toContain("23 mēn.");
    expect(doc).toContain("<th>Intervāls</th><th>Periods</th>");
    expect(doc).toContain("Sākums");
    expect(doc).not.toContain("29 800 km, 23");
    expect(doc).toContain(".pdf-oil-int__kpi b{display:block");
    expect(doc).not.toContain("pdf-oil-int__note");
    expect(doc).not.toMatch(/Vidējie rādītāji rēķināti/i);
    expect(doc).not.toMatch(/Pēdējais solis.*īsāks par OEM/i);
  });

  it("«Par apkopes datiem» ir zem dīlera komentāriem (Nils 01.12)", () => {
    const autoRecords = {
      ...createDefaultSourceBlocks().auto_records,
      serviceWorks: [
        { date: "03.04.2016", odometer: "31400", location: "BMW Bonn", works: "Eļļas maiņa" },
        { date: "12.03.2018", odometer: "61200", location: "BMW Bonn", works: "Regulārā apkope: eļļas maiņa" },
      ],
      comments: "Dīlera komentārs PARBAUDE123.",
    };
    const doc = buildClientReportDocumentHtml({
      payload: minimalPayload({
        autoRecordsBlock: autoRecords,
        pdfVisibility: mergePdfVisibility({ auto_records: true }),
      }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
    const comment = doc.indexOf("PARBAUDE123");
    const note = doc.indexOf('class="pdf-oil-int__caution"');
    expect(comment).toBeGreaterThan(-1);
    expect(note).toBeGreaterThan(comment);
    expect(doc.match(/class="pdf-oil-int__caution"/g)?.length).toBe(1);
    expect(doc).toContain("pdf-oil-int__card");
  });

  it("counts Dzinēja eļļa from dealer works and original OneAuto timeline", () => {
    const autoRecords = {
      ...createDefaultSourceBlocks().auto_records,
      serviceWorks: [
        { date: "31.03.2026", odometer: "214259", location: "Forchheim", works: "Serviss" },
        { date: "27.03.2026", odometer: "214257", location: "Forchheim", works: "Dzinēja eļļa." },
        { date: "16.10.2023", odometer: "54338", location: "Forchheim", works: "Motoreļļa 0W-30 1000ml" },
      ],
      oneautoIngest: {
        ...emptyOneautoIngest(),
        ...createDefaultSourceBlocks().auto_records.oneautoIngest,
        serviceTimelineOriginal: [
          {
            date: "26.05.2023",
            odometer: "26335",
            place: "H. Wormser",
            works: "Engine oil.\nMicrofilter",
          },
        ],
      },
    };
    const doc = buildClientReportDocumentHtml({
      payload: minimalPayload({
        autoRecordsBlock: autoRecords,
        pdfVisibility: mergePdfVisibility({ auto_records: true }),
      }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
    expect(doc).toContain(">3</b><span>fiksētas maiņas");
    expect(doc).toContain("26.05.2023");
    expect(doc).toContain("27.03.2026");
    expect(doc).toContain("16.10.2023");
  });

  it("hides Auto Records oil-interval PDF when the operator turns the section off", () => {
    const autoRecords = {
      ...createDefaultSourceBlocks().auto_records,
      serviceWorks: [
        {
          date: "03.04.2016",
          odometer: "31400",
          location: "BMW Bonn",
          works: "Eļļas maiņa",
        },
        {
          date: "12.03.2018",
          odometer: "61200",
          location: "BMW Bonn",
          works: "Regulārā apkope: eļļas maiņa",
        },
      ],
      oilChangeIntervalNotes: "Ražotāja intervāls: 15 000 km / 12 mēn. Fiksētas 2 maiņas.",
      comments: "Dīlera komentārs paliek PDF.",
    };
    const doc = buildClientReportDocumentHtml({
      payload: minimalPayload({
        autoRecordsBlock: autoRecords,
        pdfVisibility: mergePdfVisibility({ auto_records: true, autoRecordsOilInterval: false }),
      }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
    expect(doc).not.toContain('<table class="pdf-oil-int__table"');
    expect(doc).not.toContain("fiksētas maiņas");
    expect(doc).not.toContain("Ražotāja intervāls: 15 000 km / 12 mēn");
    expect(doc).toContain("Dīlera komentārs paliek PDF.");
  });

  it("BEV (Nils 27.11): bez eļļas tabulas un bez eļļas maiņas rindkopas, apkopju intervāli paliek", () => {
    const autoRecords = {
      ...createDefaultSourceBlocks().auto_records,
      serviceWorks: [
        { date: "29.06.2021", odometer: "14", location: "BMW Rīga", works: "Apkope" },
        { date: "20.06.2024", odometer: "98671", location: "BMW Rīga", works: "Apkope, eļļas filtra pārbaude" },
      ],
      oilChangeIntervalNotes:
        "Ražotāja intervāls: nav piemērojams (elektroauto, HA0).<br><br><strong>Eļļas maiņas ieraksti</strong><br>Dīlera datos nav fiksēta neviena dzinēja eļļas maiņa.<br><br><strong>Regulāro apkopju intervāli</strong><br>Dīlera datubāzē kopumā fiksēti 2 ieraksti.",
      comments: "",
    };
    const doc = buildClientReportDocumentHtml({
      payload: minimalPayload({
        autoRecordsBlock: autoRecords,
        pdfVisibility: mergePdfVisibility({ auto_records: true }),
      }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
    expect(doc).not.toContain('<table class="pdf-oil-int__table"');
    expect(doc).not.toContain("Eļļas maiņas ieraksti");
    expect(doc).not.toContain("dzinēja eļļas maiņa");
    expect(doc).toContain("Ražotāja intervāls: nav piemērojams (elektroauto, HA0).");
    expect(doc).toContain("Dīlera datubāzē kopumā fiksēti 2 ieraksti.");
    expect(doc).toContain("Apkopju intervāli");
  });

  it("renders Auto Records service works table in client PDF", () => {
    const autoRecords = {
      ...createDefaultSourceBlocks().auto_records,
      serviceWorks: [
        {
          date: "01.06.2023",
          odometer: "26276",
          location: "",
          works: "Regulārā apkope: Eļļas maiņa",
        },
        {
          date: "01.12.2023",
          odometer: "47521",
          location: "Niederlassung Bonn BMW AG, Bonn",
          works: "Regulārā apkope: Salona gaisa filtra maiņa, Eļļas maiņa",
        },
      ],
      comments: "",
    };
    const doc = buildClientReportDocumentHtml({
      payload: minimalPayload({
        autoRecordsBlock: autoRecords,
        pdfVisibility: mergePdfVisibility({ auto_records: true }),
      }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
    expect(doc).toContain("Servisa un remontu vēsture");
    expect(doc).toContain("pdf-svc-visit");
    expect(doc).toContain("47 521 km");
    expect(doc).toContain("Salona gaisa filtra maiņa");
    expect(doc).toContain("Niederlassung Bonn BMW AG, Bonn");
    expect(doc).not.toContain("pdf-mileage-history-table--service");
    const serviceZone = doc.slice(doc.indexOf("Servisa un remontu vēsture"));
    const visits = serviceZone.slice(serviceZone.indexOf("pdf-svc-visit"));
    expect(visits.indexOf("01.12.2023")).toBeLessThan(visits.indexOf("01.06.2023"));
  });

  it("keeps service works inline and wraps long descriptions instead of clipping", () => {
    const autoRecords = {
      ...createDefaultSourceBlocks().auto_records,
      serviceWorks: [
        {
          date: "21.06.2018",
          odometer: "181383",
          location: "B&K Deutschland GmbH, Osnabrück",
          works: "Navigācijas karšu atjaunināšana (DVD Road Map Europe Professional)",
        },
      ],
      comments: "",
    };
    const doc = buildClientReportDocumentHtml({
      payload: minimalPayload({
        autoRecordsBlock: autoRecords,
        pdfVisibility: mergePdfVisibility({ auto_records: true }),
      }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
    const serviceZone = doc.slice(doc.indexOf("Servisa un remontu vēsture"));
    expect(serviceZone).toContain("Navigācijas karšu atjaunināšana (DVD Road Map Europe Professional)");
    expect(serviceZone).toContain("pdf-svc-work");
  });

  it("moves dealer names out of works into the Vieta column", () => {
    const autoRecords = {
      ...createDefaultSourceBlocks().auto_records,
      serviceWorks: [
        {
          date: "05.09.2019",
          odometer: "198833",
          location: "",
          works: "B&K Deutschland GmbH, Osnabrück: detalizēts darbu saraksts atskaitē nav pieejams",
        },
        {
          date: "12.04.2012",
          odometer: "80000",
          location: "",
          works:
            "BMW Mobiler Service Einsatzleitzentrale, München: detalizēts darbu saraksts atskaitē nav pieejams",
        },
      ],
      comments: "",
    };
    const doc = buildClientReportDocumentHtml({
      payload: minimalPayload({
        autoRecordsBlock: autoRecords,
        pdfVisibility: mergePdfVisibility({ auto_records: true }),
      }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
    expect(doc).toContain("B&amp;K Deutschland GmbH, Osnabrück");
    expect(doc).toContain("BMW Mobiler Service Einsatzleitzentrale, München");
    expect(doc).toContain("Detalizēts darbu saraksts atskaitē nav pieejams");
    expect(doc).not.toMatch(/pdf-svc-work[^>]*>B&amp;K Deutschland GmbH/);
    expect(doc).not.toMatch(/pdf-svc-work[^>]*>BMW Mobiler Service/);
  });

  it("dealer-only report prints official dealer data and omits other sources", () => {
    const csdd = emptyCsddFields();
    csdd.makeModel = "BMW 530d";
    const autoRecords = {
      ...createDefaultSourceBlocks().auto_records,
      serviceWorks: [
        {
          date: "01.12.2023",
          odometer: "47521",
          location: "Niederlassung Bonn BMW AG, Bonn",
          works: "Regulārā apkope: Eļļas maiņa",
        },
      ],
    };
    const doc = buildClientReportDocumentHtml({
      payload: minimalPayload({
        pdfReportKind: "dealer",
        csddForm: csdd,
        autoRecordsBlock: autoRecords,
        iriss: "Pilns kopsavilkums no visiem avotiem.",
        tehniskoRiskuAnalize: "Tehniskais risks no CSDD.",
        manualLtabBlock: {
          rows: [],
          comments: "LTAB komentārs nedrīkst parādīties.",
          certificate: { ...emptyLtabCertificate(), accidentCount: "2" },
        },
      }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
    expect(doc).not.toContain("PROVIN DĪLERIS");
    expect(doc).toContain("pdf-dealer-cover");
    expect(doc).toContain("BMW 530d");
    expect(doc).toContain("OFICIĀLĀ DĪLERA DATI");
    expect(doc).toContain("Niederlassung Bonn BMW AG, Bonn");
    expect(doc).not.toContain("TRANSPORTLĪDZEKĻA AUDITS");
    expect(doc).not.toContain(PDF_LIFECYCLE_TITLE);
    expect(doc).not.toContain("APPROVED BY IRISS");
    expect(doc).not.toContain("Pilns kopsavilkums no visiem avotiem.");
    expect(doc).not.toContain("LTAB komentārs nedrīkst parādīties.");
    // 09.12 (makets 4B): dīlera režģis lieto CSDD klasi .pdf-csddx-grid - CSDD SADAĻAS te nedrīkst būt.
    expect(doc.replace(/class="pdf-csddx-(?:grid pdf-dg[^"]*|gk|gv)"/g, "")).not.toContain('class="pdf-csdd');
  });

  it("business report keeps full content and only swaps the title", () => {
    const doc = buildClientReportDocumentHtml({
      payload: minimalPayload({
        pdfReportKind: "business",
        iriss: "Pilns kopsavilkums partnerim.",
      }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
    expect(doc).toContain("pdf-v1-hero--business");
    expect(doc).toContain(">Business<");
    expect(doc).toContain("Datu atskaite");
    expect(doc).toContain("Business Datu atskaite");
    expect(doc).not.toContain(">TRANSPORTLĪDZEKĻA AUDITS<");
    expect(doc).not.toContain(">PROVIN AUDITS<");
    expect(doc).not.toContain("PROVIN BUSINESS TRANSPORTLĪDZEKĻA AUDITS");
    expect(doc).not.toContain("APPROVED BY IRISS");
    expect(doc).toContain("Kopsavilkums");
    expect(doc).toContain("Pilns kopsavilkums partnerim.");
  });

  it("citi avoti subheads use manual label only, without CITI AVOTI prefix", () => {
    const p = {
      citiAvoti: {
        sections: [
          { ...emptyCitiAvotiSection(), label: "Mans avots", comments: "Teksts" },
        ],
      },
    } as ClientReportPayload;
    const vis = mergePdfVisibility({ citi_avoti: true, unifiedMileage: false, unifiedIncidents: false });
    const doc = buildClientReportDocumentHtml({
      payload: minimalPayload({
        citiAvoti: p.citiAvoti,
        pdfVisibility: vis,
      }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
    expect(doc).toContain("Mans avots");
    expect(doc).not.toContain("CITI AVOTI - Mans avots");
  });

  it("Kopā ir kategoriju summa, arī ja tā pārsniedz 9", () => {
    const vendor = (title: string): NonNullable<ClientReportPayload["manualVendorBlocks"]>[number] => ({
      title,
      mileageRows: [{ date: "01.01.2020", odometer: "1000", country: "LV" }],
      incidentRows: [],
      comments: "",
    });
    const csdd = emptyCsddFields();
    csdd.comments = "CSDD ir";
    const vis = mergePdfVisibility({
      csdd: true,
      autodna: true,
      carvertical: true,
      auto_records: true,
      cc_vin: true,
      traficom_fi: true,
      ltab: true,
      sludinajums: true,
      citi_avoti: true,
    });
    const doc = buildClientReportDocumentHtml({
      payload: minimalPayload({
        pdfVisibility: vis,
        csddForm: csdd,
        autoRecordsBlock: { ...emptyAutoRecordsBlock(), comments: "Dīleris" },
        ccVinBlock: { ...emptyCcVinBlock(), comments: "Izsole" },
        manualLtabBlock: { rows: [], comments: "LTAB", certificate: undefined },
        tirgusForm: { ...emptyTirgusFields(), comments: "Sludinājums" },
        citiAvoti: {
          sections: [
            {
              ...emptyCitiAvotiSection(),
              comments: "Viens",
              rawUnprocessedData: "Divi",
              serviceHistory: [{ date: "01.01.2020", odometer: "5000", country: "LV" }],
            },
          ],
        },
        manualVendorBlocks: [
          vendor(SOURCE_BLOCK_LABELS.autodna),
          vendor(SOURCE_BLOCK_LABELS.carvertical),
          vendor(SOURCE_BLOCK_LABELS.traficom_fi),
        ],
      }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
    const wrap = doc.match(/<p class="pdf-top6__tot">[\s\S]*?<\/p>/)?.[0] ?? "";
    // CSDD skaitās vienreiz - publiskajās datubāzēs (agrāk arī maksas rindā).
    expect(wrap).toContain("Maksas vēstures atskaites <b>5</b>");
    expect(wrap).toContain("Publiskas Eiropas datubāzes <b>3</b>");
    expect(wrap).toContain("Citi avoti <b>3</b>");
    expect(wrap).toContain("Kopā <b>11</b>");
  });

  it("lists each Citi avoti section by title only under Kas tika pārbaudīts", () => {
    const vis = mergePdfVisibility({
      citi_avoti: true,
      csdd: false,
      autodna: false,
      carvertical: false,
      auto_records: false,
      cc_vin: false,
      ltab: false,
      sludinajums: false,
    });
    const doc = buildClientReportDocumentHtml({
      payload: minimalPayload({
        pdfVisibility: vis,
        citiAvoti: {
          sections: [
            {
              ...emptyCitiAvotiSection(),
              label: "CarFax",
              comments: "ASV vēsture",
              serviceHistory: [{ date: "01.01.2020", odometer: "5000", country: "US" }],
            },
            {
              ...emptyCitiAvotiSection(),
              label: "CEBIA",
              comments: "Čehijas reģistrs",
              incidents: [{ csngDate: "01.06.2021", lossAmount: "1200", incidentNo: "CZ" }],
            },
            emptyCitiAvotiSection(),
          ],
        },
      }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
    const wrap = doc.match(/<div class="pdf-top6__src">[\s\S]*?<\/section>/)?.[0] ?? "";
    const tot = wrap.match(/<p class="pdf-top6__tot">[\s\S]*?<\/p>/)?.[0] ?? "";
    expect(tot).toContain("Citi avoti <b>4</b>");
    expect(tot).not.toContain("CarFax");
    expect(tot).not.toContain("CEBIA");
    expect(tot).toContain("Kopā <b>4</b>");
    expect(wrap).toContain(">CarFax<");
    expect(wrap).toContain(">CEBIA<");
    expect(wrap).toContain("pdf-top6-src");
  });

  it("PDF footer is a document colophon without website marketing or issuer personal data", () => {
    const doc = buildClientReportDocumentHtml({
      payload: minimalPayload(),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
    expect(doc).toContain("Atruna");
    expect(doc).toContain("Konfidencialitāte");
    expect(doc).toContain("digitāls datu apkopojums");
    expect(doc).toContain("kategoriski aizliegts pavairot");
    expect(doc).toContain("PROVIN AUDITS");
    expect(doc).toContain("VIN WVWZZZ1JZXW000001");
    expect(doc).toContain('class="pdf-doc-footer"');
    expect(doc).not.toContain("pdf-doc-footer__issuer");
    expect(doc).not.toContain("pdf-doc-footer__accent");
    expect(doc).not.toContain(" ·  provin.lv");
    expect(doc).toContain("pdf-doc-footer__logo");
    expect(doc).toContain('aria-label="PROVIN.LV"');
    expect(doc).not.toContain("SVARĪGA INFORMĀCIJA");
    expect(doc).not.toContain("Standarta vēstures atskaites");
    expect(doc).not.toContain("Lietošanas noteikumi");
    expect(doc).not.toContain("Personas datu apstrāde");
    expect(doc).not.toContain("Nils Valainis");
    expect(doc).not.toContain("091187");
    expect(doc).not.toContain("Jana iela");
    expect(doc).not.toContain("getCompanyLegal");
  });

  it("listing-history archive photos keep all 68 unique scenes in Sludinājuma vēsture", () => {
    const ids = Array.from({ length: 68 }, (_, i) => `sbp_ph_${i.toString(16).padStart(24, "0")}`);
    const dataUrls = new Map(ids.map((id) => [id, `data:image/jpeg;base64,${id.slice(-8)}`] as const));
    const doc = buildClientReportDocumentHtml({
      payload: minimalPayload({
        tirgusForm: {
          ...emptyTirgusFields(),
          comments: "Arhīva fotogrāfijas",
          photoGroups: [
            { id: "sbp_phg_000000000000000000000001", title: "CarVertical 01.2022", photos: ids.slice(0, 29).map((id) => ({ id })) },
            { id: "sbp_phg_000000000000000000000002", title: "AutoDNA 03.01.2022", photos: ids.slice(29, 62).map((id) => ({ id })) },
            { id: "sbp_phg_000000000000000000000003", title: "AutoDNA 05.01.2022", photos: ids.slice(62).map((id) => ({ id })) },
          ],
          photos: ids.map((id) => ({ id })),
        },
        pdfVisibility: mergePdfVisibility({ sludinajums: true }),
      }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
      sourceBlockPhotoDataUrls: dataUrls,
    });
    expect(doc).toContain("pdf-listing-history-frame");
    expect(doc).toContain("Sludinājuma vēsture");
    expect(doc).toContain("CarVertical 01.2022");
    expect(doc).toContain("AutoDNA 03.01.2022");
    expect(doc).toContain("AutoDNA 05.01.2022");
    expect((doc.match(/class="pdf-listing-photo-img"/g) ?? []).length).toBe(68);
  });

  it("listing analysis photos render in two-column grid under Fotogrāfiju analīze", () => {
    const dataUrls = new Map<string, string>([
      ["la_ph_aabbccddeeff001122334455", "data:image/jpeg;base64,/9j/4AAQ"],
      ["la_ph_112233445566778899aabbcc", "data:image/jpeg;base64,/9j/4AAQ"],
    ]);
    const doc = buildClientReportDocumentHtml({
      payload: minimalPayload({
        listingAnalysis: {
          ...createDefaultSourceBlocks().listing_analysis,
          photoAnalysis: "<p><strong>Rūsa</strong> uz sliežu.</p>",
          photoGroups: [
            {
              id: "la_phg_aabbccddeeff001122334455",
              title: "2024-06-12 - ss.com",
              photos: [{ id: "la_ph_aabbccddeeff001122334455" }, { id: "la_ph_112233445566778899aabbcc" }],
            },
          ],
          photos: [{ id: "la_ph_aabbccddeeff001122334455" }, { id: "la_ph_112233445566778899aabbcc" }],
        },
        pdfVisibility: mergePdfVisibility({ sludinajums: true }),
      }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
      listingAnalysisPhotoDataUrls: dataUrls,
    });
    expect(doc).toContain("Fotogrāfiju analīze");
    expect(doc).toContain("pdf-listing-photo-grid");
    expect(doc).toContain("pdf-subhead--photo");
    expect(doc).toMatch(/\.pdf-listing-photo-group\{[^}]*margin:0 0 22px/);
    expect(doc).toMatch(/\.pdf-subhead--photo\{[^}]*text-transform:none/);
    expect(doc).toContain("2024-06-12 - ss.com");
    expect(doc).toContain("Rūsa");
    expect((doc.match(/class="pdf-listing-photo-img"/g) ?? []).length).toBe(2);
  });

  it("uses the listing cover photo once, as the page 1 photo", () => {
    const id = "la_ph_aabbccddeeff001122334455";
    const src = "data:image/jpeg;base64,/9j/cover";
    const doc = buildClientReportDocumentHtml({
      payload: minimalPayload({
        listingAnalysis: {
          ...createDefaultSourceBlocks().listing_analysis,
          coverPhoto: { id },
        },
      }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
      listingAnalysisPhotoDataUrls: new Map([[id, src]]),
    });
    // 24.11 (makets 6a): sludinājuma titulbilde ir 1. lapas augšdaļas foto, otrreiz zem tās netiek likta.
    expect(doc).toContain(`<div class="pdf-top6__ph"><img src="${src}"`);
    expect((doc.match(/data:image\/jpeg;base64,\/9j\/cover/g) ?? []).length).toBe(1);
    expect(doc).not.toContain('class="pdf-cover-photo"');
    expect(doc).toContain("Sludinājuma foto");
    expect(doc).not.toContain('class="pdf-listing-photo-grid"');
    expect(doc).toMatch(/\.pdf-cover-photo\{[^}]*background:#fff/);
    expect(doc).toMatch(/\.pdf-cover-photo__img\{[^}]*background:#fff/);
  });

  it("a single source photo prints full width, not a two-column pair", () => {
    const dataUrls = new Map<string, string>([
      ["la_ph_aabbccddeeff001122334455", "data:image/jpeg;base64,/9j/4AAQ"],
    ]);
    const doc = buildClientReportDocumentHtml({
      payload: minimalPayload({
        listingAnalysis: {
          ...createDefaultSourceBlocks().listing_analysis,
          photoGroups: [
            {
              id: "la_phg_aabbccddeeff001122334455",
              title: "Viena bilde",
              photos: [{ id: "la_ph_aabbccddeeff001122334455" }],
            },
          ],
          photos: [{ id: "la_ph_aabbccddeeff001122334455" }],
        },
        pdfVisibility: mergePdfVisibility({ sludinajums: true }),
      }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
      listingAnalysisPhotoDataUrls: dataUrls,
    });
    expect(doc).toContain("pdf-listing-photo-grid--full");
    expect((doc.match(/class="pdf-listing-photo-img"/g) ?? []).length).toBe(1);
  });

  it("a one-photo listing group stays full width even when another group has a pair", () => {
    const dataUrls = new Map<string, string>([
      ["la_ph_aabbccddeeff001122334455", "data:image/jpeg;base64,/9j/4AAQ"],
      ["la_ph_112233445566778899aabbcc", "data:image/jpeg;base64,/9j/4AAQ"],
      ["la_ph_aabbccddeeff998877665544", "data:image/jpeg;base64,/9j/4AAQ"],
    ]);
    const doc = buildClientReportDocumentHtml({
      payload: minimalPayload({
        listingAnalysis: {
          ...createDefaultSourceBlocks().listing_analysis,
          photoGroups: [
            {
              id: "la_phg_aabbccddeeff001122334455",
              title: "Viena",
              photos: [{ id: "la_ph_aabbccddeeff001122334455" }],
            },
            {
              id: "la_phg_112233445566778899aabbcc",
              title: "Pāris",
              photos: [
                { id: "la_ph_112233445566778899aabbcc" },
                { id: "la_ph_aabbccddeeff998877665544" },
              ],
            },
          ],
          photos: [
            { id: "la_ph_aabbccddeeff001122334455" },
            { id: "la_ph_112233445566778899aabbcc" },
            { id: "la_ph_aabbccddeeff998877665544" },
          ],
        },
        pdfVisibility: mergePdfVisibility({ sludinajums: true }),
      }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
      listingAnalysisPhotoDataUrls: dataUrls,
    });
    expect(doc).toContain('class="pdf-listing-photo-grid pdf-listing-photo-grid--full"');
    expect(doc).toContain('class="pdf-listing-photo-grid">');
    expect((doc.match(/class="pdf-listing-photo-img"/g) ?? []).length).toBe(3);
  });

  it("auto records photos print as a numbered two-column appendix", () => {
    const dataUrls = new Map<string, string>([
      ["ar_ph_aabbccddeeff001122334455", "data:image/jpeg;base64,/9j/4AAQ"],
      ["ar_ph_112233445566778899aabbcc", "data:image/jpeg;base64,/9j/4AAQ"],
      ["ar_ph_aabbccddeeff998877665544", "data:image/jpeg;base64,/9j/4AAQ"],
    ]);
    const doc = buildClientReportDocumentHtml({
      payload: minimalPayload({
        autoRecordsBlock: {
          ...createDefaultSourceBlocks().auto_records,
          photoGroups: [
            {
              id: "ar_phg_aabbccddeeff001122334455",
              title: "Dīlera foto",
              photos: [
                { id: "ar_ph_aabbccddeeff001122334455" },
                { id: "ar_ph_112233445566778899aabbcc" },
                { id: "ar_ph_aabbccddeeff998877665544" },
              ],
            },
          ],
          photos: [
            { id: "ar_ph_aabbccddeeff001122334455" },
            { id: "ar_ph_112233445566778899aabbcc" },
            { id: "ar_ph_aabbccddeeff998877665544" },
          ],
        },
        pdfVisibility: mergePdfVisibility({ auto_records: true }),
      }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
      autoRecordsPhotoDataUrls: dataUrls,
    });
    expect(doc).toContain("Fotogrāfiju pielikums");
    expect(doc).toContain("pdf-listing-photo-grid--appendix");
    expect(doc).toMatch(/\.pdf-listing-photo-grid--appendix\{[^}]*grid-template-columns:1fr 1fr/);
    expect(doc).toContain("pdf-listing-photo-cap");
    expect(doc).toContain(">01</figcaption>");
    expect(doc).toContain(">03</figcaption>");
    expect((doc.match(/class="pdf-listing-photo-img"/g) ?? []).length).toBe(3);
  });

  it("outvin vehicle info uses two kv columns like CSDD", () => {
    const report = emptyOutvinDealerReport();
    report.vehicleInfo.vinCode = "WVWZZZ";
    report.vehicleInfo.model = "Golf";
    const html = buildOutvinDealerReportPdfInnerHtml(report);
    expect(html).toContain("pdf-dealer-vehicle-kv");
    // 09.12 makets 4B: CSDD tipa datu režģis
    expect(html).toContain("pdf-csddx-grid pdf-dg");
    expect(html).toContain('class="pdf-csddx-gk"');
    expect(html).not.toContain("mirror-table--outvin-vehicle");
    expect(html).not.toContain("pdf-outvin-equipment-grid");
  });

  it("outvin equipment prints as a list row (variants A, 03.12) without a dash between code and text", () => {
    const report = emptyOutvinDealerReport();
    report.equipment = [{ code: "S403A", description: "Panorāmas stikla jumts" }];
    const html = buildOutvinDealerReportPdfInnerHtml(report);
    expect(html).toContain("pdf-eqx-li");
    expect(html).toContain("S403A");
    expect(html).toContain("Panorāmas stikla jumts");
    expect(html).not.toContain("\u2014");
    expect(html).not.toContain("\u2013");
  });

  it("dealer PDF places Aprīkojums below the dealer comment", () => {
    const autoRecords = {
      ...createDefaultSourceBlocks().auto_records,
      outvinReport: {
        ...emptyOutvinDealerReport(),
        vehicleInfo: {
          ...emptyOutvinDealerReport().vehicleInfo,
          vinCode: "WBY31AW04NFN09888",
          model: "i4",
        },
        accidentCheck: "Nav ierakstu.",
        stolenCheck: "Nav ierakstu.",
        equipment: [{ code: "S403A", description: "Panorāmas stikla jumts" }],
      },
      serviceWorks: [
        {
          date: "12.04.2019",
          odometer: "48210",
          location: "BMW AG",
          works: "Eļļas maiņa",
        },
      ],
      comments: "<p>Dīlera komentārs klientam.</p>",
    };
    const doc = buildClientReportDocumentHtml({
      payload: minimalPayload({
        pdfReportKind: "dealer",
        autoRecordsBlock: autoRecords,
      }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
    const commentIdx = doc.indexOf("Dīlera komentārs klientam");
    const equipIdx = doc.indexOf("Aprīkojums");
    expect(commentIdx).toBeGreaterThan(-1);
    expect(equipIdx).toBeGreaterThan(commentIdx);
    expect(doc).toContain("S403A");
    expect(doc).toContain("Panorāmas stikla jumts");
    expect(doc).not.toContain("Negadījumu pārbaude");
    expect(doc).not.toContain("Zagto transportlīdzekļu datubāze");
  });

  it("hides dealer equipment when the operator turns the section off", () => {
    const autoRecords = {
      ...createDefaultSourceBlocks().auto_records,
      outvinReport: {
        ...emptyOutvinDealerReport(),
        vehicleInfo: {
          ...emptyOutvinDealerReport().vehicleInfo,
          vinCode: "WBY31AW04NFN09888",
          model: "i4",
        },
        equipment: [{ code: "S403A", description: "Panorāmas stikla jumts" }],
      },
      comments: "<p>Dīlera komentārs klientam.</p>",
    };
    const doc = buildClientReportDocumentHtml({
      payload: minimalPayload({
        autoRecordsBlock: autoRecords,
        pdfVisibility: mergePdfVisibility({ auto_records: true, autoRecordsEquipment: false }),
      }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
    expect(doc).toContain("Dīlera komentārs klientam");
    expect(doc).not.toContain("S403A");
    expect(doc).not.toContain("Panorāmas stikla jumts");
    expect(doc).not.toContain("Aprīkojums");
  });

  it("prints unnumbered expert sections without an Approved by IRISS wrapper", () => {
    const doc = buildClientReportDocumentHtml({
      payload: minimalPayload({
        tehniskoRiskuAnalize: "<p>Tech risks body</p>",
        apskatesPlāns: "<p>Inspection body</p>",
        iriss: "<p>Summary body</p>",
      }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
    expect(doc).not.toContain("APPROVED BY IRISS");
    expect(doc).not.toContain("1. Tehnisko risku analīze");
    expect(doc).not.toContain("2. Ieteikumi klātienes apskatei");
    expect(doc).not.toContain("3. Kopsavilkums");
    const iTech = doc.indexOf("Risku analīze");
    const iInsp = doc.indexOf("Ieteikumi klātienes apskatei");
    const iSum = doc.indexOf(">Kopsavilkums<");
    expect(iTech).toBeGreaterThan(-1);
    expect(iInsp).toBeGreaterThan(iTech);
    expect(iSum).toBeGreaterThan(iInsp);
    expect(doc).toContain("Tech risks body");
    expect(doc).toContain("pdf-expert-section");
  });

  it("omits individual expert subsections when their PDF toggle is off", () => {
    const doc = buildClientReportDocumentHtml({
      payload: minimalPayload({
        tehniskoRiskuAnalize: "<p>Tech risks body</p>",
        apskatesPlāns: "<p>Inspection body</p>",
        iriss: "<p>Summary body</p>",
        pdfVisibility: mergePdfVisibility({
          irissTechnicalRisks: false,
          irissInspection: true,
          irissSummary: false,
        }),
      }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
    expect(doc).not.toContain("Risku analīze");
    expect(doc).not.toContain("Tech risks body");
    expect(doc).toContain("Ieteikumi klātienes apskatei");
    expect(doc).toContain("Inspection body");
    expect(doc).not.toContain(">Kopsavilkums<");
    expect(doc).not.toContain("Summary body");
  });

  it("omits mileage and incidents summary comments when their PDF toggles are off", () => {
    const csdd = emptyCsddFields();
    csdd.mileageHistory.push({ date: "2020-06-01", odometer: "120000", country: "LV" });
    const photoId = "inc_ph_aabbccddeeff001122334455";
    const doc = buildClientReportDocumentHtml({
      payload: minimalPayload({
        csddForm: csdd,
        mileageComment: "Nobraukuma komentārs slēpts",
        internalComment: "Negadījumu kopsavilkums slēpts",
        incidentPhotos: [{ id: photoId }],
        incidentPhotoGroups: [{ id: "inc_phg_aabbccddeeff001122334455", title: "", photos: [{ id: photoId }] }],
        manualVendorBlocks: [
          {
            title: "AutoDNA",
            mileageRows: [],
            incidentRows: [{ csngDate: "2021-06-01", lossAmount: "1200", incidentNo: "LV" }],
            comments: "",
            pdfChecklist: { incidents: false, mileageHistory: false, mileageLine: false },
          },
        ],
        pdfVisibility: mergePdfVisibility({
          mileageComment: false,
          incidentsSummary: false,
          incidentPhotos: false,
        }),
      }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
      incidentPhotoDataUrls: new Map([[photoId, "data:image/jpeg;base64,/9j/4AAQ"]]),
    });
    expect(doc).toContain("NOBRAUKUMA VĒSTURE");
    expect(doc).not.toContain("Nobraukuma komentārs slēpts");
    expect(doc).toContain("BOJĀJUMU VĒSTURE");
    expect(doc).not.toContain("BOJĀJUMU VĒSTURES KOPSAVILKUMS");
    expect(doc).not.toContain("Negadījumu kopsavilkums slēpts");
    expect(doc).not.toContain('class="pdf-incident-photos"');
  });

  it("prints car.info owners, status and notes in the source PDF section", () => {
    const doc = buildClientReportDocumentHtml({
      payload: minimalPayload({
        manualVendorBlocks: [
          {
            title: SOURCE_BLOCK_LABELS.carinfo,
            mileageRows: [{ date: "09.06.2023", odometer: "298540", country: "Zviedrija" }],
            incidentRows: [],
            comments: "",
            ownersSummary: "6 īpašnieki",
            statusRecords: "Satiksmē: nē\nKrāsa: melna, metālika",
            autoNotes: "Eksportēts no Zviedrijas (11.10.2023).",
          },
        ],
      }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
    expect(doc).toContain(SOURCE_BLOCK_LABELS.carinfo);
    expect(doc).toContain("pdf-csddx-grid pdf-dg");
    expect(doc).toContain("Transportlīdzekļa informācija");
    expect(doc).toContain('<span class="pdf-csddx-gk">Satiksmē</span><span class="pdf-csddx-gv">Nē</span>');
    expect(doc).toContain("Eksportēts no Zviedrijas");
    expect(doc).toContain("Zviedrijā 6");
    expect(doc).not.toContain("6 īpašnieki");
    expect(doc).not.toContain("<p class=\"pdf-subhead pdf-subhead--flush\">Statuss</p>");
    expect(doc).not.toContain("⚠");
    expect(doc).not.toContain("RED FLAG");
  });

  it("prints tjekbil owners, status and notes in the source PDF section", () => {
    const doc = buildClientReportDocumentHtml({
      payload: minimalPayload({
        manualVendorBlocks: [
          {
            title: SOURCE_BLOCK_LABELS.tjekbil,
            mileageRows: [{ date: "19.09.2024", odometer: "106869", country: "Dānija" }],
            incidentRows: [],
            comments: "",
            ownersSummary: "2 īpašnieki (pēc OCTA polišu maiņām)",
            statusRecords: "Izmantošanas veids: TAKSOMETRS",
            autoNotes: "Īpašais statuss: TAKSOMETRS.",
          },
        ],
      }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
    expect(doc).toContain(SOURCE_BLOCK_LABELS.tjekbil);
    expect(doc).toContain("pdf-csddx-grid pdf-dg");
    expect(doc).toContain("Transportlīdzekļa informācija");
    expect(doc).toContain('<span class="pdf-csddx-gk">Īpašnieku skaits</span><span class="pdf-csddx-gv">2</span>');
    expect(doc).toContain("TAKSOMETRS");
    expect(doc).not.toContain("<p class=\"pdf-subhead pdf-subhead--flush\">Statuss</p>");
    expect(doc).not.toContain("⚠");
  });

  it("prints Somijas reģistra faktus vienā kolonnā, ne divās", () => {
    const doc = buildClientReportDocumentHtml({
      payload: minimalPayload({
        manualVendorBlocks: [
          {
            title: SOURCE_BLOCK_LABELS.traficom_fi,
            mileageRows: [],
            incidentRows: [],
            comments: "",
            ownersSummary: "Īpašnieku skaits Somijā: 3",
            statusRecords: [
              "Reģistrācijas statuss: noņemts no reģistra bojājuma dēļ",
              "Nākamā apskate: 12.2026",
              "Izmantošanas veids: privāti",
              "Apdrošināšana: spēkā",
            ].join("\n"),
            autoNotes: "Noņemts no reģistra bojājuma dēļ (12.12.2024).",
          },
        ],
      }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
    const fiStart = doc.indexOf(SOURCE_BLOCK_LABELS.traficom_fi);
    expect(fiStart).toBeGreaterThan(-1);
    const fiChunk = doc.slice(fiStart, fiStart + 2500);
    expect(fiChunk).toContain("pdf-v1-kv");
    expect(fiChunk).toContain("Transportlīdzekļa informācija");
    expect(fiChunk).toContain("Īpašnieku skaits Somijā");
    expect(fiChunk).not.toContain("pdf-v1-kv-pair");
  });
});

describe("buildClientReportDocumentHtml lang (multi-language export)", () => {
  it("keeps Latvian output identical when lang is omitted or lv", () => {
    const args = {
      payload: minimalPayload({ tehniskoRiskuAnalize: "Auto ir bijis vieglā negadījumā." }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    };
    const noLang = buildClientReportDocumentHtml(args);
    const explicitLv = buildClientReportDocumentHtml({ ...args, lang: "lv" as const });
    expect(noLang).toBe(explicitLv);
    expect(noLang).toContain('<html lang="lv"');
    expect(noLang).toContain("Risku analīze");
  });

  it("translates the static IRISS section headings to English and swaps the html lang attribute", () => {
    const doc = buildClientReportDocumentHtml({
      payload: minimalPayload({
        tehniskoRiskuAnalize: "Auto ir bijis vieglā negadījumā.",
        apskatesPlāns: "Pārbaudīt krāsas biezumu.",
        iriss: "Auto kopumā ir labā stāvoklī.",
      }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
      lang: "en",
    });
    expect(doc).toContain('<html lang="en"');
    expect(doc).toContain("Risk analysis");
    expect(doc).toContain("In-person inspection recommendations");
    expect(doc).toContain("Summary");
    expect(doc).not.toContain("Risku analīze");
    expect(doc).not.toContain("APPROVED BY IRISS");
  });

  it("translates the static section headings to Russian", () => {
    const doc = buildClientReportDocumentHtml({
      payload: minimalPayload({ tehniskoRiskuAnalize: "Auto ir bijis vieglā negadījumā." }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
      lang: "ru",
    });
    expect(doc).toContain('<html lang="ru"');
    expect(doc).toContain("Анализ рисков");
  });

  it("translates the static section headings to German", () => {
    const doc = buildClientReportDocumentHtml({
      payload: minimalPayload({ tehniskoRiskuAnalize: "Auto ir bijis vieglā negadījumā." }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
      lang: "de",
    });
    expect(doc).toContain('<html lang="de"');
    expect(doc).toContain("Risikoanalyse");
  });

  it("does not translate the dynamic ✨ comment text by itself - caller must translate the payload first", () => {
    const doc = buildClientReportDocumentHtml({
      payload: minimalPayload({ tehniskoRiskuAnalize: "Auto ir bijis vieglā negadījumā." }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
      lang: "en",
    });
    // Statiskais virsraksts ir tulkots, bet operatora/AI tekstu build funkcija pati netulko.
    expect(doc).toContain("Risk analysis");
    expect(doc).toContain("Auto ir bijis vieglā negadījumā.");
  });
});

describe("K1: dzēsta bilde nenonāk PDF", () => {
  it("PDF ņem tikai grupās esošās bildes — dzēstais id (kapakmenis) netiek drukāts, pat ja fails glabātuvē palicis", async () => {
    const { stripDeletedPhotos } = await import("@/lib/admin-photo-tombstones");
    const keep = "la_ph_aabbccddeeff001122334455";
    const gone = "la_ph_112233445566778899aabbcc";
    const block = stripDeletedPhotos(
      {
        ...createDefaultSourceBlocks().listing_analysis,
        photoGroups: [{ id: "la_phg_aabbccddeeff001122334455", title: "G", photos: [{ id: keep }, { id: gone }] }],
        photos: [{ id: keep }, { id: gone }],
      },
      new Set([gone]),
    );
    const dataUrls = new Map([
      [keep, "data:image/jpeg;base64,/9j/KEEP"],
      [gone, "data:image/jpeg;base64,/9j/GONE"],
    ]);
    const doc = buildClientReportDocumentHtml({
      payload: minimalPayload({ listingAnalysis: block, pdfVisibility: mergePdfVisibility({ sludinajums: true }) }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
      listingAnalysisPhotoDataUrls: dataUrls,
    });
    expect((doc.match(/class="pdf-listing-photo-img"/g) ?? []).length).toBe(1);
    expect(doc).toContain("/9j/KEEP");
    expect(doc).not.toContain("/9j/GONE");
  });
});

describe("PDF v4 client report", () => {
  it("uses A4 print margins, running header/footer, and page numbers on the right only", () => {
    const html = buildClientReportDocumentHtml({
      payload: minimalPayload({
        vin: "WBAPX51060CU90025",
        customerName: "Jānis Bērziņš",
        csddForm: { ...emptyCsddFields(), makeModel: "BMW 525d" },
      }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV", { day: "2-digit", month: "2-digit", year: "numeric" }),
      formatBytes: () => "0 B",
    });
    expect(html).toContain("margin:16mm 12mm 18mm 12mm");
    expect(html).toContain("PROVIN.LV · BMW 525d · VIN WBAPX51060CU90025");
    expect(html).toContain("Sagatavots klientam: Jānis B.");
    expect(html).toContain('@bottom-center{content:none;}');
    expect(html).toContain('content:"Lapa " counter(page) " / " counter(pages)');
    expect(html).not.toMatch(/@media print\{[\s\S]*@page\{margin:0/);
  });

  it("hides order email, phone and payment status", () => {
    const html = buildClientReportDocumentHtml({
      payload: minimalPayload({
        customerName: "Jānis Bērziņš",
        customerEmail: "janis@example.com",
        customerPhone: "20000000",
        paymentStatus: "unpaid",
        notes: "Klienta piezīme",
      }),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
    expect(html).toContain("PASŪTĪJUMA DATI");
    expect(html).toContain("Jānis Bērziņš");
    expect(html).not.toContain("janis@example.com");
    expect(html).not.toContain("20000000");
    expect(html).not.toContain("unpaid");
    expect(html).not.toContain("<td>E-pasts</td>");
    expect(html).not.toContain("<td>Tālrunis</td>");
    expect(html).not.toContain("<td>Statuss</td>");
  });

  it("keeps data-source logos and comment heading spacing", () => {
    const html = buildClientReportDocumentHtml({
      payload: minimalPayload({
        manualVendorBlocks: [
          {
            title: SOURCE_BLOCK_LABELS.autodna,
            mileageRows: [{ date: "2020-07-01", odometer: "120000", country: "DE" }],
            incidentRows: [],
            comments: "<p><strong>Nobraukums</strong><br />Līkne ir korekta.</p>",
          },
          {
            title: SOURCE_BLOCK_LABELS.carvertical,
            mileageRows: [],
            incidentRows: [],
            comments: "CarVertical komentārs",
          },
        ],
        csddForm: { ...emptyCsddFields(), makeModel: "BMW 525d", registrationStatus: "Reģistrēts" },
        manualLtabBlock: { rows: [], comments: "", certificate: { ...emptyLtabCertificate(), accidentCount: "1" } },
      } as Partial<ClientReportPayload>),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
    expect(html).toContain(PDF_HERO_BRAND_LOGO_DATA_URI.autodna);
    expect(html).toContain(PDF_HERO_BRAND_LOGO_DATA_URI.carvertical);
    expect(html).toContain(PDF_SOURCE_LOGO_DATA_URI.csdd);
    expect(html).toContain(PDF_SOURCE_LOGO_DATA_URI.ltab);
    expect(html).toContain("pdf-cmt-h");
    expect(html).toContain("pdf-cmt-p");
    expect(html).toMatch(/\.pdf-cmt-p \+ \.pdf-cmt-p\{[\s\S]*margin-top:var\(--pdf-gap-block\)/);
    expect(html).toContain(".pdf-src-zone--csdd .pdf-v1-kv-pair .pdf-v1-kv td:first-child{width:52%");
    expect(html).toContain(".pdf-incident-card__car .pdf-dmg-sil{width:50px;}");
    // 03.12 (Nils): kartītēm nav kreisās malas krāsu joslu.
    expect(html).not.toContain("border-left:3px solid #F87171");
    expect(html).toContain("120 000");
    expect(html).toContain(">Īpašnieki<");
    expect(html).toContain("Skaits nav fiksēts");
    expect(html).not.toContain("km nav");
  });
});
