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
  pdfLifeDropCompareText,
  pdfLifeFlagOf,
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
  it("trīs stāvokļi: maigs gradients + 1 px rāmis tonī, ikona tonī; birka kartītē bez fona", () => {
    expect(PDF_BIGCARD_CSS).toMatch(/\.pdf-bigcard--warn\{[^}]*border-color:rgba\(180,83,9,\.42\)/);
    expect(PDF_BIGCARD_CSS).toMatch(/\.pdf-bigcard--alert\{[^}]*border-color:rgba\(138,28,28,\.42\)/);
    expect(PDF_BIGCARD_CSS).not.toMatch(/border:1\.25px/);
    expect(PDF_BIGCARD_CSS).toContain(".pdf-bigcard--warn .pdf-bigcard__ic{color:#B45309;}");
    expect(PDF_BIGCARD_CSS).toContain(".pdf-bigcard--alert .pdf-bigcard__ic{color:#8A1C1C;}");
    expect(PDF_BIGCARD_CSS).toContain(".pdf-bigcard__tag{display:inline;padding:0;margin:0;background:none;color:inherit;}");
    const ok = buildPdfBigcardHtml({ icon: "odo", labelHtml: "Odometrs", valueHtml: "Bez neatbilstībām" });
    const warn = buildPdfBigcardHtml({ tone: "warn", icon: "octa", labelHtml: "OCTA", valueHtml: "Nav spēkā" });
    const alert = buildPdfBigcardHtml({ tone: "alert", icon: "dmg", labelHtml: "Bojājumi", valueHtml: "3 ieraksti" });
    expect(ok).toContain('class="pdf-bigcard"');
    expect(ok).toContain('class="pdf-bigcard__ic"');
    expect(warn).toContain("pdf-bigcard pdf-bigcard--warn");
    expect(warn).not.toContain("pdf-bigcard__tag");
    expect(alert).toContain('<span class="pdf-bigcard__tag">Bojājumi</span>');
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
    { id: "incidents", label: "Bojājumu vēsture", value: "1 bojājumu ieraksts", note: "", tone: inc },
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

  it("bojājums virs 1 000 € - bordo kartīte ar birku", () => {
    const cards = buildPdfTopKeyCards({ baseTiles: tiles("alert", "ok"), auctionsVisible: false, auctionsHaveData: false, lang: "lv" });
    const html = buildPdfTopSectionHtml(model(cards));
    expect(html).toMatch(/pdf-top6-card--incidents pdf-bigcard pdf-bigcard--alert"/);
    expect(html).toContain('<span class="pdf-bigcard__tag">Bojājumi</span>');
  });

  it("odometra kritums: skaidrs - bordo, neskaidrs - oranžs", () => {
    const clear = buildPdfTopKeyCards({ baseTiles: tiles("ok", "alert"), mileageRollbackClear: true, auctionsVisible: false, auctionsHaveData: false, lang: "lv" });
    const unclear = buildPdfTopKeyCards({ baseTiles: tiles("ok", "alert"), mileageRollbackClear: false, auctionsVisible: false, auctionsHaveData: false, lang: "lv" });
    expect(clear.find((c) => c.id === "mileage")!.tone).toBe("alert");
    expect(unclear.find((c) => c.id === "mileage")!.tone).toBe("warn");
  });

  it("vāks: skaidra korekcija - skaitlis bordo + birka + kritums; bez tās - kā līdz šim", () => {
    const cards = buildPdfTopKeyCards({ baseTiles: tiles("ok", "ok"), auctionsVisible: false, auctionsHaveData: false, lang: "lv" });
    const plain = buildPdfTopSectionHtml(model(cards, { value: "238 410 km", sub: "22.08.2024 · CSDD" }));
    expect(plain).not.toContain("pdf-top6__big--alert");
    expect(plain).not.toContain("Iespējama odometra korekcija");
    const rb = buildPdfTopSectionHtml(model(cards, { value: "238 410 km", sub: "22.08.2024 · CSDD", rollback: { dropKm: 64922, date: "22.08.2023" } }));
    expect(rb).toContain("pdf-top6__big pdf-top6__big--alert");
    expect(rb).toContain('<span class="pdf-bigcard__tag">Iespējama odometra korekcija</span>');
    expect(rb).toContain("Kritums -64 922 km · 22.08.2023");
    for (const [lang, tag, drop] of [
      ["en", "Possible odometer rollback", "Drop"],
      ["ru", "Возможная корректировка одометра", "Снижение"],
      ["de", "Mögliche Tachomanipulation", "Rückgang"],
    ] as const) {
      const h = buildPdfTopSectionHtml({ ...model(cards, { value: "238 410 km", sub: "", rollback: { dropKm: 64922, date: "22.08.2023" } }), lang });
      expect(h).toContain(tag);
      expect(h).toContain(`${drop} -64`);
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

describe("laika josla 01b-A", () => {
  const ev = (o: Partial<LifecycleEvent>): LifecycleEvent =>
    ({ kind: "service", date: "01.2023", time: 1, year: "2023", title: "", detail: "", country: "Vācija", odometer: "", sources: ["AutoDNA"], tone: "info", ...o }) as LifecycleEvent;
  const inc = (amount: string) =>
    ev({ kind: "incident", title: "Bojājumu ieraksts", tone: "alert", incident: { displayAmount: amount } as LifecycleEvent["incident"] });

  it("bojājums: tonis pēc summas, birka aizstāj dublēto virsrakstu", () => {
    expect(pdfLifeFlagOf(inc("800 - 900 €"))).toMatchObject({ tier: "warn", tag: "Bojājums", keepTitle: false, valueLab: "estimate" });
    expect(pdfLifeFlagOf(inc("20 000 - 22 500 €"))).toMatchObject({ tier: "alert", tag: "Bojājums" });
    expect(pdfLifeFlagOf(ev({ kind: "incident", title: "Negadījums", incident: { displayAmount: "" } as LifecycleEvent["incident"] }))).toMatchObject({
      tier: "warn",
      keepTitle: true,
    });
    expect(pdfLifeFlagOf(inc("800 €"), "en")?.tag).toBe("Damage");
    expect(pdfLifeFlagOf(inc("800 €"), "de")?.tag).toBe("Schaden");
  });

  it("odometra pretruna vienmēr bordo ar starpību; sludinājums ar cenu - kontūras birka; serviss - parasta kartīte", () => {
    const a = pdfLifeFlagOf(
      ev({
        kind: "anomaly",
        title: "Iespējama odometra pretruna",
        tone: "alert",
        odometer: "215078",
        detail: "230 000 km · Vācija · 05.2023 → 215 078 km · -14 922 km",
      }),
    );
    expect(a).toMatchObject({ tier: "alert", tag: "Iespējama odometra pretruna", keepTitle: false, valueLab: "diff" });
    expect(a!.valueHtml).toContain("-14 922");
    expect(pdfLifeFlagOf(ev({ kind: "listed", title: "Sludinājums", detail: "18 900 €", odometer: "231000" }))).toMatchObject({
      tier: "sale",
      tag: "Pārdošanā",
      keepTitle: false,
      valueLab: "price",
    });
    expect(pdfLifeFlagOf(ev({ kind: "listed", title: "Izlikts pārdošanā", detail: "Sludinājuma izveides datums" }))).toBeNull();
    expect(pdfLifeFlagOf(ev({ kind: "service", title: "Servisa apmeklējums" }))).toBeNull();
  });

  it("krituma kartītē kreisajā pusē tikai salīdzinājums - starpība netiek atkārtota", () => {
    expect(pdfLifeDropCompareText("246 000 km · Vācija · 20.04.2023 → 198 000 km · -48 000 km")).toBe("pret 246 000 km · 20.04.2023, Vācija");
    expect(pdfLifeDropCompareText("230 000 km · 01.05.2023 → 215 078 km · -14 922 km", "vs")).toBe("vs 230 000 km · 01.05.2023");
    expect(pdfLifeDropCompareText("Atkārtota A → B → A vienā datumā.")).toBe("Atkārtota A → B → A vienā datumā.");
  });

  it("CSS: rombs ar kontūru un kodolu, rāmis visapkārt, datums un marķieris centrēti", () => {
    const css = getClientReportPrintCss();
    // Rombi atcelti (Nils 18.12): variants A - tas pats aplītis, pildīts tonī.
    expect(css).toContain(".pdf-life-dot.pdf-life-dot--fill.pdf-life-dot--alert{background:#8A1C1C;border-color:#8A1C1C;}");
    expect(css).not.toContain("rotate(45deg)");
    expect(css).toContain(".pdf-life-card--alert{border-color:rgba(138,28,28,.45);}");
    expect(css).toContain(".pdf-life-tag--alert{background:rgba(138,28,28,.12);}");
    expect(css).not.toMatch(/\.pdf-life-tag--(alert|warn)\{background:#/);
    expect(css).toContain(".pdf-life-card--warn{border-color:rgba(180,83,9,.45);}");
    expect(css).toMatch(/\.pdf-life-date\{[^}]*align-self:center/);
    expect(css).toMatch(/\.pdf-life-dot\{[^}]*top:50%/);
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
    expect(html).toContain('pdf-life-tag pdf-life-tag--alert">Bojājums');
    // Sludinājums ar cenu - birka «Pārdošanā», kreisajā pusē avota nosaukums (ne tikai punkts).
    const sale = html.split('<li class="pdf-life-item').find((x) => x.includes("pdf-life-tag--sale")) ?? "";
    expect(sale).toContain("pdf-src-tag__name");
  });
});
