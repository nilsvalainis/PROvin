import { describe, expect, it } from "vitest";
import { csvCell } from "@/lib/csv-cell";
import { formatIrissMonthlyReportCsv, type IrissMonthlyReport } from "@/lib/iriss-monthly-report";

describe("csvCell", () => {
  it("formulas padara par tekstu, skaitļus un parastu tekstu nemaina", () => {
    expect(csvCell('=HYPERLINK("http://x")')).toBe(`"'=HYPERLINK(""http://x"")"`);
    expect(csvCell("+cmd")).toBe("'+cmd");
    expect(csvCell("@x")).toBe("'@x");
    expect(csvCell("-1+2")).toBe("'-1+2");
    expect(csvCell("-12,5")).toBe('"-12,5"');
    expect(csvCell(-3)).toBe("-3");
    expect(csvCell("Golf")).toBe("Golf");
  });

  it("IRISS mēneša atskaitē klienta vārds nevar kļūt par formulu", () => {
    const report = {
      monthLabel: "x",
      monthKey: "2026-12",
      tenantMode: "single-tenant",
      ordersCreated: 1,
      ordersByStatus: { active: 1, completed: 0, inactive: 0 },
      offersCreated: 0,
      offersUpdated: 0,
      ordersWithOffers: 0,
      rows: [{ id: "a", clientName: "=1+1", brandModel: "Golf", status: "active", createdAt: "", offerCount: 0, offersCreatedInMonth: 0 }],
    } as unknown as IrissMonthlyReport;
    expect(formatIrissMonthlyReportCsv(report)).toContain("a,'=1+1,Golf");
  });
});
