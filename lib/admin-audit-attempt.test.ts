import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/staff-store", () => ({
  envAdminId: () => "env-admin",
  appendStaffAudit: vi.fn(async () => undefined),
}));

import { appendStaffAudit } from "@/lib/staff-store";
import { recordAdminStaffAttempt } from "@/lib/admin-audit-attempt";

describe("recordAdminStaffAttempt", () => {
  it("ieraksta admin_attempt ar ok: false", async () => {
    vi.mocked(appendStaffAudit).mockClear();
    await recordAdminStaffAttempt({
      feature: "dealer_refund",
      ok: false,
      target: "cs_test_0001",
      detail: "card_declined",
    });
    expect(appendStaffAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "env-admin",
        action: "admin_attempt",
        meta: expect.objectContaining({ feature: "dealer_refund", ok: false }),
      }),
    );
  });
});