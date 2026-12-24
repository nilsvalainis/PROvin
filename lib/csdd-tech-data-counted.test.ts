import { beforeEach, describe, expect, it, vi } from "vitest";

const fetchCsddTechData = vi.fn();
const csddUsage = vi.fn();
const recordVinCheckEvent = vi.fn();

vi.mock("server-only", () => ({}));
vi.mock("@/lib/csdd-tech-data", () => ({ fetchCsddTechData: (...a: unknown[]) => fetchCsddTechData(...a) }));
vi.mock("@/lib/vin-check-stats-store", () => ({
  csddUsage: () => csddUsage(),
  recordVinCheckEvent: (...a: unknown[]) => recordVinCheckEvent(...a),
}));

import { fetchCsddTechDataCounted } from "@/lib/csdd-tech-data-counted";
import { CSDD_MONTH_CHECKOUT_STOP, CSDD_MONTH_CONTRACT } from "@/lib/vin-dekoders-plate";

const FOUND = { found: true, data: { make: "VW" }, message: "ok" };

describe("fetchCsddTechDataCounted mēneša griesti", () => {
  beforeEach(() => {
    fetchCsddTechData.mockReset().mockResolvedValue(FOUND);
    csddUsage.mockReset();
    recordVinCheckEvent.mockReset().mockResolvedValue(undefined);
  });

  it("publiskais zvans pirms apmaksas zem griestiem iet uz CSDD un tiek uzskaitīts", async () => {
    csddUsage.mockResolvedValue({ decoderToday: 0, monthTotal: 100 });
    const r = await fetchCsddTechDataCounted("AB1234", "checkout");
    expect(r.found).toBe(true);
    expect(fetchCsddTechData).toHaveBeenCalledTimes(1);
    expect(recordVinCheckEvent).toHaveBeenCalledWith({ type: "csdd", outcome: "found", caller: "checkout" });
  });

  it("pie griestiem publiskais zvans CSDD neizsauc un neuzskaita", async () => {
    csddUsage.mockResolvedValue({ decoderToday: 0, monthTotal: CSDD_MONTH_CHECKOUT_STOP });
    const r = await fetchCsddTechDataCounted("AB1234", "checkout");
    expect(r.found).toBe(false);
    expect(fetchCsddTechData).not.toHaveBeenCalled();
    expect(recordVinCheckEvent).not.toHaveBeenCalled();
  });

  it("griesti atstāj rezervi zem līguma apjoma", () => {
    expect(CSDD_MONTH_CHECKOUT_STOP).toBeLessThan(CSDD_MONTH_CONTRACT);
  });

  it("admin zvanus griesti neaptur", async () => {
    csddUsage.mockResolvedValue({ decoderToday: 0, monthTotal: CSDD_MONTH_CHECKOUT_STOP + 50 });
    const r = await fetchCsddTechDataCounted("AB1234", "admin");
    expect(r.found).toBe(true);
    expect(fetchCsddTechData).toHaveBeenCalledTimes(1);
  });

  it("ja uzskaiti nevar nolasīt, publiskais zvans notiek kā līdz šim", async () => {
    csddUsage.mockRejectedValue(new Error("blob"));
    const r = await fetchCsddTechDataCounted("AB1234", "checkout");
    expect(r.found).toBe(true);
  });
});
