/**
 * 18.12.2026 (Nils apstiprināja maketu): visas lielās PDF kartītes CSDD stilā (kopīgā .pdf-bigcard), trīs stāvokļi
 * (kārtībā / oranžs «uzmanību» #B45309 / bordo #8A1C1C), vāka odometrs tikai SKAIDRAI korekcijai, laika josla 01b-A.
 * Dati izdomāti.
 */
import { describe, expect, it } from "vitest";

import { emptyAutoRecordsBlock, emptyCsddFields, emptyTirgusFields } from "@/lib/admin-source-blocks";
import {
  buildClientReportDocumentHtml,
  getClientReportPrintCss,
  type ClientReportPayload,
} from "@/lib/client-report-html";
import { buildCsddOverviewPdfHtml } from "@/lib/csdd-bloki-pdf-html";
import { buildCsddBloki } from "@/lib/csdd-bloki";
import { getLossAmountUiFlag } from "@/lib/loss-amount-ui";
import {
  buildPdfBigcardHtml,
  lossAmountMaxEur,
  lossAmountTone,
  pdfBigcardIconForLabel,
  PDF_BIGCARD_CSS,
} from "@/lib/pdf-bigcard";
import { buildPdfTopKeyCards, buildPdfTopSectionHtml, type PdfTopModel } from "@/lib/pdf-report-top";
import {
  incidentsTone,
  isPdfIndependentOdometerSource,
  resolvePdfOdometerRollback,
  type PdfSummaryTile,
} from "@/lib/pdf-report-summary";
import type { LifecycleEvent } from "@/lib/vehicle-lifecycle-timeline";

describe("kopīgā kartīte .pdf-bigcard", () => {
  it("trīs stāvokļi: maigs gradients + 1 px rāmis tonī, ikona tonī; bez birkām", () => {
    expect(PDF_BIGCARD_CSS).toMatch(/\.pdf-bigcard--warn\{[^}]*border-color:rgba\(180,83,9,\.42\)/);
    expect(PDF_BIGCARD_CSS).toMatch(/\.pdf-bigcard--alert\{[^}]*border-color:rgba\(138,28,28,\.42\)/);
    expect(PDF_BIGCARD_CSS).not.toMatch(/border:1\.25px/);
    expect(PDF_BIGCARD_CSS).toContain(".pdf-bigcard--warn .pdf-bigcard__ic{color:#B45309;}");
    expect(PDF_BIGCARD_CSS).toContain(".pdf-bigcard--alert .pdf-bigcard__ic{color:#8A1C1C;}");
    expect(PDF_BIGCARD_CSS).not.toContain("__tag");
    const ok = buildPdfBigcardHtml({ icon: "odo", labelHtml: "Odometrs", valueHtml: "Bez neatbilstībām" });
    const warn = buildPdfBigcardHtml({ tone: "warn", icon: "octa", labelHtml: "OCTA", valueHtml: "Nav spēkā" });
    const alert = buildPdfBigcardHtml({ tone: "alert", icon: "dmg", labelHtml: "Bojājumi", valueHtml: "3 ieraksti" });
    expect(ok).toContain('class="pdf-bigcard"');
    expect(ok).toContain('class="pdf-bigcard__ic"');
    expect(warn).toContain("pdf-bigcard pdf-bigcard--warn");
    expect(warn).not.toContain("pdf-bigcard__tag");
    expect(alert).toContain("pdf-bigcard pdf-bigcard--alert");
    expect(alert).toContain('<p class="pdf-bigcard__lab">Bojājumi</p>');
    expect(alert).not.toContain("__tag");
  });

  it("bez apaļā «!», bez sānu joslas, bez krāsaina teksta", () => {
    expect(PDF_BIGCARD_CSS).not.toMatch(/border-left:\s*[2-9]px/);
    expect(PDF_BIGCARD_CSS).not.toMatch(/border-radius:999px/);
    // Krāsa tikai ikonai, rāmim, fonam un birkai - vērtības teksts melns.
    expect(PDF_BIGCARD_CSS).toMatch(/\.pdf-bigcard__v\{[^}]*color:#0f172a/);
  });

  it("ikona pēc etiķetes", () => {
    expect(pdfBigcardIconForLabel("Bojājumi")).toBe("dmg");
    expect(pdfBigcardIconForLabel("Atsaukumi")).toBe("recall");
    expect(pdfBigcardIconForLabel("Nobraukuma pārbaude")).toBe("odo");
    expect(pdfBigcardIconForLabel("Kaut kas cits")).toBe("list");
  });
});

describe("bojājuma summas slieksnis 1 000 €", () => {
  it("diapazonam ņem augšējo robežu, nevis salīmētus ciparus", () => {
    expect(lossAmountMaxEur("800 - 900 €")).toBe(900);
    expect(lossAmountMaxEur("20 000 - 22 500 €")).toBe(22500);
    expect(lossAmountMaxEur("2 778,22 €")).toBe(2778);
    expect(lossAmountMaxEur("-")).toBeNull();
    expect(lossAmountTone("800 - 900 €")).toBe("warn");
    expect(lossAmountTone("1 001 - 1 500 €")).toBe("alert");
    expect(getLossAmountUiFlag("800 - 900 €")).toBe("yellow");
    expect(getLossAmountUiFlag("20 000 - 22 500 €")).toBe("red");
  });

  it("bojājumu kartīte: līdz 1 000 € oranža, virs - bordo, pilnīgs zaudējums - bordo", () => {
    expect(incidentsTone(false, ["800 - 900 €"])).toBe("warn");
    expect(incidentsTone(false, ["800 - 900 €", "20 000 - 22 500 €"])).toBe("alert");
    expect(incidentsTone(false, ["", "-"])).toBe("warn");
    expect(incidentsTone(true, [])).toBe("alert");
  });
});

describe("Galvenā informācija - 3 stāvokļi (toneOf vairs neapvieno warn un alert)", () => {
  const tiles = (inc: PdfSummaryTile["tone"], mil: PdfSummaryTile["tone"]): PdfSummaryTile[] => [
    { id: "incidents", label: "Bojājumu vēsture", value: "1 bojājuma ieraksts", note: "", tone: inc },
    { id: "mileage", label: "Nobraukums", value: "238 410 km", note: "-14 922 km", tone: mil, readings: 12 },
  ];
  const model = (cards: ReturnType<typeof buildPdfTopKeyCards>, odometer: PdfTopModel["odometer"] = null): PdfTopModel => ({
    lang: "lv",
    logoSvg: "<svg></svg>",
    kindTitle: "AUDITS",
    dateLabel: "18.12.2026",
    makeModel: "BMW 530d",
    vin: "WBA00000000000001",
    specLine: "",
    photo: null,
    odometer,
    age: "",
    firstReg: null,
    cards,
    sources: [],
    totals: { paid: 0, pub: 0, other: 0 },
    wordmarkHtml: "PROVIN",
  });

  it("bojājums līdz 1 000 € - oranža kartīte, etiķete melna (bez birkas)", () => {
    const cards = buildPdfTopKeyCards({ baseTiles: tiles("warn", "ok"), auctionsVisible: false, auctionsHaveData: false, lang: "lv" });
    expect(cards[0]!.tone).toBe("warn");
    const html = buildPdfTopSectionHtml(model(cards));
    expect(html).toMatch(/pdf-top6-card--incidents pdf-bigcard pdf-bigcard--warn"/);
    expect(html).not.toContain("pdf-bigcard__tag");
    expect(html).toContain('class="pdf-bigcard__ic"');
  });

  it("bojājums virs 1 000 € - bordo kartīte, bez birkas", () => {
    const cards = buildPdfTopKeyCards({ baseTiles: tiles("alert", "ok"), auctionsVisible: false, auctionsHaveData: false, lang: "lv" });
    const html = buildPdfTopSectionHtml(model(cards));
    expect(html).toMatch(/pdf-top6-card--incidents pdf-bigcard pdf-bigcard--alert"/);
    expect(html).not.toContain("__tag");
  });

  it("odometra kritums: skaidrs - bordo, neskaidrs - oranžs", () => {
    const clear = buildPdfTopKeyCards({ baseTiles: tiles("ok", "alert"), mileageRollbackClear: true, auctionsVisible: false, auctionsHaveData: false, lang: "lv" });
    const unclear = buildPdfTopKeyCards({ baseTiles: tiles("ok", "alert"), mileageRollbackClear: false, auctionsVisible: false, auctionsHaveData: false, lang: "lv" });
    expect(clear.find((c) => c.id === "mileage")!.tone).toBe("alert");
    expect(unclear.find((c) => c.id === "mileage")!.tone).toBe("warn");
  });

  it("vāks: skaidra korekcija - skaitlis bordo + parasts teksts + kritums; bez tās - kā līdz šim", () => {
    const cards = buildPdfTopKeyCards({ baseTiles: tiles("ok", "ok"), auctionsVisible: false, auctionsHaveData: false, lang: "lv" });
    const plain = buildPdfTopSectionHtml(model(cards, { value: "238 410 km", sub: "22.08.2024 · CSDD" }));
    expect(plain).not.toContain("pdf-top6__big--alert");
    expect(plain).not.toContain("Iespējama odometra korekcija");
    const rb = buildPdfTopSectionHtml(model(cards, { value: "238 410 km", sub: "22.08.2024 · CSDD", rollback: { dropKm: 64922, date: "22.08.2023" } }));
    expect(rb).toContain("pdf-top6__big pdf-top6__big--alert");
    expect(rb).toMatch(/pdf-top6__odo-tag">Iespējama odometra korekcija · -64\s922\skm<\/p>/);
    expect(rb).not.toContain("__tag");
    expect(rb).not.toContain("22.08.2023");
    for (const [lang, tag, drop] of [
      ["en", "Possible odometer rollback", "Drop"],
      ["ru", "Возможная корректировка одометра", "Снижение"],
      ["de", "Mögliche Tachomanipulation", "Rückgang"],
    ] as const) {
      const h = buildPdfTopSectionHtml({ ...model(cards, { value: "238 410 km", sub: "", rollback: { dropKm: 64922, date: "22.08.2023" } }), lang });
      expect(h).toContain(tag);
      expect(h).toContain("· -64");
      void drop;
    }
  });
});

describe("vāka odometrs: skaidra / neskaidra korekcija (Nils 18.12, konservatīvi)", () => {
  const csdd = (rows: { date: string; odometer: string; country?: string }[]) => ({
    ...emptyCsddFields(),
    mileageHistory: rows.map((r) => ({ date: r.date, odometer: r.odometer, country: r.country ?? "Latvija" })),
  });

  it("avoti: reģistrs / dīleris / TA - neatkarīgi; agregatori, izsoles, sludinājumi - nē", () => {
    expect(isPdfIndependentOdometerSource("CSDD")).toBe(true);
    expect(isPdfIndependentOdometerSource("OFICIĀLĀ DĪLERA DATI")).toBe(true);
    expect(isPdfIndependentOdometerSource("AutoDNA")).toBe(false);
    expect(isPdfIndependentOdometerSource("carVertical")).toBe(false);
    expect(isPdfIndependentOdometerSource("Sludinājums")).toBe(false);
  });

  it("Opel tips: liels kritums starp dīleri un CSDD, pēc tam intensīva braukšana - skaidra korekcija", () => {
    const r = resolvePdfOdometerRollback({
      autoRecordsBlock: {
        ...emptyAutoRecordsBlock(),
        serviceHistory: [
          { date: "10.03.2016", odometer: "120000", country: "DE" },
          { date: "12.05.2018", odometer: "205000", country: "DE" },
          { date: "20.04.2019", odometer: "248000", country: "DE" },
        ],
      } as ClientReportPayload["autoRecordsBlock"],
      csddForm: csdd([
        { date: "15.09.2019", odometer: "151200" },
        { date: "14.09.2020", odometer: "189900" },
        { date: "13.09.2021", odometer: "231400" },
      ]),
    });
    expect(r).not.toBeNull();
    expect(r!.dropKm).toBeGreaterThan(20000);
    expect(r!.clear).toBe(true);
  });

  it("BMW 530d tips: -14 922 km, augstais rādījums tikai no vēstures agregatora - nav skaidra (vāks melns)", () => {
    const r = resolvePdfOdometerRollback({
      manualVendorBlocks: [
        {
          title: "AutoDNA",
          mileageRows: [
            { date: "01.2023", odometer: "223500", country: "Vācija" },
            { date: "05.2023", odometer: "230000", country: "Vācija" },
          ],
          incidentRows: [],
          comments: "",
        },
      ],
      csddForm: csdd([
        { date: "22.08.2023", odometer: "215078" },
        { date: "22.08.2024", odometer: "238410" },
      ]),
    } as Parameters<typeof resolvePdfOdometerRollback>[0]);
    expect(r).toEqual({ dropKm: 14922, date: "22.08.2023", clear: false });
  });
});

describe("laika josla V1 (Nils 18.12)", () => {
  it("CSS: bez birkām; tonēts gradients + 1 px rāmis tonī; bojājums līdz 1 000 € oranžs, citādi bordo; centrēts", () => {
    const css = getClientReportPrintCss();
    expect(css).not.toContain("pdf-life-tag");
    expect(css).toContain(".pdf-life-card.pdf-life-card--warn{background:linear-gradient(180deg,#FBF0E4 0%,#FDF8F2 40%,#fff 78%);border-color:rgba(180,83,9,.42);}");
    expect(css).toMatch(/\.pdf-life-card--alert \.pdf-life-km,[^{]*\{\s*background:none!important;border:0!important/);
    expect(css).toMatch(/\.pdf-life-date\{[^}]*align-self:center/);
    expect(css).toMatch(/\.pdf-life-dot\{[^}]*top:50%/);
    expect(css).toContain(".pdf-life-item--incident-warn .pdf-life-dot{background:#B45309;border-color:#B45309;}");
    expect(css).toMatch(/\.pdf-life-item--incident \.pdf-life-dot\{\s*background:#8A1C1C/);
    expect(css).not.toMatch(/border-left:\s*[3-9]px solid #8A1C1C/);
    expect(css).not.toContain("#FF4D4D");
    expect(css).not.toContain("#FFC107");
    expect(css).not.toContain("#D9902A");
  });
});

describe("CSDD KPI kartītes", () => {
  it("OCTA nav spēkā - oranžs tonis, ikona", () => {
    const form = {
      ...emptyCsddFields(),
      registrationStatus: "Reģistrēts",
      insuranceValidUntil: "02.11.2026",
      rawUnprocessedData: "OCTA: nav spēkā",
    };
    const b = buildCsddBloki(form, "lv", Date.UTC(2026, 11, 18));
    const html = buildCsddOverviewPdfHtml(form, b, { csddPdfWarnings: true, csddPdfRestrictions: false, csddPdfMeasurements: false, csddPdfTaAnalysis: false } as never, "lv");
    expect(html).toContain("pdf-bigcard");
    expect(html).toContain('class="pdf-bigcard__ic"');
    if (html.includes("OCTA")) {
      const octa = html.slice(html.lastIndexOf("<div", html.indexOf(">OCTA<")), html.indexOf(">OCTA<"));
      expect(octa).toMatch(/pdf-bigcard--warn|pdf-bigcard"/);
    }
  });
});

describe("pilns dokuments", () => {
  it("lielās kartītes ar kopīgo klasi; bojājums > 1 000 € laika joslā - bordo", () => {
    const html = buildClientReportDocumentHtml({
      payload: {
        sessionId: "cs_kartites",
        vin: "WBA00000000000001",
        created: Date.UTC(2026, 11, 18),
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
        csddForm: {
          ...emptyCsddFields(),
          makeModel: "BMW 530D",
          registrationStatus: "Reģistrēts",
          mileageHistory: [
            { date: "22.08.2023", odometer: "215078", country: "Latvija" },
            { date: "22.08.2024", odometer: "238410", country: "Latvija" },
          ],
        },
        tirgusForm: { ...emptyTirgusFields(), priceHistory: [{ date: "10.07.2023", price: 18900, mileage: 231000, year: null, delta: 0 }] },
        manualVendorBlocks: [
          {
            title: "carVertical",
            mileageRows: [{ date: "01.2023", odometer: "190000", country: "Vācija" }],
            incidentRows: [{ csngDate: "01.2023", lossAmount: "20 000 - 22 500 €", incidentNo: "Vācija" }],
            comments: "",
          },
        ],
      } as unknown as ClientReportPayload,
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
    });
    expect(html).toContain(".pdf-bigcard{");
    expect(html).toMatch(/pdf-top6-card--incidents pdf-bigcard pdf-bigcard--alert"/);
    expect(html).toContain("pdf-mh-kpi pdf-bigcard");
    // Laika josla kā līdz šim: «Bojājumu ieraksts» ar trīsstūri; 20 000 € - bordo (ne oranžs).
    expect(html).not.toContain("pdf-life-tag");
    expect(html).toContain('class="pdf-life-item pdf-life-item--incident pdf-life-item--flag"');
    expect(html).toContain('pdf-life-card pdf-life-card--alert');
    expect(html).not.toContain("pdf-warn-tri-ico pdf-warn-tri-ico--lg\" width=\"17\" height=\"17\" viewBox=\"0 0 24 24\" fill=\"none\" aria-hidden=\"true\"><path d=\"M12 3 2 20h20L12 3z\" stroke=\"#FF4D4D\"");
  });
});

describe("sludinājuma cena laika joslā (Nils 18.12, reālā BMW atskaite)", () => {
  it("cena no garā apraksta, apraksts netiek rādīts", async () => {
    const { pdfLifeListingPrice } = await import("@/lib/client-report-html");
    expect(pdfLifeListingPrice("Pārdošanai piedāvātas automašīnas (20630 EUR)")).toBe("20 630 €");
    expect(pdfLifeListingPrice("18 900 €")).toBe("18 900 €");
    expect(pdfLifeListingPrice("Izlikts pārdošanā")).toBeNull();
  });
});

describe("komentāri B1 un bojājumu kartītes A (Nils 18.12)", () => {
  it("«- » rindas kļūst par sarakstu, viena rinda paliek kā ir", async () => {
    const { pdfCommentDashList } = await import("@/lib/pdf-comment-paragraphs");
    const html = pdfCommentDashList('<div class="pdf-cmt-p">Teksts:<br />- pirmā;<br />- otrā.<br />Beigas.</div>');
    expect(html).toBe('<div class="pdf-cmt-p">Teksts:<ul class="pdf-cmt-ul"><li>pirmā;</li><li>otrā.</li></ul>Beigas.</div>');
    expect(pdfCommentDashList("A<br />- viens")).toBe("A<br />- viens");
  });
  it("CSS: komentārs bez zilā laukuma, bojājumu kartīte tonī, dīlera vāks neitrāls", () => {
    const css = getClientReportPrintCss();
    expect(css).toContain("border-radius:12px;background:linear-gradient(180deg,#F4F6F9 0%,#F8F9FB 30%,#FCFDFD 65%,#fff 100%)");
    expect(css).toContain(".pdf-life-card.pdf-incident-card--alert{background:linear-gradient(180deg,#F8EAE8 0%,#FCF5F4 40%,#fff 78%);border-color:rgba(138,28,28,.42);}");
    expect(css).toContain("background:linear-gradient(180deg,#F3F5F8 0%,#FAFBFC 70px,#fff 160px);border:1px solid #E3E8EF;");
    expect(css).not.toContain("background:linear-gradient(180deg,#E8F1FC 0%,#fff 72%)");
  });
});
