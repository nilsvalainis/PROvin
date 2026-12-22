/** f) Manuāls pasūtījums: CSDD bezmaksas ielase + sludinājums (ja ir saite) + VIN SCAN. Nekā maksas. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { OrderDraftState } from "@/lib/admin-order-draft-types";

const h = vi.hoisted(() => ({
  draft: null as unknown,
  rev: 1,
  csdd: vi.fn(),
  history: vi.fn(),
  page: vi.fn(),
  vinSource: vi.fn(),
  scan: vi.fn(),
  ingest: vi.fn(),
  duringFetch: null as null | (() => void),
  after: [] as (() => unknown)[],
}));
vi.mock("server-only", () => ({}));
vi.mock("next/server", async (orig) => ({ ...((await orig()) as object), after: (f: () => unknown) => void h.after.push(f) }));
vi.mock("@/lib/admin-auth", () => ({ getAdminSession: async () => ({ ok: true }) }));
vi.mock("@/lib/order-dropbox", () => ({ ensureOrderDropboxFolderSafe: async () => null }));
vi.mock("@/lib/dealer-manual-data-sync", () => ({ syncDealerJobWithDraftData: async () => null }));
vi.mock("@/lib/csdd-tech-data-counted", () => ({ fetchCsddTechDataCounted: h.csdd }));
vi.mock("@/lib/listing-price-history", () => ({ fetchListingPriceHistory: h.history }));
vi.mock("@/lib/listing-scrape-server", () => ({ fetchListingAiSnapshot: h.page }));
vi.mock("@/lib/vin-sources", () => ({ fetchVinSource: h.vinSource }));
vi.mock("@/lib/order-vin-scan-run", () => ({ runOrderFreeVinScan: h.scan }));
vi.mock("@/lib/admin-manual-orders", async (orig) => ({
  ...((await orig()) as object),
  createManualOrder: async () => ({ ok: true, record: { id: MANUAL } }),
}));
vi.mock("@/lib/admin-order-draft-store", () => ({
  isSafeOrderDraftSessionId: () => true,
  isOrderDraftStorageDurable: () => true,
  readOrderDraft: async () => h.draft && structuredClone({ ...(h.draft as object), workspaceRevision: h.rev }),
  upsertOrderDraftAutoIngest: h.ingest,
  upsertOrderDraftVinScan: async () => ({ ok: true }),
  patchOrderDraft: async (_id: string, patch: Partial<OrderDraftState>, opts: { expectedWorkspaceRevision?: number } = {}) => {
    if (patch.workspace && opts.expectedWorkspaceRevision != null && opts.expectedWorkspaceRevision !== h.rev) return { ok: false, error: "stale_revision", currentRevision: h.rev };
    const prev = (h.draft ?? {}) as Partial<OrderDraftState>;
    h.draft = { ...prev, orderEdits: { ...prev.orderEdits, ...patch.orderEdits }, ...(patch.workspace ? { workspace: patch.workspace } : {}) };
    if (patch.workspace) h.rev += 1;
    return { ok: true, updatedAt: "2026-12-22T10:00:00Z", workspaceRevision: h.rev };
  },
}));

import { PATCH } from "@/app/api/admin/order-draft/route";
import { POST } from "@/app/api/admin/manual-orders/route";
import { createDefaultSourceBlocks, type WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";
import { emptyCsddTechData } from "@/lib/csdd-tech-data";
import { runManualOrderFreeIntake } from "@/lib/manual-order-free-intake";

const MANUAL = "manual_order_1795000000_abcdef";
const VIN = "WVWZZZ1JZXW000001";
const URL_SS = "https://www.ss.com/msg/lv/transport/cars/volkswagen/golf-4/paraugs.html";
const blocks = () => (h.draft as OrderDraftState).workspace!.sourceBlocks as WorkspaceSourceBlocks;
const runAfter = async () => {
  for (const f of h.after.splice(0)) await f();
};
const patchReq = (sessionId: string, orderEdits: Record<string, string>) =>
  PATCH(new Request("http://localhost/x", { method: "PATCH", body: JSON.stringify({ sessionId, orderEdits }) }));

beforeEach(() => {
  h.draft = { sessionId: MANUAL, updatedAt: "", orderEdits: {}, workspace: null };
  h.rev = 0;
  h.after = [];
  for (const f of [h.csdd, h.history, h.page, h.vinSource, h.scan, h.ingest]) f.mockReset();
  h.csdd.mockImplementation(async () => ({
    found: true,
    message: "ok",
    data: { ...emptyCsddTechData(), vin: VIN, registrationNumber: "AB1234", make: "VW", model: "GOLF", year: "2001", firstRegistrationIso: "2001-05-04" },
  }));
  h.history.mockResolvedValue({ found: false, message: "nav", rows: [], durationDays: 0, oldestDate: "", newestDate: "", priceChangeEur: 0, listingUrl: null });
  h.page.mockResolvedValue({ ok: true, host: "ss.com", url: URL_SS, pageTitle: "VW Golf", description: "Pārdod VW Golf labā stāvoklī", options: [], photoCount: 3, priceChanges: [], daysListed: null, postedDateRaw: null, currentKm: null, currentPriceEur: null, fetchedAt: "2026-12-22T10:00:00Z" });
  h.scan.mockResolvedValue({ ok: true });
  h.ingest.mockResolvedValue({ ok: true });
  vi.stubEnv("CAPSOLVER_API_KEY", "x".repeat(20));
});

describe("runManualOrderFreeIntake", () => {
  it("VIN: ielasa CSDD, tad VIN SCAN ar CSDD numurzīmi un datumu", async () => {
    await runManualOrderFreeIntake(MANUAL, { vin: VIN });
    expect(h.csdd).toHaveBeenCalledTimes(1);
    expect(blocks().csdd.registry).toBeTruthy();
    expect(h.scan).toHaveBeenCalledWith(MANUAL, expect.objectContaining({ vin: VIN, firstRegDate: "04.05.2001", plates: expect.objectContaining({ lv: "AB1234" }) }));
    expect(h.page).not.toHaveBeenCalled();
    expect(h.history).not.toHaveBeenCalled();
  });

  it("ar sludinājuma saiti: ielasa arī sludinājumu; bez maksas captcha un ārzemju reģistriem", async () => {
    await runManualOrderFreeIntake(MANUAL, { vin: VIN, listingUrl: URL_SS });
    expect(blocks().listing_analysis.listingPasteRaw).toContain("Pārdod VW Golf");
    expect(h.history).toHaveBeenCalledWith(URL_SS, undefined, { freeOnly: true });
    expect(h.vinSource).not.toHaveBeenCalled();
  });

  it("CSDD kļūda neaptur sludinājumu un VIN SCAN", async () => {
    h.csdd.mockRejectedValue(new Error("relejs"));
    await runManualOrderFreeIntake(MANUAL, { vin: VIN, listingUrl: URL_SS });
    expect(blocks().listing_analysis.listingPasteRaw).toContain("Pārdod VW Golf");
    expect(h.scan).toHaveBeenCalledTimes(1);
  });

  it("operatora ievadītais ielases laikā netiek pārrakstīts", async () => {
    h.csdd.mockImplementationOnce(async () => {
      const b = createDefaultSourceBlocks();
      b.csdd = { ...b.csdd, comments: "Nila piezīme" };
      h.draft = { ...(h.draft as object), workspace: { sourceBlocks: b, iriss: "Teksts", apskatesPlāns: "", tehniskoRiskuAnalize: "", cenasAtbilstiba: "", previewConfirmed: false } };
      h.rev += 1;
      return { found: true, message: "ok", data: { ...emptyCsddTechData(), vin: VIN, make: "VW", model: "GOLF" } };
    });
    await runManualOrderFreeIntake(MANUAL, { vin: VIN, listingUrl: URL_SS });
    expect(blocks().csdd.comments).toBe("Nila piezīme");
    expect((h.draft as OrderDraftState).workspace!.iriss).toBe("Teksts");
    expect(blocks().listing_analysis.listingPasteRaw).toContain("Pārdod VW Golf");
  });

  it("tikai sludinājuma saite (VIN vēl nav): sludinājums jā, CSDD un VIN SCAN nē", async () => {
    await runManualOrderFreeIntake(MANUAL, { vin: "", listingUrl: URL_SS });
    expect(blocks().listing_analysis.listingPasteRaw).toContain("Pārdod VW Golf");
    expect(h.csdd).not.toHaveBeenCalled();
    expect(h.scan).not.toHaveBeenCalled();
  });
});

describe("kur tas sākas", () => {
  it("jauns manuāls pasūtījums ar VIN", async () => {
    const res = await POST(new Request("http://localhost/x", { method: "POST", body: JSON.stringify({ vin: VIN, indicators: [] }) }));
    expect(res.status).toBe(200);
    await runAfter();
    expect(h.csdd).toHaveBeenCalledTimes(1);
    expect(h.scan).toHaveBeenCalledTimes(1);
  });

  it("VIN un pēc tam saite ierakstīti pasūtījuma lapā; atkārtota saglabāšana neko nepalaiž", async () => {
    await patchReq(MANUAL, { vin: VIN });
    await runAfter();
    expect([h.csdd.mock.calls.length, h.scan.mock.calls.length, h.page.mock.calls.length]).toEqual([1, 1, 0]);
    await patchReq(MANUAL, { listingUrl: URL_SS });
    await runAfter();
    expect([h.csdd.mock.calls.length, h.page.mock.calls.length]).toEqual([1, 1]);
    await patchReq(MANUAL, { vin: VIN, listingUrl: URL_SS });
    await runAfter();
    expect([h.csdd.mock.calls.length, h.page.mock.calls.length]).toEqual([1, 1]);
  });

  it("apmaksātam Stripe pasūtījumam VIN labojums palaiž tikai VIN SCAN, kā līdz šim", async () => {
    await patchReq("cs_test_apmaksats", { vin: VIN });
    await runAfter();
    expect(h.scan).toHaveBeenCalledTimes(1);
    expect(h.csdd).not.toHaveBeenCalled();
  });
});
