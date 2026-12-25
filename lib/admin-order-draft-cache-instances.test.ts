/**
 * 25.12: melnraksta kešs starp Vercel instancēm. Instance A nolasa (kešs), instance B saglabā -
 * A keša iztīrīšanu nesaņem. Svaigais lasītājs (`readOrderDraft`) uzreiz redz B ierakstu;
 * saraksta lasītājs (`readOrderDraftForList`) drīkst atdot līdz 60 s vecu; «lasa-maina-raksta»
 * fona darbs A instancē nepārraksta B jaunāko lauku.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const blobs = new Map<string, string>();

vi.mock("@vercel/blob", () => ({
  put: vi.fn(async (pathname: string, body: string) => {
    blobs.set(pathname, body);
    return { pathname, etag: `"${blobs.size}-${body.length}"` };
  }),
  list: vi.fn(async ({ prefix }: { prefix: string }) => ({
    blobs: [...blobs.entries()]
      .filter(([k]) => k.startsWith(prefix))
      .map(([pathname, body]) => ({ pathname, size: body.length, uploadedAt: new Date() })),
    hasMore: false,
  })),
  del: vi.fn(async (paths: string[]) => {
    for (const p of paths) blobs.delete(p);
  }),
  get: vi.fn(async (pathname: string) => {
    const body = blobs.get(pathname);
    if (body === undefined) return null;
    return { statusCode: 200, stream: new Response(body).body, blob: { etag: `"${body.length}"` } };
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
import type { OrderDraftState, OrderDraftWorkspaceBody } from "@/lib/admin-order-draft-types";
import { mergePdfVisibility } from "@/lib/pdf-visibility";

const SID = "cs_test_two_instances";

type StoreModule = typeof import("@/lib/admin-order-draft-store");

/** Katrs izsaukums = jauna «instance» ar savu procesa atmiņas kešu; krātuve (Blob) kopīga. */
async function loadInstance(): Promise<StoreModule> {
  vi.resetModules();
  return import("@/lib/admin-order-draft-store");
}

function ws(fields: Partial<OrderDraftWorkspaceBody> = {}): OrderDraftWorkspaceBody {
  return {
    sourceBlocks: createDefaultSourceBlocks(),
    iriss: "",
    apskatesPlāns: "",
    tehniskoRiskuAnalize: "",
    cenasAtbilstiba: "",
    previewConfirmed: false,
    pdfVisibility: mergePdfVisibility(undefined),
    pdfBannerInclude: {},
    manualBanners: [],
    vehicleAiExtraction: null,
    vehicleAiExtractionMeta: null,
    ...fields,
  } as OrderDraftWorkspaceBody;
}

beforeEach(() => {
  blobs.clear();
  vi.stubEnv("ADMIN_ORDER_DRAFT_BLOB_PREFIX", "admin-order-drafts/");
  vi.stubEnv("BLOB_READ_WRITE_TOKEN", "vercel_blob_rw_test_fake");
  vi.stubEnv("ADMIN_ORDER_DRAFT_DIR", "off");
  vi.stubEnv("VERCEL", "");
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  vi.spyOn(console, "info").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("melnraksta kešs starp instancēm", () => {
  it("svaigais lasītājs redz citas instances ierakstu uzreiz; saraksta lasītājs drīkst veco", async () => {
    const A = await loadInstance();
    const B = await loadInstance();
    expect(A).not.toBe(B);

    const r0 = await A.patchOrderDraft(SID, { orderEdits: { notes: "vecā piezīme", customerName: "Vecais" } });
    expect(r0.ok).toBe(true);
    // A nolasa (aizpilda savu kešu) gan svaigi, gan saraksta ceļā.
    expect((await A.readOrderDraft(SID))?.orderEdits.notes).toBe("vecā piezīme");
    expect((await A.readOrderDraftForList(SID))?.orderEdits.notes).toBe("vecā piezīme");

    // B saglabā (A kešs netiek iztīrīts - tāpat kā citā Vercel instancē).
    const rB = await B.patchOrderDraft(SID, { orderEdits: { notes: "jaunā piezīme", customerName: "Jaunais" } });
    expect(rB.ok).toBe(true);

    // Saraksts: līdz TTL pieļaujams vecs (tas ir apzināti - ātrums sarakstiem).
    expect((await A.readOrderDraftForList(SID))?.orderEdits.notes).toBe("vecā piezīme");

    const fresh = await A.readOrderDraft(SID);
    expect(fresh?.orderEdits.notes).toBe("jaunā piezīme");
    expect(fresh?.orderEdits.customerName).toBe("Jaunais");

    // Svaigais lasījums atjauno arī saraksta kešu.
    expect((await A.readOrderDraftForList(SID))?.orderEdits.notes).toBe("jaunā piezīme");
  });

  it("lasa-maina-raksta fona darbs (force, viss workspace) nepārraksta citas instances jaunāko tekstu", async () => {
    const A = await loadInstance();
    const B = await loadInstance();

    await A.patchOrderDraft(SID, { workspace: ws({ iriss: "<p>Vecais kopsavilkums</p>" }) });
    // A instance pirms tam rādīja pasūtījumu (kešs aizpildīts).
    expect((await A.readOrderDraft(SID))?.workspace?.iriss).toContain("Vecais");

    // Nils B instancē saglabā jaunu kopsavilkumu.
    const prevB = await B.readOrderDraft(SID);
    const rB = await B.patchOrderDraft(
      SID,
      { workspace: ws({ iriss: "<p>Nila jaunais kopsavilkums</p>" }) },
      { expectedWorkspaceRevision: prevB?.workspaceRevision },
    );
    expect(rB.ok).toBe(true);

    // Fona darbs A instancē: nolasa, maina vienu bloku, raksta visu workspace ar force (kā dīlera ielase).
    const prev = (await A.readOrderDraft(SID)) as OrderDraftState;
    const blocks = createDefaultSourceBlocks();
    blocks.autodna = { ...blocks.autodna, comments: "Fona ielase" };
    const res = await A.patchOrderDraft(SID, { workspace: { ...prev.workspace!, sourceBlocks: blocks } }, { force: true });
    expect(res.ok).toBe(true);

    const after = await B.readOrderDraftUncached(SID);
    expect(after?.workspace?.iriss).toContain("Nila jaunais kopsavilkums");
    const afterBlocks = after?.workspace?.sourceBlocks as { autodna?: { comments?: string } } | undefined;
    expect(afterBlocks?.autodna?.comments).toBe("Fona ielase");
  });

  it("lasa-maina-raksta orderEdits (kā numurzīmes atrisināšana) nepārraksta jaunāku piezīmi", async () => {
    const A = await loadInstance();
    const B = await loadInstance();

    await A.patchOrderDraft(SID, { orderEdits: { notes: "vecā", vin: "" } });
    await A.readOrderDraft(SID);
    await B.patchOrderDraft(SID, { orderEdits: { notes: "Nila jaunā piezīme" } });

    const prev = await A.readOrderDraft(SID);
    const orderEdits = { ...(prev?.orderEdits ?? {}), licensePlate: "AB1234" };
    await A.patchOrderDraft(SID, { orderEdits }, { force: true });

    const after = await B.readOrderDraftUncached(SID);
    expect(after?.orderEdits.notes).toBe("Nila jaunā piezīme");
    expect(after?.orderEdits.licensePlate).toBe("AB1234");
  });
});

describe("keša pamatfunkcijas", () => {
  it("vienlaicīgi svaigie lasījumi dala vienu krātuves pieprasījumu", async () => {
    vi.resetModules();
    const cache = await import("@/lib/admin-order-draft-cache");
    let calls = 0;
    const fetcher = async () => {
      calls += 1;
      await new Promise((r) => setTimeout(r, 5));
      return null;
    };
    await Promise.all([cache.readOrderDraftShared("x", fetcher), cache.readOrderDraftShared("x", fetcher)]);
    expect(calls).toBe(1);
    // Nākamais svaigais lasījums (pēc pabeigšanas) iet uz krātuvi vēlreiz - bez TTL.
    await cache.readOrderDraftShared("x", fetcher);
    expect(calls).toBe(2);
    // Saraksta lasījums izmanto kešu.
    await cache.readOrderDraftCached("x", fetcher);
    expect(calls).toBe(2);
  });

  it("lasījums, kas sākās pirms ieraksta, neieliek veco vērtību kešā pēc invalidācijas", async () => {
    vi.resetModules();
    const cache = await import("@/lib/admin-order-draft-cache");
    let release: (v: OrderDraftState | null) => void = () => undefined;
    const slowOld = () => new Promise<OrderDraftState | null>((r) => (release = r));
    const oldValue = { orderEdits: { notes: "vecs" } } as unknown as OrderDraftState;
    const newValue = { orderEdits: { notes: "jauns" } } as unknown as OrderDraftState;

    const pending = cache.readOrderDraftCached("y", slowOld);
    cache.invalidateOrderDraftCache("y"); // ieraksts šajā instancē
    release(oldValue);
    await pending;

    const got = await cache.readOrderDraftCached("y", async () => newValue);
    expect(got?.orderEdits.notes).toBe("jauns");
  });
});
