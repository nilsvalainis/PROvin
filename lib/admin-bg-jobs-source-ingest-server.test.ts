import { beforeEach, describe, expect, it, vi } from "vitest";
import type { BgJob } from "@/lib/admin-bg-jobs-core";
import { createDefaultSourceBlocks, type WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";

const VIN = "WBA5R1C0XLFH42873";
const SID = "cs_test_ingest_srv";

const m = vi.hoisted(() => ({
  oneauto: vi.fn(),
  asv: vi.fn(),
  speckr: vi.fn(),
  write: vi.fn(),
  read: vi.fn(),
}));

vi.mock("@/lib/oneauto-manual-ingest", () => ({ runOneautoManualIngest: m.oneauto }));
vi.mock("@/lib/asv-manual-ingest", () => ({ runAsvManualIngest: m.asv }));
vi.mock("@/lib/speckr-manual-ingest", () => ({ runSpeckrManualIngest: m.speckr }));
vi.mock("@/lib/admin-order-draft-block-write", () => ({ writeOrderDraftBlock: m.write, readOrderDraftBlock: m.read }));

import { asvIngestHandler, oneautoIngestHandler, speckrIngestHandler } from "@/lib/admin-bg-jobs-source-ingest-server";

/** `writeOrderDraftBlock` aizstājējs: izsauc mutate ar noklusēto bloku un atceras rezultātu. */
let written: Partial<WorkspaceSourceBlocks> = {};
function writeOk() {
  m.write.mockImplementation(async (_sid: string, key: keyof WorkspaceSourceBlocks, mutate: (c: unknown, b: unknown) => unknown) => {
    const blocks = createDefaultSourceBlocks();
    const next = mutate(blocks[key], blocks);
    if (next == null) return { ok: true, written: false, attempts: 1 };
    (written as Record<string, unknown>)[key] = next;
    return { ok: true, written: true, workspaceRevision: 5, attempts: 1 };
  });
}

function job(type: string, input: Record<string, unknown>): BgJob {
  const at = "2026-12-02T20:00:00.000Z";
  return { id: "jx0000001", sessionId: SID, type, label: "", status: "committing", input, contentKey: "k", attempts: 0, maxAttempts: 1, createdAt: at, updatedAt: at, log: [] };
}

beforeEach(() => {
  vi.clearAllMocks();
  written = {};
  writeOk();
  m.read.mockImplementation(async (_sid: string, key: keyof WorkspaceSourceBlocks) => createDefaultSourceBlocks()[key]);
});

describe("oneauto_ingest", () => {
  const input = { vin: VIN, products: ["oe_service_history"], vinOverride: "" };

  it("pērk vienreiz un ieraksta melnrakstā (auto_records)", async () => {
    m.oneauto.mockResolvedValue({
      status: 200,
      body: { ok: true, vin: VIN, results: { oe_service_history: { ok: true, payload: { foo: 1 } } } },
    });
    const r = await oneautoIngestHandler.commit(job("oneauto_ingest", input));
    expect(m.oneauto).toHaveBeenCalledTimes(1);
    expect(m.oneauto).toHaveBeenCalledWith({ vin: VIN, products: ["oe_service_history"], sessionId: SID });
    expect(r).toMatchObject({ title: "OneAuto: dati ielasīti", errorCode: null, draftUpdated: true, draftBlocks: ["auto_records"], repeatFree: false });
    const ingest = written.auto_records?.oneautoIngest;
    expect(ingest?.lastFetchedVin).toBe(VIN);
    expect(ingest?.selectedProducts).toEqual(["oe_service_history"]);
    expect(ingest?.results.oe_service_history?.ok).toBe(true);
  });

  it("OEM vēl apstrādā -> rezultāts saglabāts, bez maksas (atkārtošana nav dublikāts)", async () => {
    m.oneauto.mockResolvedValue({ status: 202, body: { error: "pending", results: { oe_service_history: { ok: false, error: "pending", payload: null } } } });
    const r = await oneautoIngestHandler.commit(job("oneauto_ingest", input));
    expect(r).toMatchObject({ errorCode: "pending", repeatFree: true });
  });

  it("nav rezultātu (atslēga u.c.) -> melnrakstu nemaina", async () => {
    m.oneauto.mockResolvedValue({ status: 503, body: { error: "missing_oneauto_credentials" } });
    const r = await oneautoIngestHandler.commit(job("oneauto_ingest", input));
    expect(r).toMatchObject({ errorCode: "missing_oneauto_credentials", draftUpdated: false, repeatFree: true });
    expect(written.auto_records).toBeUndefined();
  });

  it("pēc pirkuma melnraksts neieraksta -> NEMET kļūdu (citādi «Mēģināt vēlreiz» pirktu vēlreiz)", async () => {
    m.oneauto.mockResolvedValue({ status: 200, body: { ok: true, results: { oe_service_history: { ok: true, payload: {} } } } });
    m.write.mockRejectedValueOnce(new Error("blob down"));
    const r = await oneautoIngestHandler.commit(job("oneauto_ingest", input));
    expect(r).toMatchObject({ draftUpdated: false, draftError: "blob down" });
    expect(String(r.detail)).toContain("neierakstījās");
    expect(m.oneauto).toHaveBeenCalledTimes(1);
  });

  it("neparedzēta kļūda pirms/pirkuma laikā tiek izmesta (kodols to atzīmē «nav zināms»)", async () => {
    m.oneauto.mockRejectedValue(new Error("socket hang up"));
    await expect(oneautoIngestHandler.commit(job("oneauto_ingest", input))).rejects.toThrow("socket hang up");
    expect(oneautoIngestHandler.commitFailureUncertain).toBe(true);
  });
});

describe("asv_ingest", () => {
  const input = { vin: VIN, products: ["vhr_lite"], reportId: "" };

  it("nav datu -> neraksta", async () => {
    m.asv.mockResolvedValue({ status: 200, body: { ok: true, results: { vhr_lite: { ok: false, error: "no_data" } } } });
    const r = await asvIngestHandler.commit(job("asv_ingest", input));
    expect(r).toMatchObject({ errorCode: "no_data", draftUpdated: false, repeatFree: true });
    expect(m.write).not.toHaveBeenCalled();
  });

  it("dati -> ASV bloks no avota, admina komentārs paliek", async () => {
    const fetched = { ...createDefaultSourceBlocks().asv, lastFetchedVin: VIN, comments: "avota" };
    m.read.mockResolvedValue({ ...createDefaultSourceBlocks().asv, comments: "admina" });
    m.write.mockImplementation(async (_s: string, key: "asv", mutate: (c: unknown) => unknown) => {
      written.asv = mutate({ ...createDefaultSourceBlocks().asv, comments: "admina" }) as WorkspaceSourceBlocks["asv"];
      return { ok: true, written: true, workspaceRevision: 3, attempts: 1 };
    });
    m.asv.mockResolvedValue({ status: 200, body: { ok: true, block: fetched, results: { vhr_lite: { ok: true } } } });
    const r = await asvIngestHandler.commit(job("asv_ingest", input));
    expect(r).toMatchObject({ errorCode: null, draftUpdated: true, draftBlocks: ["asv"], repeatFree: false });
    expect(written.asv?.lastFetchedVin).toBe(VIN);
    expect(written.asv?.comments).toBe("admina");
  });
});

describe("speckr_ingest", () => {
  it("ieraksta speckrSnapshot", async () => {
    m.speckr.mockResolvedValue({ status: 200, body: { ok: true, vin: VIN, fetchedAt: "2026-12-02T20:01:00.000Z", result: { outcome: "ok", lines: [] } } });
    const r = await speckrIngestHandler.commit(job("speckr_ingest", { vin: VIN }));
    expect(r).toMatchObject({ errorCode: null, draftUpdated: true, repeatFree: false });
    expect(written.auto_records?.speckrSnapshot).toMatchObject({ vin: VIN, fetchedAt: "2026-12-02T20:01:00.000Z" });
  });

  it("nav kredītu -> kļūdas kods, bez maksas", async () => {
    m.speckr.mockResolvedValue({ status: 402, body: { ok: false, error: "insufficient_credits", result: { outcome: "needs_payment" } } });
    const r = await speckrIngestHandler.commit(job("speckr_ingest", { vin: VIN }));
    expect(r).toMatchObject({ errorCode: "insufficient_credits", repeatFree: true, draftUpdated: false });
  });
});
