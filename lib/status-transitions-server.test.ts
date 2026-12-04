import { describe, expect, it, vi, beforeEach } from "vitest";

const audits: { action: string; target: string; meta: Record<string, unknown> }[] = [];

vi.mock("@/lib/staff-store", () => ({
  appendStaffAudit: async (entry: { action: string; target: string; meta?: Record<string, unknown> }) => {
    audits.push({ action: entry.action, target: entry.target, meta: entry.meta ?? {} });
  },
}));

import { warnUndocumentedStatusTransition } from "@/lib/status-transitions-server";

describe("status-transitions-server", () => {
  beforeEach(() => audits.length = 0);

  it("warnUndocumentedStatusTransition raksta staff audit bez PII", async () => {
    await warnUndocumentedStatusTransition({
      entity: "dealer_data_job",
      from: "no_data",
      to: "done",
      target: "dealer_job:cs_test_zz999",
    });
    expect(audits).toHaveLength(1);
    expect(audits[0]).toMatchObject({
      action: "status_transition_warn",
      target: "dealer_job:cs_test_zz999",
      meta: { entity: "dealer_data_job", from: "no_data", to: "done" },
    });
  });

  it("nedokumentētas pārejas neauditē, ja statuss nemainās", async () => {
    await warnUndocumentedStatusTransition({
      entity: "dealer_data_job",
      from: "running",
      to: "running",
      target: "dealer_job:cs_test_zz999",
    });
    expect(audits).toHaveLength(0);
  });
});