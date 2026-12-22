import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/admin-push", () => ({ sendAdminPush: vi.fn() }));
vi.mock("@/lib/source-health-store", () => ({ readSourceHealth: vi.fn() }));
vi.mock("@/lib/vin-scan/monitor-store", () => ({
  readVinScanCanaryDoc: vi.fn(),
  updateVinScanCanaryDoc: vi.fn(),
}));
const runVinScan = vi.fn();
vi.mock("@/lib/vin-scan/run", () => ({ runVinScan: (...a: unknown[]) => runVinScan(...a) }));

import { runBatch } from "@/lib/vin-scan/canary-run";

describe("VIN SCAN canary partija", () => {
  beforeEach(() => runVinScan.mockReset());

  it("mnt.ee pārbauda bez releja keša, lai nakts canary nav viltus zaļš", async () => {
    runVinScan.mockResolvedValue([{ id: "mnt_ee", status: "found", summary: "2 nobraukumi" }]);
    const out = await runBatch(
      { vin: "U5YH6G17GNL050102", note: "", checks: [{ id: "mnt_ee", expect: "found" }] },
      Date.now() + 600_000,
      new Set(),
    );
    expect(runVinScan).toHaveBeenCalledWith(expect.objectContaining({ noCache: true, sourceIds: ["mnt_ee"] }));
    expect(out.mnt_ee?.state).toBe("ok");
  });
});
