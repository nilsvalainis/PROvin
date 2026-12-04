/**
 * CSV / XLSX / lejupielādes teksta eksportu drošība un pareizība (tikai testi, bez prod labojumiem).
 * PDF eksports šeit nav pārbaudīts.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { adsAttributionExportCsv, computeAdsAttributionStats } from "@/lib/admin-ad-attribution-stats";
import { emptyAdVisitDoc } from "@/lib/admin-ad-visits";
import { atraHistoryToCsv, type AtraHistoryRow } from "@/lib/atra-parbaude";
import { contentDispositionHeader } from "@/lib/content-disposition";
import {
  dealerCheckListToCsv,
  DEALER_CHECK_OWNER_ID,
  type DealerCheckHistoryEntry,
} from "@/lib/dealer-check-history";
import { CSV_UTF8_BOM, csvCell, withCsvUtf8Bom } from "@/lib/csv-safe-cell";
import {
  buildIrissMonthlyReport,
  formatIrissMonthlyReportCsv,
  type IrissMonthlyOrderInput,
} from "@/lib/iriss-monthly-report";
const REPO = path.resolve(__dirname, "..");
const APP_API = path.join(REPO, "app", "api");
const LIB = path.join(REPO, "lib");

/** Vienkāršs RFC 4180 lauku sadalītājs vienai rindai (testiem). */
function splitCsvFields(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') inQuotes = false;
      else cur += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === ",") {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out;
}

function walkTsFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return walkTsFiles(full);
    return e.name.endsWith(".ts") || e.name.endsWith(".tsx") ? [full] : [];
  });
}

function dealerEntry(patch: Partial<DealerCheckHistoryEntry> = {}): DealerCheckHistoryEntry {
  return {
    id: "dc-export-01",
    vin: "ZZ999ZZZZZZZZ9999",
    plate: "ZZ999",
    template: "cits",
    createdAt: "2026-10-01T10:00:00.000Z",
    fetchedAt: "2026-10-01T10:00:00.000Z",
    createdBy: DEALER_CHECK_OWNER_ID,
    status: "open",
    orderId: "",
    chargedCents: 195,
    hasData: true,
    autoparksTitle: "VW Golf",
    ...patch,
  };
}

function atraRow(patch: Partial<AtraHistoryRow> = {}): AtraHistoryRow {
  return {
    key: "atra-export-1",
    at: "2026-10-01T10:00:00.000Z",
    vin: "ZZ999ZZZZZZZZ9999",
    plate: "ZZ999",
    title: "VW Golf",
    potential: "",
    costCents: 195,
    orderId: "",
    dealerCheckId: "",
    template: "",
    href: "",
    ...patch,
  };
}

describe("eksportu inventārs (lib + app/api)", () => {
  const libFiles = walkTsFiles(LIB).map((f) => path.relative(REPO, f));
  const apiFiles = walkTsFiles(APP_API).map((f) => path.relative(REPO, f));

  it("zinātie CSV ģeneratori lib/", () => {
    const hits = [
      { file: "lib/csv-safe-cell.ts", fn: "csvCell" },
      { file: "lib/dealer-check-history.ts", fn: "dealerCheckListToCsv" },
      { file: "lib/atra-parbaude.ts", fn: "atraHistoryToCsv" },
      { file: "lib/iriss-monthly-report.ts", fn: "formatIrissMonthlyReportCsv" },
      { file: "lib/admin-ad-attribution-stats.ts", fn: "adsAttributionExportCsv" },
    ];
    for (const { file, fn } of hits) {
      const src = fs.readFileSync(path.join(REPO, file), "utf8");
      expect(src, file).toContain(`export function ${fn}`);
    }
  });

  it("CSV / zip / json lejupielādes API maršruti", () => {
    const expectRoutes = [
      "app/api/admin/dealer-check/route.ts",
      "app/api/admin/ad-attribution/export/route.ts",
      "app/api/admin/orders/export/route.ts",
      "app/api/admin/iriss-pasutijumi/export/route.ts",
    ];
    for (const rel of expectRoutes) {
      expect(fs.existsSync(path.join(REPO, rel)), rel).toBe(true);
    }
    const csvInApi = apiFiles.filter((rel) => {
      const src = fs.readFileSync(path.join(REPO, rel), "utf8");
      return src.includes("text/csv") || rel.includes("ad-attribution/export");
    });
    expect(csvInApi).toContain("app/api/admin/dealer-check/route.ts");
    expect(csvInApi).toContain("app/api/admin/ad-attribution/export/route.ts");
  });

  it("XLSX eksports nav atrasts; ir tikai B2B XLSX/CSV imports", () => {
    const xlsxWrite = libFiles.filter((rel) => {
      if (rel.includes(".test.")) return false;
      const src = fs.readFileSync(path.join(REPO, rel), "utf8");
      return /writeFile.*xlsx|XLSX\.utils\.book_new|exceljs/i.test(src);
    });
    expect(xlsxWrite).toEqual([]);
    expect(fs.existsSync(path.join(REPO, "lib/b2b-partner-bulk-vin-xlsx.ts"))).toBe(true);
  });

  it("CSV imports (ne eksports): admin ad spend", () => {
    const src = fs.readFileSync(path.join(REPO, "lib/admin-ad-spend.ts"), "utf8");
    expect(src).toContain("export function parseAdSpendCsv");
    expect(src).not.toContain("ExportCsv");
  });
});

describe("csvCell (dīlera pārbaude / ātrā pārbaude)", () => {
  it("neitralizē = + - @ TAB un CR", () => {
    expect(csvCell("=1+1")).toBe("'=1+1");
    expect(csvCell("+371 20000000")).toBe("'+371 20000000");
    expect(csvCell("@SUM(A1)")).toBe("'@SUM(A1)");
    expect(csvCell("\tleak")).toBe("'\tleak");
    const crPayload = "\r=1";
    expect(csvCell(crPayload)).toBe(`"'${crPayload}"`);
    expect(csvCell("-formula")).toBe("'-formula");
  });

  it("atstāj negatīvus skaitļus un īsu defisi", () => {
    expect(csvCell("-12,5")).toBe('"-12,5"');
    expect(csvCell(-5)).toBe("-5");
    expect(csvCell("-")).toBe("-");
  });

  it("escape komatus, pēdiņas un rindu pārnesumu", () => {
    expect(csvCell('viens " divi')).toBe(`"viens "" divi"`);
    expect(csvCell("rinda1\nrinda2")).toBe(`"rinda1\nrinda2"`);
    expect(csvCell("Golf, 1.5 TSI")).toBe('"Golf, 1.5 TSI"');
  });

  it("UTF-8: latviešu burti nemainās", () => {
    const lv = "āčēģīķļņšūž Rīga Škoda";
    expect(csvCell(lv)).toBe(lv);
    const csv = dealerCheckListToCsv([dealerEntry({ autoparksTitle: lv })]);
    expect(csv).toContain(lv);
    expect(csv.charCodeAt(0)).not.toBe(0xfeff);
  });
});

describe("dealerCheckListToCsv / atraHistoryToCsv", () => {
  it("formulas laukos tiek neitralizētas", () => {
    const payload = '=HYPERLINK("http://evil.lv","klik")';
    const dealerCsv = dealerCheckListToCsv([dealerEntry({ autoparksTitle: payload })]);
    expect(dealerCsv).toContain("'=HYPERLINK");
    const atraCsv = atraHistoryToCsv([atraRow({ title: payload })]);
    expect(atraCsv).toContain("'=HYPERLINK");
  });

  it("summas ar komatu un € nesajauc kolonnas", () => {
    const dealerCsv = dealerCheckListToCsv([dealerEntry({ chargedCents: 513 })]);
    const dataLine = dealerCsv.split("\n").find((l) => l.startsWith("dc-export-01"));
    expect(dataLine).toBeDefined();
    const cols = splitCsvFields(dataLine!);
    expect(cols).toHaveLength(10);
    expect(cols[8]).toBe("5,13 €");

    const atraCsv = atraHistoryToCsv([atraRow({ costCents: 513 })]);
    const atraData = atraCsv.split("\n")[1];
    expect(splitCsvFields(atraData!)[5]).toBe("5,13 €");
  });
});

describe("formatIrissMonthlyReportCsv", () => {
  function reportWithClient(clientName: string) {
    const order: IrissMonthlyOrderInput = {
      id: "o-lv",
      createdAt: "2026-10-05T10:00:00.000Z",
      clientFirstName: clientName,
      brandModel: "Golf, 1.5",
      offers: [],
    };
    return formatIrissMonthlyReportCsv(buildIrissMonthlyReport([order], 2026, 10));
  }

  it("komats markā tiek quoted", () => {
    const csv = reportWithClient("Līga");
    expect(csv).toContain('"Golf, 1.5"');
    expect(csv).toContain("Līga");
  });

  it("neitralizē formulas klienta vārda laukā", () => {
    const csv = reportWithClient("=CMD");
    expect(csv).toContain("'=CMD");
    expect(csv).not.toMatch(/,=CMD,/);
  });
});

describe("adsAttributionExportCsv", () => {
  const nowSec = Math.floor(Date.parse("2026-10-17T12:00:00.000Z") / 1000);

  it("skaitļu kolonnas ar punktu decimālē; € summas atsevišķā kolonnā", () => {
    const stats = computeAdsAttributionStats({
      period: "30",
      nowSec,
      product: "provin",
      visits: emptyAdVisitDoc(),
      spend: [],
      orders: [],
    });
    const csv = adsAttributionExportCsv(stats, [
      {
        id: "sp1",
        date: "2026-10-10",
        dateEnd: "2026-10-10",
        product: "provin",
      channel: "google" as const,
      campaign: "vin",
        keyword: "bmw",
        spendEur: 12.34,
        clicks: 1,
        impressions: 2,
        note: "",
        createdAt: "2026-10-10T00:00:00.000Z",
      },
    ]);
    const spendHeader = csv.split("\n").findIndex((l) => l.startsWith("spend_id,"));
    const spendLine = csv.split("\n")[spendHeader + 1];
    const cols = splitCsvFields(spendLine!);
    expect(cols[7]).toBe("12.34");
    expect(cols).toHaveLength(10);
  });

  it("neitralizē formulas campaign un keyword laukos", () => {
    const spendRow = {
      id: "sp_x",
      date: "2026-10-10",
      dateEnd: "2026-10-10",
      product: "provin" as const,
      channel: "google" as const,
      campaign: "=PAYLOAD",
      keyword: "+evil",
      spendEur: 1,
      clicks: null,
      impressions: null,
      note: "",
      createdAt: "2026-10-10T00:00:00.000Z",
    };
    const stats = computeAdsAttributionStats({
      period: "7",
      nowSec,
      product: "provin",
      visits: emptyAdVisitDoc(),
      spend: [spendRow],
      orders: [],
    });
    const csv = adsAttributionExportCsv(stats, [spendRow]);
    expect(csv).toContain("'=PAYLOAD");
    expect(csv).toContain("'+evil");
  });
});

describe("Content-Disposition un filename*", () => {
  it("contentDispositionHeader atbalsta latviešu burtus", () => {
    const h = contentDispositionHeader("atskaites_āčē.csv", "attachment", "eksports.csv");
    expect(() => new Headers({ "Content-Disposition": h })).not.toThrow();
    expect(h).toContain("filename*=");
    expect(decodeURIComponent(h.split("UTF-8''")[1]!)).toBe("atskaites_āčē.csv");
  });

  it("eksporta API maršruti lieto contentDispositionHeader", () => {
    for (const rel of [
      "app/api/admin/dealer-check/route.ts",
      "app/api/admin/ad-attribution/export/route.ts",
      "app/api/admin/orders/export/route.ts",
    ]) {
      const src = fs.readFileSync(path.join(REPO, rel), "utf8");
      expect(src, rel).toContain("contentDispositionHeader");
    }
  });
});

describe("withCsvUtf8Bom (klienta Blob eksports)", () => {
  it("pievieno BOM tikai vienu reizi", () => {
    const raw = "id,datums\n";
    const once = withCsvUtf8Bom(raw);
    expect(once.charCodeAt(0)).toBe(0xfeff);
    expect(withCsvUtf8Bom(once)).toBe(once);
  });

  it("admin Blob eksporti lieto withCsvUtf8Bom", () => {
    for (const rel of [
      "components/admin/AdminDealerCheckPage.tsx",
      "components/admin/AdminAtraParbaudePage.tsx",
      "components/admin/IrissMonthlyReportView.tsx",
    ]) {
      const src = fs.readFileSync(path.join(REPO, rel), "utf8");
      expect(src, rel).toContain("withCsvUtf8Bom");
    }
    expect(CSV_UTF8_BOM).toBe("\uFEFF");
  });

  it("API CSV atbildes nav ar BOM (tikai pārlūka Blob)", () => {
    const csv = dealerCheckListToCsv([]);
    expect(csv.charCodeAt(0)).not.toBe(0xfeff);
  });
});