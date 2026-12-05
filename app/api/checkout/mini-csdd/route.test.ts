/**
 * POST /api/checkout/mini-csdd: MINI apstiprinājuma modāļa variants (CSDD mockots).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { emptyCsddTechData } from "@/lib/csdd-tech-data";

const VIN_WARN = "WBATEST0000000001";
const VIN_RECENT = "WBATEST0000000002";
const VIN_OLD = "WBATEST0000000003";
const VIN_CACHE = "WBATEST0000000004";
const VIN_ERROR = "WBATEST0000000005";

vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: vi.fn(async () => ({ ok: true, retryAfterSec: 60 })),
}));
vi.mock("@/lib/csdd-tech-data-counted", () => ({
  fetchCsddTechDataCounted: vi.fn(),
}));

import { fetchCsddTechDataCounted } from "@/lib/csdd-tech-data-counted";
import { POST } from "@/app/api/checkout/mini-csdd/route";

function post(body: Record<string, unknown>, ip = "10.70.0.1"): Promise<Response> {
  return POST(
    new Request("https://www.provin.lv/api/checkout/mini-csdd", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": ip },
      body: JSON.stringify(body),
    }),
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("POST /api/checkout/mini-csdd", () => {
  it("nederīgs JSON vai VIN atgriež normal (pirkumu nebloķē)", async () => {
    expect((await post({})).status).toBe(200);
    expect(await (await post({})).json()).toEqual({ variant: "normal" });
    expect((await post({ vin: "abc" })).status).toBe(200);
    expect(fetchCsddTechDataCounted).not.toHaveBeenCalled();
  });

  it("CSDD nav ieraksta - warning", async () => {
    vi.mocked(fetchCsddTechDataCounted).mockResolvedValue({
      found: false,
      message: "CSDD reģistrā šāds numurs netika atrasts",
    });
    const res = await post({ vin: VIN_WARN });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ variant: "warning" });
    expect(fetchCsddTechDataCounted).toHaveBeenCalledWith(
      VIN_WARN,
      "checkout",
      expect.objectContaining({ timeoutMs: expect.any(Number) }),
    );
  });

  it("nesena pirmā reģistrācija - warning", async () => {
    const data = emptyCsddTechData();
    data.firstRegistrationIso = "2025-06-01";
    vi.mocked(fetchCsddTechDataCounted).mockResolvedValue({ found: true, data, message: "ok" });
    const res = await post({ vin: VIN_RECENT });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ variant: "warning" });
  });

  it("ilgtermiņa auto - normal", async () => {
    const data = emptyCsddTechData();
    data.firstRegistrationIso = "2015-01-01";
    vi.mocked(fetchCsddTechDataCounted).mockResolvedValue({ found: true, data, message: "ok" });
    const res = await post({ vin: VIN_OLD });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ variant: "normal" });
  });

  it("CSDD izņēmums neatgriež 5xx - normal", async () => {
    vi.mocked(fetchCsddTechDataCounted).mockRejectedValue(new Error("relay_down"));
    const res = await post({ vin: VIN_ERROR });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ variant: "normal" });
  });

  it("otrais pieprasījums ar to pašu VIN izmanto kešu (bez atkārtota CSDD)", async () => {
    const data = emptyCsddTechData();
    data.firstRegistrationIso = "2015-01-01";
    vi.mocked(fetchCsddTechDataCounted).mockResolvedValue({ found: true, data, message: "ok" });
    await post({ vin: VIN_CACHE });
    await post({ vin: VIN_CACHE });
    expect(fetchCsddTechDataCounted).toHaveBeenCalledTimes(1);
  });
});