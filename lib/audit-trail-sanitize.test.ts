import { describe, expect, it } from "vitest";
import {
  maskAdminChangeFieldDiffs,
  maskAuditTrailFieldValue,
  maskAuditTrailVin,
  sanitizeStaffAuditMeta,
  waybillAuditExecutor,
} from "@/lib/audit-trail-sanitize";

describe("audit-trail-sanitize", () => {
  it("maskē e-pastu, tālruni un VIN laukus", () => {
    expect(maskAuditTrailFieldValue("email", "klients@example.com")).toBe("kl***@example.com");
    expect(maskAuditTrailFieldValue("phone", "+371 2000-1234")).toBe("***1234");
    expect(maskAuditTrailVin("ZZZZZZZZZZZZZZZZZ")).toBe("***ZZZZZZ");
    expect(maskAuditTrailFieldValue("offer.abc.vin", "ZZZZZZZZZZZZZZZZZ")).toBe("***ZZZZZZ");
  });

  it("maskē tokenu līdzīgas vērtības", () => {
    expect(maskAuditTrailFieldValue("notes", "sk_live_abcdefgh")).toBe("***");
  });

  it("maskAdminChangeFieldDiffs neaiztiek nemaskējamus laukus", () => {
    expect(
      maskAdminChangeFieldDiffs([{ field: "brandModel", before: "Audi", after: "BMW" }]),
    ).toEqual([{ field: "brandModel", before: "Audi", after: "BMW" }]);
  });

  it("sanitizeStaffAuditMeta maskē e-pastu meta", () => {
    expect(sanitizeStaffAuditMeta({ email: "jauns@example.com", role: "logistics" })).toEqual({
      email: "ja***@example.com",
      role: "logistics",
    });
  });

  it("waybillAuditExecutor", () => {
    expect(waybillAuditExecutor("system")).toBe("cron");
    expect(waybillAuditExecutor("Aivars")).toBe("agent");
    expect(waybillAuditExecutor("usr_abcdefgh")).toBe("usr_abcdefgh");
  });
});