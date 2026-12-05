import { describe, expect, it } from "vitest";
import {
  amountLineDefault,
  buildDealerNoDataVars,
  reportReadyVinVar,
} from "@/lib/messages/template-vars";

const TEST_VIN = "1HGCM82633A004352";

describe("reportReadyVinVar", () => {
  it("tikai derīgs 17 zīmju VIN", () => {
    expect(reportReadyVinVar(TEST_VIN)).toBe(TEST_VIN);
    expect(reportReadyVinVar(` VIN: ${TEST_VIN} `)).toBe(TEST_VIN);
    expect(reportReadyVinVar("KG982")).toBe("");
    expect(reportReadyVinVar(null)).toBe("");
  });
});

describe("amountLineDefault", () => {
  it("noklusētā summa un apgriešana", () => {
    expect(amountLineDefault(null)).toBe("24,99 €");
    expect(amountLineDefault("  17,49 € ")).toBe("17,49 €");
    expect(amountLineDefault("")).toBe("24,99 €");
  });
});

describe("buildDealerNoDataVars", () => {
  it("atmaksas rinda atkarībā no refunded", () => {
    const refunded = buildDealerNoDataVars({ vin: TEST_VIN, amountEur: "17,49 €", refunded: true });
    expect(refunded.atmaksa_rinda).toContain("veikta pilnā apmērā");
    expect(refunded.vin).toBe(TEST_VIN);

    const pending = buildDealerNoDataVars({ vin: TEST_VIN, amountEur: "17,49 €", refunded: false });
    expect(pending.atmaksa_rinda).toContain("atgriezīsim pilnā apmērā");
  });
});