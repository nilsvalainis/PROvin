import { describe, expect, it } from "vitest";
import {
  irissPdPatchWarrantsStaffAudit,
  irissPdPostActionWarrantsStaffAudit,
} from "@/lib/admin-iriss-piedavajumi-staff-audit";

describe("irissPdPatchWarrantsStaffAudit", () => {
  it("neraksta auditam tikai auto datu autosave", () => {
    expect(irissPdPatchWarrantsStaffAudit({ vehicle: { title: "Audi A4" } })).toEqual([]);
    expect(irissPdPatchWarrantsStaffAudit({ internalNotes: "piezīme" })).toEqual([]);
  });

  it("atzīst statusu, cenu un klientu", () => {
    expect(irissPdPatchWarrantsStaffAudit({ status: "sent" })).toContain("status");
    expect(irissPdPatchWarrantsStaffAudit({ price: "12 500" })).toContain("price");
    expect(irissPdPatchWarrantsStaffAudit({ client: { orderId: "ord_abc12345" } })).toContain("client");
  });
});

describe("irissPdPostActionWarrantsStaffAudit", () => {
  it("apstiprina būtiskas POST darbības, ne piezīmes", () => {
    expect(irissPdPostActionWarrantsStaffAudit("approve")).toBe(true);
    expect(irissPdPostActionWarrantsStaffAudit("send")).toBe(true);
    expect(irissPdPostActionWarrantsStaffAudit("note")).toBe(false);
    expect(irissPdPostActionWarrantsStaffAudit("equipment-summary")).toBe(false);
  });
});