import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildClientReportDocumentHtml, type ClientReportPayload } from "@/lib/client-report-html";
import { createDefaultSourceBlocks, emptyCsddFields } from "@/lib/admin-source-blocks";
import { EMAIL_FONT } from "@/lib/email/email-layout";
import {
  FONT_AUDIT_DEBT_IDS,
  FONTS_KNOWN_DEBT_COUNT,
} from "@/lib/fonts-audit-debts";
import { DEALER_ONLY_PDF_VISIBILITY } from "@/lib/pdf-visibility";
import { reportInterWebFontHeadFragment } from "@/lib/web-inter-fonts";

function minimalReportPayload(): ClientReportPayload {
  return {
    sessionId: "font_audit",
    vin: "WBAJL71000BX48215",
    created: Date.now(),
    amountTotal: 2499,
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
    pdfReportKind: "dealer",
    pdfVisibility: DEALER_ONLY_PDF_VISIBILITY,
    csddForm: emptyCsddFields(),
    autoRecordsBlock: createDefaultSourceBlocks().auto_records,
    manualVendorBlocks: [],
    manualLtabBlock: { rows: [], comments: "" },
    internalComment: "",
    mileageComment: "",
    isDemo: false,
  } as ClientReportPayload;
}

describe("fonts audit reģistrs", () => {
  it("FONTS_KNOWN_DEBT_COUNT atbilst atlikušajiem parādiem", () => {
    expect(FONTS_KNOWN_DEBT_COUNT).toBe(FONT_AUDIT_DEBT_IDS.length);
    expect(FONTS_KNOWN_DEBT_COUNT).toBe(4);
  });

  it("docs/audits/fonts.md uzskaita visus atlikušos parāda ID", () => {
    const md = readFileSync(join(process.cwd(), "docs/audits/fonts.md"), "utf8");
    for (const id of FONT_AUDIT_DEBT_IDS) {
      expect(md, `trūkst ${id} docs/audits/fonts.md`).toMatch(new RegExp(`\\b${id}\\b`));
    }
  });

  it.todo("FONT-001: IRISS publiskās /p un /a bez next/font Inter (lēmums Claude/Nils)");
  it.todo("FONT-002: LvDealerPlate SVG Barlow nosaukums vs next/font (lēmums Claude/Nils)");
  it.todo("FONT-004: e-pastu Google Fonts saite (lēmums Claude/Nils)");
  it.todo("FONT-009: RootHtml bez cyrillic-ext (lēmums Claude/Nils)");
});

describe("fonts audit 2. solis (drošie labojumi)", () => {
  it("klienta atskaites HTML vairs nesauc Google Fonts", () => {
    const html = buildClientReportDocumentHtml({
      payload: minimalReportPayload(),
      portfolio: [],
      pdfInsights: [],
      dateFmt: new Intl.DateTimeFormat("lv-LV"),
      formatBytes: () => "0 B",
      lang: "lv",
    });
    expect(html).not.toContain("fonts.googleapis.com");
    expect(html).toContain(reportInterWebFontHeadFragment().slice(0, 20));
  });

  it("e-pasta fontu stekā ir sans-serif rezerve", () => {
    expect(EMAIL_FONT.toLowerCase()).toContain("sans-serif");
    const tpl = readFileSync(join(process.cwd(), "lib/email/html-templates.ts"), "utf8");
    expect(tpl).toMatch(/font-family:system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif/);
  });
});