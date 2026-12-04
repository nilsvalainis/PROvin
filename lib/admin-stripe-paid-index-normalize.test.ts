import { describe, expect, it } from "vitest";
import { parseStripePaidIndexRow } from "@/lib/admin-stripe-paid-index";

const VIN = "1HGCM82633A004352";

describe("parseStripePaidIndexRow", () => {
  it("backfill customerEmailKey un normalizē VIN", () => {
    const row = parseStripePaidIndexRow({
      id: "cs_test",
      created: 1,
      paymentStatus: "paid",
      customerEmail: "Klients@Example.com",
      vin: `vin: ${VIN.slice(0, 8)} ${VIN.slice(8)}`,
    });
    expect(row?.customerEmail).toBe("Klients@Example.com");
    expect(row?.customerEmailKey).toBe("klients@example.com");
    expect(row?.vin).toBe(VIN);
  });
});