import { describe, expect, it, vi, beforeEach } from "vitest";
import { staffAuditMetaLooksSafe } from "@/lib/staff-audit-entry-safety";

vi.mock("server-only", () => ({}));

const mem = vi.hoisted(() => ({
  audits: [] as Array<Record<string, unknown>>,
}));

vi.mock("@/lib/staff-store", () => ({
  appendStaffAudit: async (entry: Record<string, unknown>) => {
    mem.audits.push(entry);
  },
}));

vi.mock("@/lib/client-ip", () => ({
  getClientIpFromRequest: () => "203.0.113.13",
}));

describe("recordIrissRelayStaffAudit", () => {
  beforeEach(() => {
    mem.audits = [];
  });

  it("raksta iriss_relay_mutated ar actor id un skaitļiem", async () => {
    const { IRISS_RELAY_STAFF_ACTOR, recordIrissRelayStaffAudit } = await import("@/lib/iriss-relay-staff-audit");
    await recordIrissRelayStaffAudit({
      req: new Request("https://provin.lv/x"),
      logTag: "test",
      actorId: IRISS_RELAY_STAFF_ACTOR.aivars,
      target: "wbr_zz999test01",
      op: "waybill_event",
      meta: { kind: "in_progress", status: "in_progress" },
    });
    const row = mem.audits[0];
    expect(row?.userId).toBe("iriss-aivars");
    expect(row?.target).toBe("wbr_zz999test01");
    expect(staffAuditMetaLooksSafe((row?.meta ?? {}) as Record<string, unknown>)).toBe(true);
  });
});