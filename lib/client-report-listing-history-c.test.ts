import { describe, expect, it } from "vitest";
import { emptyTirgusFields } from "@/lib/admin-source-blocks";
import { buildClientReportDocumentHtml, type ClientReportPayload } from "@/lib/client-report-html";
import { applyClientReportStaticTranslations } from "@/lib/client-report-i18n";
import { lintClientReportPdfHtml } from "@/lib/client-report-pdf-lint";

function minimalPayloadForTests(overrides: Partial<ClientReportPayload> = {}): ClientReportPayload {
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

type Row = { date: string; price: number; mileage: number | null; year: number | null; delta: number };

const ROWS: Row[] = [
  { date: "02.12.2026", price: 24000, mileage: 105000, year: 2018, delta: 0 },
  { date: "25.11.2026", price: 24000, mileage: 104200, year: 2018, delta: 0 },
  { date: "08.11.2026", price: 24000, mileage: 102000, year: 2018, delta: 0 },
  { date: "21.10.2026", price: 24000, mileage: 100800, year: 2018, delta: -2000 },
  { date: "20.10.2026", price: 26000, mileage: 100800, year: 2018, delta: 0 },
];

function render(rows: Row[], lang: "lv" | "en" | "ru" | "de" = "lv", extra: Record<string, string> = {}) {
  const payload: ClientReportPayload = minimalPayloadForTests({
    tirgusForm: {
      ...emptyTirgusFields(),
      listingCreated: "20.10.2026",
      listingMileageOdometer: "100800",
      listedForSale: "45 dienas",
      priceHistory: rows,
      ...extra,
    },
  });
  return buildClientReportDocumentHtml({
    payload,
    portfolio: [],
    pdfInsights: [],
    dateFmt: new Intl.DateTimeFormat("lv-LV"),
    formatBytes: () => "0 B",
    lang,
  });
}

describe("Sludinājuma vēsture - variants C", () => {
  const html = render(ROWS);
  const card = html.match(/<div class="pdf-listing-price-history pdf-listing-price-history--tirgus">[\s\S]*?<div class="pdf-listing-price-history-foot">[\s\S]*?<\/div>\s*<\/div>/)?.[0] ?? "";

  it("renders the card with created + country in the header", () => {
    expect(card).toContain("Cenas izmaiņas šajā sludinājumā");
    expect(card).toContain("Izveidots 20.10.2026 · Latvija");
  });

  it("marks repeated-price rows as grey and keeps every row", () => {
    expect((card.match(/<tr/g) ?? []).length).toBe(5);
    expect((card.match(/pdf-lh-same/g) ?? []).length).toBe(3);
  });

  it("puts the delta into its own chip column, not glued to the price", () => {
    expect(card).toContain('<span class="pdf-lh-chip">-2 000 €</span>');
    expect((card.match(/pdf-lh-chip"/g) ?? []).length).toBe(1);
    expect(card).not.toContain("pdf-listing-price-delta");
  });

  it("shows a km gap against the earlier row only when positive", () => {
    expect(card).toContain('<span class="pdf-lh-km-gap">+800</span>');
    expect(card).toContain('<span class="pdf-lh-km-gap">+2 200</span>');
    expect((card.match(/pdf-lh-km-gap"/g) ?? []).length).toBe(3);
    const falling = render([
      { date: "02.12.2026", price: 24000, mileage: 90000, year: null, delta: 0 },
      { date: "20.10.2026", price: 26000, mileage: 100800, year: null, delta: 0 },
    ]);
    expect(falling).not.toContain('class="pdf-lh-km-gap"');
  });

  it("keeps the foot bar", () => {
    expect(card).toContain("Cenas izmaiņa:");
    expect(card).toContain("-2 000 €");
    expect(card).toContain("Ilgums tirgū:");
  });

  it("has no green tones and no mirror Izveidots / Odometrs table", () => {
    expect(html).not.toMatch(/pdf-listing-price-history--tirgus[^}]*#(?:DCEFE1|FBFEFC)/i);
    expect(html).not.toMatch(/pdf-listing-price-history-foot\{[^}]*#F2FBF6/i);
    expect(html).not.toContain("Odometrs, km:");
    expect(html).not.toMatch(/<td>Izveidots:<\/td>/);
  });

  it("keeps the old mirror rows when there is no price history", () => {
    const none = render([]);
    expect(none).toContain("Izveidots:");
    expect(none).toContain("Odometrs, km:");
    expect(none).not.toContain('class="pdf-lh-hd"');
  });

  it("a single row still renders without chip or grey rows", () => {
    const one = render([ROWS[0]!]);
    expect(one).toContain('class="pdf-lh-hd"');
    expect(one).not.toContain("pdf-lh-chip\"");
    expect(one).not.toContain("pdf-lh-same\"");
  });

  it("is translated in all languages and passes the PDF lint", () => {
    expect(render(ROWS, "en")).toContain("Listed on 20.10.2026");
    expect(render(ROWS, "ru")).toContain("Опубликовано 20.10.2026");
    expect(render(ROWS, "de")).toContain("Erstellt am 20.10.2026");
    for (const lang of ["lv", "en", "ru", "de"] as const) {
      const h = render(ROWS, lang);
      const bad = lintClientReportPdfHtml(h, lang).filter((f) => /lh-|Izveidots|Cenas izmaiņ/.test(f.text + f.where));
      expect(bad).toEqual([]);
    }
  });

  it("is order-independent: reversed and shuffled input give the identical card", () => {
    const cardOf = (h: string) => h.match(/<table class="pdf-listing-price-history-table pdf-lh-table"[\s\S]*?<\/table>/)?.[0] ?? "";
    const base = cardOf(render(ROWS));
    expect(base).not.toBe("");
    expect(cardOf(render([...ROWS].reverse()))).toBe(base);
    const shuffled = [ROWS[2]!, ROWS[4]!, ROWS[0]!, ROWS[3]!, ROWS[1]!];
    expect(cardOf(render(shuffled))).toBe(base);
    const iso = ROWS.map((r) => ({ ...r, date: r.date.split(".").reverse().join("-") })).reverse();
    expect(cardOf(render(iso)).replace(/\d{4}-\d{2}-\d{2}/g, "")).toContain("pdf-lh-chip");
  });

  it("does not translate other 'Izveidots' texts globally", () => {
    for (const lang of ["en", "ru", "de"] as const) {
      expect(applyClientReportStaticTranslations("<p>Izveidots pasūtījums</p>", lang)).toBe("<p>Izveidots pasūtījums</p>");
    }
  });
});
