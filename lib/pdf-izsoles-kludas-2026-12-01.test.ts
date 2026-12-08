/**
 * 01.12 (Nils): kļūdas, kas var nonākt pie klienta - negadījuma teksts, PDF simboli, AUTO1 vietturi, IAAI,
 * izsoļu cenu aizsardzības rindkopa.
 */
import { describe, expect, it } from "vitest";

import {
  auctionDamagesHaveAmounts,
  auctionPriceDisclaimer,
  auctionCardPlatformTitle,
  clientAuctionPlatformLabel,
} from "@/lib/auction-lot-cards-i18n";
import { auctionPlatformName } from "@/lib/auction-archive-offer";
import { buildCcVinPdfInnerHtml } from "@/lib/cc-vin-pdf-html";
import { emptyCcVinBlock, normalizeCcVinBlock } from "@/lib/cc-vin-report";
import { parseCheckcarReportData, mergeCheckcarParsed } from "@/lib/checkcar-report-data";
import { repairRawCcVinDamageDescription } from "@/lib/cc-vin-damage-text";
import { normalizeReportPdfGlyphs, pdfUnsupportedGlyphs } from "@/lib/report-pdf-glyphs";
import { auto1QuickHighlightKind, translatePart } from "@/lib/thecarapi-i18n-lv";
import { lifecycleSaleTitle } from "@/lib/vehicle-lifecycle-timeline";
import type { CcVinParsedReport } from "@/lib/cc-vin-report-parse";

const RAW = "Negadījums: date: 2026-09-01T00:00:00.000000Z; currency: EUR; value: 5068; text: Total Repair (estimate) cost; country: LV; odometer: 0";

describe("negadījuma ieraksts (WBY31AW020FP34576)", () => {
  it("lapas dati -> datums, valsts, summa atsevišķi; aprakstā nav atslēgu, EUR un nobraukuma 0", () => {
    const parsed = parseCheckcarReportData({
      general_info: {},
      accident_records: {
        accidents: [{ date: "2026-09-01T00:00:00.000000Z", currency: "EUR", value: 5068, text: "Total Repair (estimate) cost", country: "LV", odometer: 0 }],
      },
    })!;
    expect(parsed.damages).toHaveLength(1);
    const d = parsed.damages[0]!;
    expect(d.date).toBe("01.09.2026");
    expect(d.region).toBe("Latvija");
    expect(d.amount).toBe("5 068 EUR");
    expect(d.description).toBe("Negadījums · Remonta tāme");
    expect(d.description).not.toMatch(/date:|currency|value|odometer|EUR|5068/);
  });

  it("teksta parsera „Negadījums” un lapas datu ieraksts tajā pašā datumā -> viens ieraksts", () => {
    const main = {
      damages: [{ date: "01.09.2026", region: "", amount: "", description: "Negadījums" }],
      mileage: [],
      sales: [],
      titles: [],
      services: [],
      specs: [],
      notes: [],
    } as unknown as CcVinParsedReport;
    const data = parseCheckcarReportData({
      general_info: {},
      accident_records: { accidents: [{ date: "2026-09-01", currency: "EUR", value: 5068, text: "Total Repair (estimate) cost", country: "LV" }] },
    });
    const merged = mergeCheckcarParsed(main, data, "");
    expect(merged.damages).toHaveLength(1);
    expect(merged.damages[0]).toMatchObject({ date: "01.09.2026", amount: "5 068 EUR", description: "Negadījums · Remonta tāme" });
  });

  it("jau saglabātais neapstrādātais teksts tiek sakārtots nolasot (prod dati nemainās)", () => {
    expect(repairRawCcVinDamageDescription(RAW)).toEqual({ description: "Negadījums · Remonta tāme", amount: "5 068 EUR", country: "LV" });
    const b = normalizeCcVinBlock({
      damages: [
        { date: "01.09.2026", region: "", amount: "", description: "Negadījums" },
        { date: "01.09.2026", region: "LV", amount: "", description: RAW },
      ],
    });
    expect(b.damages).toHaveLength(1);
    expect(b.damages[0]!.description).toBe("Negadījums · Remonta tāme");
    expect(b.damages[0]!.amount).toBe("5 068 EUR");
    const html = buildCcVinPdfInnerHtml(b);
    expect(html).not.toMatch(/currency|odometer|T00:00/);
  });
});

describe("PDF simboli bez glifa (m⁻¹, ↗)", () => {
  it("m⁻¹ -> <sup>-1</sup>, ↗ -> inline SVG; ¹ ² ³ un ≈ ≤ ≥ paliek", () => {
    const html =
      '<html><head><style>.x:after{content:"→"}</style><script>var a="↗"</script></head><body><p>Dūmainības koeficients (m⁻¹): 0,35</p><p>cm⁻³ · ¹²³ ≈ ≤ ≥</p><p>pasūtīt ↗</p><svg><text>A → B</text></svg><textarea>↗</textarea></body></html>';
    const out = normalizeReportPdfGlyphs(html);
    expect(out).toContain("(m<sup>-1</sup>)");
    expect(out).toContain("cm<sup>-3</sup>");
    expect(out).toContain("¹²³ ≈ ≤ ≥");
    expect(out).toContain('pasūtīt <svg class="pdf-glyph"');
    expect(out).toContain('content:"-"');
    expect(out).toContain('var a="↗"');
    expect(out).toContain("<text>A - B</text>");
    expect(out).toContain("<textarea>↗</textarea>");
    expect(pdfUnsupportedGlyphs(out.replace(/<script>[\s\S]*?<\/script>|<textarea>[\s\S]*?<\/textarea>/g, ""))).toEqual([]);
  });

  it("✓ ✗ ⚠ un emocijzīmes netiek atstātas kā «▯»; © ® ™ paliek", () => {
    const out = normalizeReportPdfGlyphs("<p>✓ ok ✗ nē ⚠ 🇩🇪 Vācija 🔴 © ® ™</p>");
    expect(pdfUnsupportedGlyphs(out)).toEqual([]);
    expect(out).toContain("© ® ™");
    expect(out).toContain("Vācija");
  });

  it("bez problēmu simboliem HTML nemainās", () => {
    const html = "<p>Ā Č € – — · ° ± × µ ↑ ↓ −</p>";
    expect(normalizeReportPdfGlyphs(html)).toBe(html);
  });
});

describe("ASV izsoļu portāla nosaukums klientam (IAAI)", () => {
  it("IAAI / Copart -> «Izsole (ASV)» klienta valodā; citas platformas paliek", () => {
    expect(clientAuctionPlatformLabel("IAAI")).toBe("Izsole (ASV)");
    expect(clientAuctionPlatformLabel("Sale")).toBe("Izsole");
    expect(clientAuctionPlatformLabel("Sale", "de")).toBe("Auktion");
    expect(clientAuctionPlatformLabel("Insurance Auto Auctions", "en")).toBe("Auction (USA)");
    expect(clientAuctionPlatformLabel("Copart", "ru")).toBe("Аукцион (США)");
    expect(clientAuctionPlatformLabel("Izsole (ASV)", "de")).toBe("Auktion (USA)");
    expect(clientAuctionPlatformLabel("Autobid")).toBe("Autobid");
    expect(auctionPlatformName("iaai")).toBe("Izsole (ASV)");
    expect(auctionCardPlatformTitle("Izsole (ASV)", "lv")).toBe("Izsole (ASV)");
    expect(auctionCardPlatformTitle("BCA", "lv")).toBe("BCA izsole");
    expect(lifecycleSaleTitle("unknown", "Izsole (ASV)")).toBe("Izsole (ASV)");
  });

  it("pārdošanas tabulā «Vieta» nav IAAI", () => {
    const b = { ...emptyCcVinBlock(), sales: [{ date: "01.02.2024", venue: "IAAI", odometer: "120000", price: "", status: "Pārdots" }] };
    const html = buildCcVinPdfInnerHtml(b);
    expect(html).toContain("Izsole (ASV)");
    expect(html).not.toContain("IAAI");
  });
});

describe("izsoles cenas aizsardzības rindkopa (B11)", () => {
  it("ir pie redzamas pārdošanas cenas; portāla nosaukums dinamisks; 4 valodas", () => {
    const b = { ...emptyCcVinBlock(), sales: [{ date: "17.08.2026", venue: "AUTOBID", odometer: "11700", price: "33 144 €", status: "Pārdots" }] };
    const opts = { portals: ["Autobid"] };
    expect(buildCcVinPdfInnerHtml(b)).toContain(auctionPriceDisclaimer("lv", opts));
    expect(buildCcVinPdfInnerHtml(b)).toContain("Autobid norādītā pārdošanas summa ir aptuvena");
    expect(buildCcVinPdfInnerHtml(b, { lang: "en" })).toContain(auctionPriceDisclaimer("en", opts));
    expect(buildCcVinPdfInnerHtml(b, { lang: "de" })).toContain("von Autobid angegebene Verkaufsbetrag");
    expect(buildCcVinPdfInnerHtml(b, { lang: "ru" })).toContain("указанная Autobid");
  });

  it("vairāki portāli vai ASV izsole - bez nosaukuma; bojājumu teikums tikai ar summām", () => {
    expect(auctionPriceDisclaimer("lv", { portals: ["BCA", "Autobid"] })).toMatch(/^Izsolē norādītā/);
    expect(auctionPriceDisclaimer("lv", { portals: ["Izsole (ASV)"] })).toMatch(/^Izsolē norādītā/);
    expect(auctionPriceDisclaimer("lv", { portals: ["BCA"] })).not.toContain("bojājumu summas");
    const withDmg = auctionPriceDisclaimer("lv", { portals: ["BCA"], damageAmounts: true });
    expect(withDmg).toContain("Fiksētās bojājumu summas ir nelielas");
    expect(withDmg).toContain("operatīvais līzings utt.");
    for (const lang of ["en", "ru", "de"] as const) {
      expect(auctionPriceDisclaimer(lang, { damageAmounts: true }).length).toBeGreaterThan(auctionPriceDisclaimer(lang).length);
    }
    expect(auctionDamagesHaveAmounts([{ repair: "Remonts 350 €" }])).toBe(true);
    expect(auctionDamagesHaveAmounts([{ repair: "Krāsošana", notes: "2 cm" }])).toBe(false);
  });

  it("nav, ja cenas nav", () => {
    const b = { ...emptyCcVinBlock(), sales: [{ date: "17.08.2026", venue: "AUTOBID", odometer: "11700", price: "", status: "Pārdots" }] };
    expect(buildCcVinPdfInnerHtml(b)).not.toContain("norādītā pārdošanas summa");
  });
});
