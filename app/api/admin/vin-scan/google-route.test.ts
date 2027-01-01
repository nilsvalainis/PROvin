import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  after: () => undefined,
}));
const auth = vi.hoisted(() => ({ actor: { kind: "admin" } as { kind: string } | undefined }));
vi.mock("@/lib/staff-auth", () => ({ requireIrissSectionApi: async () => ({ ok: true, actor: auth.actor }) }));
vi.mock("@/lib/source-health-store", () => ({ recordSourceOutcomes: async () => undefined }));
vi.mock("@/lib/csdd-tech-data-counted", () => ({ fetchCsddTechDataCounted: async () => null }));
vi.mock("@/lib/vin-scan/monitor-store", () => ({ trackVinScanBrowserImport: () => undefined }));

const google = vi.hoisted(() => ({ run: vi.fn(async (vin: string) => ({ id: "google_vin", status: "none", summary: "nav datu", vin })) }));
vi.mock("@/lib/vin-scan/google-vin-probe", () => ({ runGoogleVinSource: google.run }));
const shared = vi.hoisted(() => ({ run: vi.fn(async () => ({ plates: {}, scannedAt: "x", indicators: [], scanned: [] })) }));
vi.mock("@/lib/vin-scan/shared-scan", () => ({ runSharedVinScan: shared.run }));
vi.mock("@/lib/vin-scan/run", () => ({
  runVinScan: async () => [],
  sanitizeVinScanPaidSourceIds: () => [],
  sanitizeVinScanSourceIds: () => undefined,
}));

import { POST } from "@/app/api/admin/vin-scan/route";

const VIN = "ZZZFAKE0000000001";
const post = (body: Record<string, unknown>) =>
  POST(new Request("http://localhost/api/admin/vin-scan", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }));

describe("POST /api/admin/vin-scan: Google (precīzs VIN)", () => {
  beforeEach(() => {
    google.run.mockClear();
    shared.run.mockClear();
    auth.actor = { kind: "admin" };
  });

  it("admins, viens avots, derīgs VIN: viens izsaukums, parastā skenēšana neskrien", async () => {
    const res = await post({ vin: VIN, sources: ["google_vin"] });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { indicators: { id: string }[]; cached: boolean };
    expect(body.indicators.map((r) => r.id)).toEqual(["google_vin"]);
    expect(google.run).toHaveBeenCalledTimes(1);
    expect(google.run).toHaveBeenCalledWith(VIN);
    expect(shared.run).not.toHaveBeenCalled();
  });

  it("darbinieks (nav admins): 403, nekas netiek izsaukts", async () => {
    auth.actor = { kind: "staff" };
    expect((await post({ vin: VIN, sources: ["google_vin"] })).status).toBe(403);
    auth.actor = undefined;
    expect((await post({ vin: VIN, sources: ["google_vin"] })).status).toBe(403);
    expect(google.run).not.toHaveBeenCalled();
  });

  it("kopā ar citiem avotiem vai bez derīga VIN: 400, nekas netiek izsaukts", async () => {
    expect((await post({ vin: VIN, sources: ["google_vin", "csdd"] })).status).toBe(400);
    expect((await post({ vin: "abc", plates: { lv: "AB1234" }, sources: ["google_vin"] })).status).toBe(400);
    expect(google.run).not.toHaveBeenCalled();
    expect(shared.run).not.toHaveBeenCalled();
  });

  it("parasts pieprasījums bez google_vin Google nesauc", async () => {
    await post({ vin: VIN, force: true });
    expect(google.run).not.toHaveBeenCalled();
  });
});
