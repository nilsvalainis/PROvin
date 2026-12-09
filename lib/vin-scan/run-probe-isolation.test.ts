import { beforeEach, describe, expect, it, vi } from "vitest";

const probeCalls: string[] = [];

vi.mock("server-only", () => ({}));
vi.mock("@/lib/source-health-store", () => ({
  readSourceHealth: async () => ({ sources: {} }),
  recordSourceOutcomes: async () => undefined,
}));
vi.mock("@/lib/vin-scan/listings-page-relay", () => ({
  withVinScanRelayDedupe: <T>(fn: () => Promise<T>) => fn(),
}));
vi.mock("@/lib/vin-scan/probes", async () => {
  const { buildVinScanIndicator } = await import("@/lib/vin-scan/types");
  return {
    sourceNeedsInput: () => null,
    vinScanProbeFor: (id: string) => async (ctx: { vin: string }) => {
      probeCalls.push(id);
      if (id === "tjekbil") throw new Error("tīkla kļūda");
      return buildVinScanIndicator(id as never, ctx.vin, { status: "found", summary: "ok" });
    },
  };
});

import { runVinScan } from "@/lib/vin-scan/run";

const VIN = "1HGBH41JXMN109186";

describe("runVinScan: avota kļūda", () => {
  beforeEach(() => {
    probeCalls.length = 0;
  });

  it("nesagrauj visu skenējumu - pārējie avoti atgriežas", async () => {
    const rows = await runVinScan({ vin: VIN, sourceIds: ["vin_decode", "tjekbil", "mnt_ee"], ignoreBreaker: true });
    expect(probeCalls.sort()).toEqual(["mnt_ee", "tjekbil", "vin_decode"]);
    expect(rows.find((r) => r.id === "tjekbil")?.status).toBe("unknown");
    expect(rows.find((r) => r.id === "mnt_ee")?.status).toBe("found");
    expect(rows.find((r) => r.id === "vin_decode")?.status).toBe("found");
  });
});