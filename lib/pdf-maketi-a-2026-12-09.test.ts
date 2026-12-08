/**
 * Nila apstiprinātie PDF maketi 09.12.2026 (#p1 atstarpes, #p2 leģenda, #p3 apvienotā vizīšu kartiņa, #p5 trīs kartītes).
 * Uzvedības testi: HTML struktūra, CSS noteikumi un tulkojumi LV / EN / RU / DE.
 */
import { describe, expect, it } from "vitest";
import { emptyAutoRecordsBlock, emptyCsddFields } from "@/lib/admin-source-blocks";
import type { AutoRecordsServiceWorkRow } from "@/lib/auto-records-service-works";
import { buildClientReportDocumentHtml, getClientReportPrintCss, type ClientReportPayload } from "@/lib/client-report-html";
import type { ClientReportLang } from "@/lib/client-report-i18n";
import { buildDealerVisitSummaryCardHtml } from "@/lib/pdf-dealer-timeline";
import { buildDealerSectionCoverHtml } from "@/lib/pdf-dealer-section-cover";
import { buildOutvinDealerReportPdfInnerHtml } from "@/lib/outvin-dealer-pdf-html";
import { emptyOutvinDealerReport } from "@/lib/outvin-dealer-types";
import { extractDealerFactsFromServiceWorks } from "@/lib/admin-ai-dealer-facts";

const NOW = Date.UTC(2026, 11, 9);

const rows: AutoRecordsServiceWorkRow[] = [
  { date: "04.02.2020", odometer: "4", location: "BMW", works: "Apkope" },
  { date: "05.06.2021", odometer: "52000", location: "BMW", works: "Dzinēja eļļas maiņa" },
  { date: "10.09.2022", odometer: "110000", location: "BMW", works: "Apkope" },
  { date: "30.06.2023", odometer: "204356", location: "BMW", works: "Apkope" },
];

function cover(lang: ClientReportLang = "lv", serviceWorks = rows): string {
  const facts = extractDealerFactsFromServiceWorks(serviceWorks);
  return buildDealerSectionCoverHtml({
    makeModel: "BMW 320d",
    serviceWorks,
    lang,
    renderSpan: (info) => buildDealerVisitSummaryCardHtml(serviceWorks, info, facts, lang, null, NOW),
  });
}

function text(html: string): string {
  return html.replace(/<[^>]+>/g, "|").replace(/\|+/g, "|");
}

describe("#p3 vizīšu kopsavilkums apvienots ar nobraukuma kartiņu", () => {
  const html = cover();
  const t = text(html);

  it("kreisi sākuma km + «pirmā vizīte», labi beigu km + «pēdējā vizīte», vidū «N vizītes · M rādījumi»", () => {
    expect(html).toContain('class="pdf-dsum"');
    expect(t).toContain("|4 km|04.02.2020 · pirmā vizīte|");
    expect(t).toContain("|204 356 km|30.06.2023 · pēdējā vizīte|");
    expect(t).toMatch(/\|4 vizītes · 4 rādījumi\|/);
  });

  it("zem līnijas tikai 4 fakti; dublikāti kā atsevišķi lauki pazūd", () => {
    expect(html.match(/class="pdf-dsum__fact[ "]/g)?.length).toBe(4);
    for (const k of ["Garākais pārtraukums", "Kopš pēdējā ieraksta", "Kampaņas veiktas", "Lielie mezgli"]) {
      expect(t.toUpperCase()).toContain(`|${k.toUpperCase()}|`);
    }
    expect(html).not.toContain("pdf-svc-summary");
    expect(html).not.toContain("pdf-svc-span");
    expect(t).not.toContain("|Vizītes|");
    expect(t).not.toContain("|Pirmā vizīte|");
    expect(t).not.toContain("|Pēdējā vizīte|");
    expect(t).not.toContain("|Pēdējais dīlera km|");
  });

  it("«Nav datu» / «Nav fiksēts» - neitrāls pelēks stils, bez fona", () => {
    expect(html).toMatch(/pdf-dsum__fact pdf-dsum__fact--nd"><span>Kampaņas veiktas<\/span><b>Nav datu<\/b>/);
    expect(html).toMatch(/pdf-dsum__fact pdf-dsum__fact--nd"><span>Lielie mezgli<\/span><b>Nav fiksēts<\/b>/);
    const css = getClientReportPrintCss();
    const rule = css.match(/\.pdf-dsum__fact--nd b\{([^}]*)\}/)?.[1] ?? "";
    expect(rule).toContain("color:#64748b");
    expect(rule).not.toMatch(/background/);
  });

  it("ja vizīšu datu nav (nav dīlera servisa rindu) - kartiņa kā līdz šim", () => {
    const readingsOnly = buildDealerSectionCoverHtml({
      makeModel: "BMW 320d",
      serviceWorks: [],
      mileageRows: [
        { date: "04.02.2020", odometer: "4", country: "DE" },
        { date: "30.06.2023", odometer: "204356", country: "DE" },
      ],
      renderSpan: (info) => buildDealerVisitSummaryCardHtml([], info, null, "lv", null, NOW),
    });
    expect(readingsOnly).toContain("pdf-svc-span");
    expect(readingsOnly).not.toContain("pdf-dsum");
  });

  it.each([
    ["en", "first visit", "last visit", "4 visits · 4 readings"],
    ["ru", "первый визит", "последний визит", "4 визитов"],
    ["de", "erster Besuch", "letzter Besuch", "4 Besuche"],
  ] as const)("%s tulkojums", (lang, first, last, mid) => {
    const t2 = text(cover(lang));
    expect(t2).toContain(first);
    expect(t2).toContain(last);
    expect(t2).toContain(mid);
    expect(t2).not.toContain("pirmā vizīte");
  });
});

describe("#p2 «Nobraukums pa gadiem» leģenda", () => {
  const html = cover();

  it("līnijas leģenda VIRS grafika, stabiņu leģenda ZEM tā; vecā 4 vienību leģenda nav", () => {
    const iLine = html.indexOf("pdf-dealer-cover-leg--line");
    const iSvg = html.indexOf("<svg");
    const iBars = html.indexOf("pdf-dealer-cover-leg--bars");
    expect(iLine).toBeGreaterThan(-1);
    expect(iLine).toBeLessThan(iSvg);
    expect(iBars).toBeGreaterThan(html.indexOf("</svg>"));
    expect(text(html)).toContain("|Ieraksts|Savienojums starp ierakstiem|");
    expect(text(html)).toContain("Pilns gads|Nepilns gads (daļa gada)|");
    expect(html).not.toContain("precīzs gada nobraukums");
    expect(html).not.toContain("nepārtraukta līnija");
    expect(html).not.toContain("pdf-dealer-cover-leg\"");
  });

  it("katra leģenda viena rinda (nowrap) un atstarpe virsraksts - vienība 12 px", () => {
    const css = getClientReportPrintCss();
    expect(css).toMatch(/\.pdf-dealer-cover-leg--bars\{[^}]*flex-wrap:nowrap/);
    const headY = Number(html.match(/y="(\d+)" class="pdf-dealer-cover-year-heading"/)![1]);
    const unitY = Number(html.match(/<text x="2" y="(\d+)" class="pdf-dealer-cover-unit">tūkst\. km gadā/)![1]);
    // 10.5 / 11 px burti: 16 vienības ≈ 2 px starp tekstiem, 26 ≈ 12 px.
    expect(unitY - headY).toBe(26);
  });

  it.each([
    ["en", "Record", "Link between records", "Full year", "Partial year (part of the year)"],
    ["ru", "Запись", "Связь между записями", "Полный год", "Неполный год (часть года)"],
    ["de", "Eintrag", "Verbindung zwischen Einträgen", "Volles Jahr", "Unvollständiges Jahr (Teil des Jahres)"],
  ] as const)("%s", (lang, a, b, c, d) => {
    const t2 = text(cover(lang));
    for (const s of [a, b, c, d]) expect(t2).toContain(s);
  });
});

describe("#p1 atstarpes: sadaļa-sadaļa 32 px, virsraksts-saturs 14 px (tikai divas pārejas)", () => {
  const css = getClientReportPrintCss();
  it("avotu josla -> «Vēstures kopsavilkums» 32 px", () => {
    expect(css).toMatch(/\.pdf-top6 \+ \.pdf-lifecycle-zone\.pdf-unified-mileage-zone\.pdf-surface-card\{margin-top:32px!important;\}/);
  });
  it("vizīšu bloks -> «Transportlīdzekļa informācija» 32 px un virsraksts -> saturs 14 px", () => {
    expect(css).toMatch(/pdf-keep-head--vehicle:first-child\{margin-top:32px;\}/);
    expect(css).toMatch(/\.pdf-keep-head--vehicle > \.pdf-subhead\{margin-bottom:14px!important;\}/);
  });
});

function fullDoc(owners: boolean): string {
  const block = {
    ...emptyAutoRecordsBlock(),
    serviceWorks: rows,
    serviceHistory: rows.map((r) => ({ date: r.date, odometer: r.odometer, country: "DE" })),
  };
  const csdd = {
    ...emptyCsddFields(),
    ownerCountLatvia: "1",
    ownerRegistrationEvents: owners ? [{ date: "28.05.2024", label: "Pirmā reģistrācija Latvijā" }] : [],
    previousRegistrationCountry: "VĀCIJA",
    modelYear: "2019",
  };
  return buildClientReportDocumentHtml({
    payload: {
      sessionId: "cs_t",
      vin: "WBA5R1C0XLFH42873",
      created: Date.UTC(2026, 10, 25),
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
      autoRecordsBlock: block,
      csddForm: csdd,
    } as unknown as ClientReportPayload,
    portfolio: [],
    pdfInsights: [],
    dateFmt: new Intl.DateTimeFormat("lv-LV"),
    formatBytes: () => "0 B",
  });
}

describe("pilns klienta PDF dokuments", () => {
  const html = fullDoc(true);
  it("dīlera vākā ir apvienotā kartiņa, vecais 8 lauku režģis nav", () => {
    expect(html).toContain('class="pdf-dsum"');
    expect(html).not.toContain('class="pdf-svc-summary"');
  });
  it("#p5: trīs kartītes nav, īpašnieku kolonnas ir", () => {
    expect(html).toContain("data-owner-mileage-block");
    expect(html).not.toContain('class="pdf-own-tiles"');
    expect(html).not.toContain('<span class="pdf-own-cap">');
  });
  it("«Transportlīdzekļa informācija» dīlera blokā nes marķējumu atstarpēm", () => {
    const rep = emptyOutvinDealerReport();
    Object.assign(rep.vehicleInfo, { model: "BMW 320d", vinCode: "WBA5R1C0XLFH42873", fuel: "diesel" });
    const inner = buildOutvinDealerReportPdfInnerHtml(rep);
    expect(inner).toContain('class="pdf-keep-head pdf-keep-head--vehicle"');
  });
});
