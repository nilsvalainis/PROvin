import { beforeEach, describe, expect, it, vi } from "vitest";

const findMoneyMismatches = vi.fn();
const loadWeeklyNumberLines = vi.fn();
const refreshDealerOutcomeIndex = vi.fn();
const loadInvoiceNumberLine = vi.fn();
const INVOICE_CHECK_FAILED_LINE = vi.hoisted(() => ({ label: "Rēķinu numuri", parts: [{ text: "šodien neizdevās pārbaudīt" }] }));
vi.mock("@/lib/invoice-number-check", () => ({ loadInvoiceNumberLine: (...a: unknown[]) => loadInvoiceNumberLine(...a), INVOICE_CHECK_FAILED_LINE }));
vi.mock("@/lib/money-reconcile-load", () => ({ findMoneyMismatches: (...a: unknown[]) => findMoneyMismatches(...a) }));
vi.mock("@/lib/weekly-numbers-load", () => ({ loadWeeklyNumberLines: (...a: unknown[]) => loadWeeklyNumberLines(...a) }));
vi.mock("@/lib/dealer-data-groups-load", () => ({ refreshDealerOutcomeIndex: (...a: unknown[]) => refreshDealerOutcomeIndex(...a) }));

import { buildMorningSummary } from "@/lib/admin-morning-summary";
import { buildMorningSummaryEmail } from "@/lib/admin-morning-summary-email";
import { loadMorningChecks, MONEY_CHECK_FAILED_LINE, WEEKLY_FAILED_LINE } from "@/lib/morning-checks-load";

const MONDAY = Date.parse("2026-12-21T06:00:00Z");
const TUESDAY = Date.parse("2026-12-22T06:00:00Z");
const raw = { rows: [], rowsIncomplete: false, orders: new Map(), hasInvoice: () => false, offers: [], peeks: [] };
const clean = { paidWithoutOrder: [], refundedButOpen: [], urgentNotRefunded: [] };
const week = [{ label: "Pasūtījumi", parts: [{ text: "4" }] }];
const email = (checks: Awaited<ReturnType<typeof loadMorningChecks>>, nowMs: number) =>
  buildMorningSummaryEmail({ ...buildMorningSummary([], [], nowMs), ...checks }, { pageUrl: "https://example.com/admin/kopsavilkums", nowMs });

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  findMoneyMismatches.mockReset().mockResolvedValue(clean);
  loadWeeklyNumberLines.mockReset().mockResolvedValue(week);
  loadInvoiceNumberLine.mockReset().mockResolvedValue(null);
  refreshDealerOutcomeIndex.mockReset().mockResolvedValue({ v: 1, updatedAt: "", pending: 0, entries: {} });
});

describe("loadMorningChecks", () => {
  it("nedēļas skaitļi tikai pirmdien; ja nauda sakrīt, rindas nav", async () => {
    expect(await loadMorningChecks(raw, MONDAY)).toEqual({ moneyLine: null, invoiceLine: null, weeklyLines: week });
    const tuesday = await loadMorningChecks(raw, TUESDAY);
    expect(tuesday).toEqual({ moneyLine: null, invoiceLine: null, weeklyLines: [] });
    expect(loadWeeklyNumberLines).toHaveBeenCalledTimes(1);
    const plain = email(tuesday, TUESDAY);
    expect(plain.text).not.toContain("Pagājusī nedēļa");
    expect(plain.html).not.toContain("Pagājusī nedēļa");
    expect(plain.text).not.toContain("Naudas saskaņošana");
  });

  it("kļūda vai noildze neaptur e-pastu un neizskatās pēc «viss kārtībā»", async () => {
    findMoneyMismatches.mockRejectedValue(new Error("stripe down"));
    loadWeeklyNumberLines.mockReturnValue(new Promise(() => undefined));
    refreshDealerOutcomeIndex.mockRejectedValue(new Error("blob down"));
    loadInvoiceNumberLine.mockRejectedValue(new Error("blob down"));
    const checks = await loadMorningChecks(raw, MONDAY, 30);
    expect(checks).toEqual({ moneyLine: MONEY_CHECK_FAILED_LINE, invoiceLine: INVOICE_CHECK_FAILED_LINE, weeklyLines: [WEEKLY_FAILED_LINE] });
    expect(email(checks, MONDAY).text).toContain("Naudas saskaņošana: šodien neizdevās pārbaudīt");
  });

  it("nepilnīgu pasūtījumu sarakstu nesalīdzina", async () => {
    expect((await loadMorningChecks({ ...raw, rowsIncomplete: true }, TUESDAY)).moneyLine).toEqual(MONEY_CHECK_FAILED_LINE);
    expect(findMoneyMismatches).not.toHaveBeenCalled();
  });

  it("e-pastā auto nosaukums ar saiti; HTML drošs", async () => {
    findMoneyMismatches.mockResolvedValue({ ...clean, refundedButOpen: ["cs_1"] });
    const orders = new Map([
      ["cs_1", { id: "cs_1", makeModel: "Testa <b>", vin: null, auditComplete: false, reopened: false, isB2bPack: false, fullyReversed: false }],
    ]);
    const mail = email(await loadMorningChecks({ ...raw, orders }, TUESDAY), TUESDAY);
    expect(mail.html).toContain('href="https://example.com/admin/orders/cs_1"');
    expect(mail.html).toContain("Testa &lt;b&gt;");
    expect(mail.html).not.toContain("Testa <b>");
  });
});
