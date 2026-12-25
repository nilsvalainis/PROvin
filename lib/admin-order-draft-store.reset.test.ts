/**
 * 25.12 incidents: 7 s pēc veiksmīga saglabājuma serveris melnrakstu nolasīja kā «nav» un izveidoja jaunu ar
 * revīziju 1 - pazuda komentāri (`orderEdits`), rēķina numurs un VIN SCAN.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const blobs = new Map<string, string>();
const state = vi.hoisted(() => ({ mode: "ok" as "ok" | "missing" | "throw" | "truncated" }));
const SID = "cs_live_test_reset";
const PATH = `admin-order-drafts/${SID}.json`;

vi.mock("@vercel/blob", () => ({
  /** Kā īstajā krātuvē: bez `allowOverwrite` esošu failu nepārraksta, `ifMatch` jāsakrīt. */
  put: vi.fn(async (pathname: string, body: string, opts: { allowOverwrite?: boolean; ifMatch?: string }) => {
    const cur = blobs.get(pathname);
    if (cur !== undefined && !opts.allowOverwrite) throw new Error("This blob already exists");
    if (opts.ifMatch && opts.ifMatch !== `"${cur?.length}"`) throw new Error("Precondition failed: ETag mismatch.");
    blobs.set(pathname, body);
    return { pathname, etag: `"${body.length}"` };
  }),
  list: vi.fn(async ({ prefix }: { prefix: string }) => ({
    blobs: [...blobs.entries()]
      .filter(([k]) => k.startsWith(prefix))
      .map(([pathname, body]) => ({ pathname, size: body.length, uploadedAt: new Date() })),
    hasMore: false,
  })),
  del: vi.fn(async () => undefined),
  get: vi.fn(async (pathname: string) => {
    const body = blobs.get(pathname);
    if (pathname === PATH && state.mode === "throw") throw new Error("fetch failed");
    if (body === undefined || (pathname === PATH && state.mode === "missing")) return null;
    const out = pathname === PATH && state.mode === "truncated" ? body.slice(0, 50) : body;
    return { statusCode: 200, stream: new Response(out).body, blob: { etag: `"${body.length}"` } };
  }),
}));
vi.mock("@/lib/admin-stripe-cache", () => ({
  getStripeCheckoutSessionMeta: async () => ({ checkoutLine: "provin_audit" }),
}));
vi.mock("@/lib/admin-orders", () => ({ getCheckoutSessionDetail: async () => null }));
vi.mock("@/lib/admin-dashboard-draft-index", () => ({
  dashboardDraftEntryFromOrderEdits: () => ({}),
  upsertDashboardDraftIndexEntry: async () => undefined,
}));
vi.mock("@/lib/admin-ai-historical-context", () => ({ invalidateHistoricalReportsIndexCache: () => undefined }));
vi.mock("@/lib/admin-ai-order-context", () => ({ invalidateAiOrderContextCache: () => undefined }));
vi.mock("@/lib/admin-ai-aggregate-knowledge", () => ({
  recordAuditAggregateLearningFromDraft: async () => undefined,
  invalidateAuditLearningsCache: () => undefined,
}));

import { createDefaultSourceBlocks } from "@/lib/admin-source-blocks";
import type { OrderDraftWorkspaceBody } from "@/lib/admin-order-draft-types";
import { resetBlobRevisionThrottleForTests } from "@/lib/admin-order-draft-revisions-blob";
import {
  listOrderDraftRevisions,
  patchOrderDraft,
  readOrderDraftUncached,
  restoreOrderDraftRevision,
  upsertOrderDraftClientReportFields,
  upsertOrderDraftInvoiceFields,
} from "@/lib/admin-order-draft-store";
import { mergePdfVisibility } from "@/lib/pdf-visibility";

function ws(iriss: string): OrderDraftWorkspaceBody {
  return {
    sourceBlocks: createDefaultSourceBlocks(),
    iriss,
    apskatesPlāns: "Apskatīt slieksni",
    tehniskoRiskuAnalize: "",
    cenasAtbilstiba: "",
    previewConfirmed: false,
    pdfVisibility: mergePdfVisibility(undefined),
    pdfBannerInclude: {},
    manualBanners: [],
    vehicleAiExtraction: null,
    vehicleAiExtractionMeta: null,
  } as OrderDraftWorkspaceBody;
}

async function seed(): Promise<void> {
  await upsertOrderDraftInvoiceFields(SID, { invoiceNumber: "TEST-0001" });
  await patchOrderDraft(SID, { orderEdits: { mileageComment: "Nobraukuma komentārs" }, workspace: ws("Pirmais") });
  const r = await patchOrderDraft(SID, { workspace: ws("Otrais") }, { expectedWorkspaceRevision: 1 });
  expect(r.ok && r.workspaceRevision).toBe(2);
}

beforeEach(() => {
  blobs.clear();
  state.mode = "ok";
  resetBlobRevisionThrottleForTests();
  vi.stubEnv("ADMIN_ORDER_DRAFT_BLOB_PREFIX", "admin-order-drafts/");
  vi.stubEnv("BLOB_READ_WRITE_TOKEN", "vercel_blob_rw_test_fake");
  vi.stubEnv("ADMIN_ORDER_DRAFT_DIR", "off");
  vi.stubEnv("VERCEL", "");
  for (const m of ["warn", "info", "error"] as const) vi.spyOn(console, m).mockImplementation(() => undefined);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("esošs melnraksts nekad nekļūst par jaunu ar revīziju 1", () => {
  it.each(["missing", "throw", "truncated"] as const)("lasījums «%s»: saglabāšana atteikta, dati neskarti", async (mode) => {
    await seed();
    const before = blobs.get(PATH);
    state.mode = mode;
    const r = await patchOrderDraft(SID, { workspace: ws("Trešais") }, { expectedWorkspaceRevision: 2 });
    expect(r.ok).toBe(false);
    expect(blobs.get(PATH)).toBe(before);

    // Nākamais mēģinājums ar labu lasījumu saglabā, un komentāri ir savā vietā.
    state.mode = "ok";
    const again = await patchOrderDraft(SID, { workspace: ws("Trešais") }, { expectedWorkspaceRevision: 2 });
    expect(again.ok && again.workspaceRevision).toBe(3);
    const d = await readOrderDraftUncached(SID);
    expect(d?.orderEdits.mileageComment).toBe("Nobraukuma komentārs");
    expect(d?.invoiceNumber).toBe("TEST-0001");
  });

  it("esošs, bet citam pasūtījumam piederošs fails: rēķina lauku raksts to nepārraksta", async () => {
    const foreign = JSON.stringify({ sessionId: "cs_live_other", updatedAt: "2026-01-01T00:00:00.000Z", orderEdits: { notes: "x" } });
    blobs.set(PATH, foreign);
    await upsertOrderDraftInvoiceFields(SID, { invoiceNumber: "TEST-0002" }).catch(() => null);
    expect(blobs.get(PATH)).toBe(foreign);
  });

  it("serverī palicis tukšs dokuments (tikai rēķina lauki), klients zina revīziju 2: neizveido revīziju 1", async () => {
    await upsertOrderDraftInvoiceFields(SID, { invoiceNumber: "TEST-0003" });
    const before = blobs.get(PATH);
    const r = await patchOrderDraft(SID, { workspace: ws("Trešais") }, { expectedWorkspaceRevision: 2 });
    expect(!r.ok && r.error).toMatch(/^write_failed/);
    expect(blobs.get(PATH)).toBe(before);
  });

  it("pirmais saglabājums jaunam pasūtījumam strādā kā līdz šim", async () => {
    const r = await patchOrderDraft(SID, { workspace: ws("Jauns") }, { expectedWorkspaceRevision: 0 });
    expect(r.ok && r.workspaceRevision).toBe(1);
  });
});

describe("atjaunošana pēc atiestatīšanas", () => {
  async function newestRevision(): Promise<string> {
    return (await listOrderDraftRevisions(SID))[0]!.revisionId;
  }

  it("atgriež arī komentārus un rēķina numuru; jaunākais sūtīšanas laiks paliek", async () => {
    await seed();
    resetBlobRevisionThrottleForTests();
    await patchOrderDraft(SID, { workspace: ws("Otrais") }, { expectedWorkspaceRevision: 2 });
    const rev = await newestRevision();
    // Atiestatīts dokuments (kā incidentā) + pēc tam ierakstīta sūtīšana.
    blobs.set(
      PATH,
      JSON.stringify({ sessionId: SID, updatedAt: new Date().toISOString(), workspaceRevision: 1, orderEdits: {}, workspace: ws("Otrais") }),
    );
    await upsertOrderDraftClientReportFields(SID, { clientReportReadyAt: "2026-01-02T00:00:00.000Z", clientReportFilename: "a.pdf" });

    const res = await restoreOrderDraftRevision(SID, rev);
    expect(res.ok).toBe(true);
    const d = await readOrderDraftUncached(SID);
    expect(d?.orderEdits.mileageComment).toBe("Nobraukuma komentārs");
    expect(d?.invoiceNumber).toBe("TEST-0001");
    expect(d?.clientReportReadyAt).toBe("2026-01-02T00:00:00.000Z");
  });

  it("parastā atjaunošanā jaunākie klienta lauki un komentāri paliek", async () => {
    await seed();
    resetBlobRevisionThrottleForTests();
    await patchOrderDraft(SID, { orderEdits: { mileageComment: "Jaunāks" } });
    const res = await restoreOrderDraftRevision(SID, await newestRevision());
    expect(res.ok).toBe(true);
    expect((await readOrderDraftUncached(SID))?.orderEdits.mileageComment).toBe("Jaunāks");
  });
});
