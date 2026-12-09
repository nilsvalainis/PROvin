/**
 * Maršrutu integrācijas līgums: /api/admin/vin-scan, /api/admin/order-vin-scan.
 * Netestē importa sacensību (sk. vin-scan-route-import-race.test.ts), maksas avotu
 * sanitize detaļas (auto-flow-paid-sources, run-paid-opt-in, free-sources) vai jūdžu parseri (parse-stat-vin).
 */
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { defaultVinScanSourceIds } from "@/lib/vin-scan/catalog";
import { VIN_SCAN_PAID_SOURCE_IDS } from "@/lib/vin-scan/free-sources";
import { emptyVinScanPlates } from "@/lib/vin-scan/plates";
const VIN = "1HGBH41JXMN109186";
const BAD_VIN = "NOT_A_VIN";

const shared = vi.hoisted(() => ({
  calls: [] as Array<Record<string, unknown>>,
  impl: async (input: Record<string, unknown>) => {
    shared.calls.push(input);
    return {
      vin: String(input.vin ?? VIN),
      plates: input.plates ?? emptyVinScanPlates(),
      scannedAt: "2026-12-04T10:00:00.000Z",
      indicators: [{ id: "vin_decode", label: "WMI", country: "US", status: "found", summary: "ok", detail: "", openUrl: null }],
      scanned: [{ id: "vin_decode", label: "WMI", country: "US", status: "found", summary: "ok", detail: "", openUrl: null }],
    };
  },
}));

const orderScan = vi.hoisted(() => ({
  calls: [] as unknown[],
  impl: async (...args: unknown[]) => {
    orderScan.calls.push(args);
    return { ok: true, vin: VIN };
  },
}));

vi.mock("server-only", () => ({}));
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  after: (fn: () => unknown) => {
    void fn();
  },
}));
vi.mock("@/lib/staff-auth", () => ({
  requireIrissSectionApi: async () => ({ ok: true, actor: { kind: "admin" } }),
}));
vi.mock("@/lib/admin-auth", () => ({ getAdminSession: async () => true }));
vi.mock("@/lib/source-health-store", () => ({ recordSourceOutcomes: async () => undefined }));
vi.mock("@/lib/csdd-tech-data-counted", () => ({ fetchCsddTechDataCounted: async () => null }));
vi.mock("@/lib/vin-scan/shared-scan", () => ({
  runSharedVinScan: (input: Record<string, unknown>) => shared.impl(input),
}));
vi.mock("@/lib/vin-scan/store", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/vin-scan/store")>();
  return {
    ...actual,
    readVinScanSnapshot: async () => null,
    writeVinScanSnapshot: async () => undefined,
    listVinScanHistory: async () => [],
  };
});
vi.mock("@/lib/admin-order-draft-store", () => ({
  readOrderDraft: async () => ({ orderEdits: { vin: VIN } }),
  upsertOrderDraftVinScan: async () => ({ ok: true }),
}));
vi.mock("@/lib/order-vin-scan-run", () => ({
  runOrderFreeVinScan: (...args: unknown[]) => orderScan.impl(...args),
}));

import { GET as vinScanGet, POST as vinScanPost } from "@/app/api/admin/vin-scan/route";
import { POST as orderVinScanPost } from "@/app/api/admin/order-vin-scan/route";

const dir = mkdtempSync(path.join(os.tmpdir(), "vin-scan-route-int-"));

function vinScanPostReq(body: Record<string, unknown>) {
  return vinScanPost(
    new Request("http://localhost/api/admin/vin-scan", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}

function orderVinScanPostReq(body: Record<string, unknown>) {
  return orderVinScanPost(
    new Request("http://localhost/api/admin/order-vin-scan", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}

describe("GET /api/admin/vin-scan", () => {
  it("nederīgs VIN - 400", async () => {
    const res = await vinScanGet(new Request(`http://localhost/api/admin/vin-scan?vin=${BAD_VIN}`));
    expect(res.status).toBe(400);
    expect((await res.json()) as { error: string }).toMatchObject({ error: "invalid_vin" });
  });
});

describe("POST /api/admin/vin-scan - avoti un maksas", () => {
  beforeAll(() => {
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");
    vi.stubEnv("VIN_SCAN_DIR", dir);
    vi.stubEnv("VERCEL", "");
    vi.stubEnv("THECARAPI_API_KEY", "");
    vi.stubEnv("THECARAPI_VIN_SCAN_ENABLED", "");
  });
  beforeEach(() => {
    shared.calls.length = 0;
  });
  afterAll(() => {
    vi.unstubAllEnvs();
    rmSync(dir, { recursive: true, force: true });
  });

  it("nederīgs VIN bez numura un sludinājuma - 400", async () => {
    const res = await vinScanPostReq({ vin: BAD_VIN });
    expect(res.status).toBe(400);
    expect(shared.calls).toHaveLength(0);
  });

  it("noklusējuma skenējums: tikai pipeline bezmaksas avoti, bez stat.vin un maksas API", async () => {
    const defaults = defaultVinScanSourceIds();
    expect(defaults).not.toContain("stat_vin");
    for (const id of VIN_SCAN_PAID_SOURCE_IDS) expect(defaults, id).not.toContain(id);

    const res = await vinScanPostReq({ vin: VIN, force: true });
    expect(res.status).toBe(200);
    const last = shared.calls.at(-1)!;
    expect(last.sourceIds).toEqual(defaults);
    expect(last.allowPaid).toEqual([]);
  });

  it("maksas avoti POST sarakstā bez paidSources netiek palaisti", async () => {
    const paid = ["joj_copart_iaai", "carvertical", "speckr", "oneauto", "thecarapi_eu"] as const;
    const res = await vinScanPostReq({ vin: VIN, force: true, sources: [...paid, "csdd", "stat_vin"] });
    expect(res.status).toBe(200);
    const ids = (shared.calls.at(-1)?.sourceIds ?? []) as string[];
    expect(ids).toEqual(["csdd"]);
    expect(ids).not.toContain("stat_vin");
    for (const id of paid) expect(ids, id).not.toContain(id);
  });

  it("JoJ tikai ar paidSources (admin ķeksis «Ātrā pārbaude»)", async () => {
    const res = await vinScanPostReq({
      vin: VIN,
      force: true,
      sources: ["joj_copart_iaai", "tjekbil"],
      paidSources: ["joj_copart_iaai"],
    });
    expect(res.status).toBe(200);
    const last = shared.calls.at(-1)!;
    expect(last.allowPaid).toEqual(["joj_copart_iaai"]);
    expect(last.sourceIds).toEqual(["joj_copart_iaai", "tjekbil"]);
  });
});

describe("POST /api/admin/order-vin-scan - PRO auto skenējums", () => {
  beforeEach(() => {
    orderScan.calls.length = 0;
  });

  it("nederīgs VIN - 400, skenējums netiek palaists", async () => {
    const res = await orderVinScanPostReq({ sessionId: "cs_test_session", vin: BAD_VIN });
    expect(res.status).toBe(400);
    expect((await res.json()) as { error: string }).toMatchObject({ error: "invalid_vin" });
    expect(orderScan.calls).toHaveLength(0);
  });

  it("derīgs VIN palaiž tikai bezmaksas pasūtījuma skenējumu (runOrderFreeVinScan)", async () => {
    const res = await orderVinScanPostReq({ sessionId: "cs_test_session", vin: VIN, force: true });
    expect(res.status).toBe(200);
    expect(orderScan.calls).toHaveLength(1);
    const args = orderScan.calls[0] as [string, Record<string, unknown>];
    expect(args[0]).toBe("cs_test_session");
    expect(args[1]).toMatchObject({ vin: VIN, force: true });
    expect(args[1].sourceIds).toBeUndefined();
  });

  it("viens avots «Pārskenēt» nodod sourceIds un sourceRescan (maksas ID filtrē runOrderFreeVinScan)", async () => {
    const res = await orderVinScanPostReq({
      sessionId: "cs_test_session",
      vin: VIN,
      sourceId: "csdd",
      force: true,
    });
    expect(res.status).toBe(200);
    const call = orderScan.calls[0] as [string, Record<string, unknown>] | undefined;
    const payload = call?.[1] ?? {};
    expect(payload.sourceIds).toEqual(["csdd"]);
    expect(payload.sourceRescan).toBe(true);
  });
});