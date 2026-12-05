import { describe, expect, it } from "vitest";
import { staffAuditMetaLooksSafe } from "@/lib/staff-audit-entry-safety";

describe("staff audit meta drošība", () => {
  it("atļauj e-pastu un lomas, noraida sensitīvas atslēgas", () => {
    expect(staffAuditMetaLooksSafe({ email: "test@example.lv", sections: ["logistika"] })).toBe(true);
    expect(staffAuditMetaLooksSafe({ totpSecret: "ABCD" })).toBe(false);
    expect(staffAuditMetaLooksSafe({ inviteUrl: "https://example.lv/token" })).toBe(false);
  });
});