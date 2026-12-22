import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

/** Viltoti dati. */
const VIN = "WF0XXXGCDX7A12345";
const SESSION = "cs_test_fake_rescan_0002";

let draft: Record<string, unknown> | null = null;
const upserts: unknown[] = [];
vi.mock("@/lib/admin-orders", () => ({ getCheckoutSessionDetail: async () => ({ checkoutLine: "audits" }) }));
vi.mock("@/lib/admin-order-draft-store", () => ({
  isSafeOrderDraftSessionId: () => true,
  readOrderDraft: async () => draft,
  upsertOrderDraftVinScan: async (_sid: string, rec: unknown) => {
    upserts.push(rec);
    draft = { ...(draft ?? {}), vinScan: rec };
    return { ok: true };
  },
}));
let snapshot: Record<string, unknown> | null = null;
const snapshotWrites: { plates: Record<string, string> }[] = [];
vi.mock("@/lib/vin-scan/store", () => ({
  readVinScanSnapshot: async () => snapshot,
  writeVinScanSnapshot: async (s: { plates: Record<string, string> }) => void snapshotWrites.push(s),
}));
vi.mock("@/lib/source-health-store", () => ({ recordSourceOutcomes: async () => undefined }));

const runVinScan = vi.fn();
vi.mock("@/lib/vin-scan/run", () => ({ runVinScan: (...a: unknown[]) => runVinScan(...a) }));
const applyVinSourceRescanToOrderDraft = vi.fn();
vi.mock("@/lib/order-vin-scan-block-refresh", async () => {
  const real = await import("@/lib/order-vin-scan");
  return {
    isOrderRescanRegistrySourceId: real.isOrderVinScanBlockRefreshId,
    applyVinSourceRescanToOrderDraft: (...a: unknown[]) => applyVinSourceRescanToOrderDraft(...a),
  };
});
const fetchVinSource = vi.fn();
vi.mock("@/lib/vin-sources", () => ({ fetchVinSource: (...a: unknown[]) => fetchVinSource(...a) }));

import { runOrderFreeVinScan } from "@/lib/order-vin-scan-run";
import { parseOrderVinScanRecord } from "@/lib/order-vin-scan";
import { emptyVinSourceResult } from "@/lib/vin-sources/types";

function row(id: string, status: string) {
  return { id, label: id, status, summary: "", openUrl: "" };
}

describe("runOrderFreeVinScan - viena avota «Pārskenēt» (03.12)", () => {
  beforeEach(() => {
    draft = null;
    upserts.length = 0;
    snapshot = null;
    snapshotWrites.length = 0;
    runVinScan.mockReset();
    applyVinSourceRescanToOrderDraft.mockReset();
    fetchVinSource.mockReset();
  });

  it("mnt_ee: zonde bez keša, tās rezultāts atjauno bloku, ierakstā blockRefresh", async () => {
    const result = { ...emptyVinSourceResult("mnt_ee", VIN, "Atrasts"), found: true };
    runVinScan.mockImplementation(async (input: { onVinSourceResult?: (r: unknown) => void }) => {
      input.onVinSourceResult?.(result);
      return [row("mnt_ee", "found")];
    });
    const refresh = { sourceId: "mnt_ee", at: "2026-12-03T12:05:00.000Z", applied: true, kept: [], note: "Bloks atjaunots 14:05" };
    applyVinSourceRescanToOrderDraft.mockResolvedValue(refresh);

    const out = await runOrderFreeVinScan(SESSION, { vin: VIN, force: true, sourceIds: ["mnt_ee"], sourceRescan: true });

    expect(out.ok).toBe(true);
    expect(runVinScan.mock.calls[0]![0]).toMatchObject({ noCache: true, sourceIds: ["mnt_ee"] });
    expect(applyVinSourceRescanToOrderDraft).toHaveBeenCalledWith(SESSION, "mnt_ee", result);
    expect(fetchVinSource).not.toHaveBeenCalled();
    const saved = parseOrderVinScanRecord(upserts.at(-1));
    expect(saved?.status).toBe("done");
    expect(saved?.blockRefresh).toEqual(refresh);
  });

  it("tjekbil: zonde pilno rezultātu nedod - nolasa atsevišķi bez keša", async () => {
    runVinScan.mockResolvedValue([row("tjekbil", "found")]);
    const result = { ...emptyVinSourceResult("tjekbil", VIN, "ok"), found: true };
    fetchVinSource.mockResolvedValue(result);
    applyVinSourceRescanToOrderDraft.mockResolvedValue({ sourceId: "tjekbil", at: "x", applied: true, kept: [], note: "ok" });
    await runOrderFreeVinScan(SESSION, { vin: VIN, force: true, sourceIds: ["tjekbil"], sourceRescan: true });
    expect(fetchVinSource).toHaveBeenCalledWith("tjekbil", VIN, "", { noCache: true });
    expect(applyVinSourceRescanToOrderDraft).toHaveBeenCalledWith(SESSION, "tjekbil", result);
  });

  it("pilna skenēšana un ne-reģistra avots - bloku neaiztiek, kešu neapiet", async () => {
    runVinScan.mockResolvedValue([row("mnt_ee", "found")]);
    await runOrderFreeVinScan(SESSION, { vin: VIN, force: true });
    expect(runVinScan.mock.calls[0]![0]).not.toHaveProperty("noCache");
    runVinScan.mockResolvedValue([row("bid_cars", "found")]);
    await runOrderFreeVinScan(SESSION, { vin: VIN, force: true, sourceIds: ["bid_cars"], sourceRescan: true });
    expect(runVinScan.mock.calls[1]![0]).toMatchObject({ noCache: true });
    expect(applyVinSourceRescanToOrderDraft).not.toHaveBeenCalled();
    expect(parseOrderVinScanRecord(upserts.at(-1))?.blockRefresh).toBeUndefined();
  });
});

describe("ārvalstu numurs pasūtījuma skenēšanā - kā kopējā maršrutā", () => {
  const NO_PLATES = { lv: "", nl: "", lt: "", fi: "", uk: "", se: "" };
  beforeEach(() => {
    draft = null;
    snapshotWrites.length = 0;
    runVinScan.mockReset().mockResolvedValue([row("dvsa_mot", "found")]);
  });

  it("«Ātrajā pārbaudē» ievadītos numurus lieto un nepārraksta ar tukšiem", async () => {
    snapshot = { vin: VIN, plates: { ...NO_PLATES, uk: "AB12CDE", se: "ABC123" }, scannedAt: "x", indicators: [] };
    await runOrderFreeVinScan(SESSION, { vin: VIN, force: true, plates: { ...NO_PLATES, lv: "AB1234" } });
    const want = { ...NO_PLATES, lv: "AB1234", uk: "AB12CDE", se: "ABC123" };
    expect(runVinScan.mock.calls[0]![0]).toMatchObject({ plates: want });
    expect(snapshotWrites[0]!.plates).toEqual(want);
  });

  it("pieprasījumā dots numurs ir svarīgāks; cita VIN momentuzņēmumu neņem", async () => {
    snapshot = { vin: VIN, plates: { ...NO_PLATES, uk: "AB12CDE" }, scannedAt: "x", indicators: [] };
    await runOrderFreeVinScan(SESSION, { vin: VIN, force: true, plates: { ...NO_PLATES, uk: "XY99ZZZ" } });
    expect(runVinScan.mock.calls[0]![0]).toMatchObject({ plates: { uk: "XY99ZZZ" } });
    snapshot = { vin: "WF0XXXGCDX7A99999", plates: { ...NO_PLATES, lt: "ABC123" }, scannedAt: "x", indicators: [] };
    await runOrderFreeVinScan(SESSION, { vin: VIN, force: true });
    expect(runVinScan.mock.calls[1]![0]).toMatchObject({ plates: NO_PLATES });
  });
});
