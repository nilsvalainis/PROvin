/**
 * PRO admin pasūtījuma dzīves cikls - route integrācija (vitest, viss mock).
 *
 * Saistītie maršruti (nav vienots `orders/[id]` API - cikls sadalīts pa moduļiem):
 * - order-draft (piezīmes, melnraksts)
 * - order-client-marks (sūtīšanas žurnāls, atsauksmes)
 * - notify-report-ready / bg-jobs preflight (Atskaite gatava)
 * - dealer-data/refund (+ preview), notify-email
 * - auction-archive-offer (arhivēšana / atmaksa)
 * - carvertical, sources (maksas avoti tikai ar apstiprinājumu)
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const SID = "cs_test_lifecycle_001";
const VIN = "WAUZZZ4G7FN012345";
const ORIGIN = "https://www.provin.lv";

const h = vi.hoisted(() => ({
  session: true as boolean,
  order: null as Record<string, unknown> | null,
  draftPatch: vi.fn(async (): Promise<Record<string, unknown>> => ({
    ok: true,
    updatedAt: "2026-12-04T00:00:00.000Z",
    durable: true,
    storageBackend: "filesystem",
    workspaceRevision: 1,
    workspaceChecksum: "x",
  })),
  draftRead: vi.fn(async () => ({ orderEdits: { customerEmail: "klients@example.com", vin: VIN } })),
  marks: {} as Record<string, unknown>,
  marksUpdate: vi.fn(async (_sid: string, fn: (c: Record<string, unknown>) => Record<string, unknown>) => {
    h.marks = fn(h.marks);
    return h.marks;
  }),
  sendReportReady: vi.fn(async () => Response.json({ ok: true })),
  sendDealer: vi.fn(async () => true),
  sendReview: vi.fn(async () => true),
  sendAuction: vi.fn(async () => true),
  runDealerJob: vi.fn(async () => ({ ok: true })),
  runSpeckr: vi.fn(async () => ({ body: { ok: true }, status: 200 })),
  runOneauto: vi.fn(async () => ({ body: { ok: true }, status: 200 })),
  cvPurchase: vi.fn(async () => ({ queued: true })),
  cvDownload: vi.fn(async () => ({ ok: true })),
  prepareArchive: vi.fn(async () => ({
    ok: true as const,
    choiceUrl: "https://www.provin.lv/x",
    previewUrls: [],
    doc: { status: "pending", sessionId: SID, summary: { vin: VIN }, previewIds: [], photos: [], history: [] },
  })),
  recordChoice: vi.fn(async () => ({ ok: false as const, error: "closed" as const })),
  bgRun: vi.fn(async () => undefined),
  afterCalls: [] as Array<() => unknown>,
}));

vi.mock("next/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next/server")>();
  return {
    ...actual,
    after: (fn: () => unknown) => {
      h.afterCalls.push(fn);
    },
  };
});

vi.mock("@/lib/admin-auth", () => ({
  getAdminSession: async () => (h.session ? { user: "admin" } : null),
}));

vi.mock("@/lib/admin-order-draft-store", () => ({
  isSafeOrderDraftSessionId: (id: string) => /^[A-Za-z0-9_-]{8,200}$/.test(id),
  readOrderDraft: h.draftRead,
  patchOrderDraft: h.draftPatch,
  listOrderDraftRevisions: async () => [],
  restoreOrderDraftRevision: async () => ({ ok: false as const, error: "revision_not_found" }),
  isOrderDraftStorageDurable: () => true,
  upsertOrderDraftVinScan: async () => true,
}));

vi.mock("@/lib/admin-orders", () => ({
  getCheckoutSessionDetail: async (id: string) => (id === SID ? h.order : null),
}));

vi.mock("@/lib/dealer-manual-data-sync", () => ({
  syncDealerJobWithDraftData: async () => null,
}));

vi.mock("@/lib/dealer-data-job", () => ({
  runDealerDataJob: h.runDealerJob,
  reparseDealerDataFromRaw: async () => ({ ok: true }),
}));

vi.mock("@/lib/dealer-data-job-store", () => ({
  readDealerDataJob: async () => null,
}));

vi.mock("@/lib/order-vin-scan-run", () => ({
  runOrderFreeVinScan: vi.fn(async () => ({ ok: true })),
}));

vi.mock("@/lib/order-plate-vin-resolve", () => ({
  resolveOrderVinFromPlate: async () => ({ effectiveVin: null, reason: "fail" }),
  runOrderDownstreamAfterPlateVin: async () => undefined,
}));

vi.mock("@/lib/order-client-marks-store", () => ({
  readOrderClientMarks: async () => h.marks,
  updateOrderClientMarks: h.marksUpdate,
  recordDealerSendOnServer: async () => null,
  recordAuditSendOnServer: async () => null,
}));

vi.mock("@/lib/admin-audit-complete-store", () => ({
  getAuditCompletedAtMap: async () => new Map([[SID, "2026-12-01T00:00:00.000Z"]]),
  setAuditDeadlineComplete: async () => ({ ok: true, completedAt: "2026-12-01T00:00:00.000Z" }),
}));

vi.mock("@/lib/review-ask-store", () => ({
  readReviewAskDoc: async () => ({ entries: {}, settings: {}, lastAskByEmail: {} }),
  readReviewAskEntry: async () => null,
  updateReviewAskDoc: async () => undefined,
  enqueueReviewAskAfterReport: async () => undefined,
}));

vi.mock("@/lib/email/send-transactional", () => ({
  isSmtpConfigured: () => true,
  sendReportReadyEmail: h.sendReportReady,
  trySendDealerDataOperatorEmail: h.sendDealer,
  trySendReviewAskEmail: h.sendReview,
  trySendAuctionArchiveClientEmail: h.sendAuction,
}));

vi.mock("@/lib/admin-notify-client-eligibility", () => ({
  canNotifyClientOrder: () => true,
}));

vi.mock("@/lib/b2b-partner-store", () => ({
  getB2bPartnerByEmail: async () => null,
}));

vi.mock("@/lib/email/dealer-email-context-server", () => ({
  loadReportEmailExtras: async () => null,
}));

vi.mock("@/lib/partner-client-report-storage", () => ({
  persistClientReportFromNotify: async () => true,
}));

vi.mock("@/lib/client-report-sends", () => ({
  readClientReportSends: async () => [],
  recordClientReportSend: async (_s: string, e: object) => e,
  readClientReportCommentSnapshots: async () => [],
  recordClientReportCommentSnapshot: async () => undefined,
}));

vi.mock("@/lib/dropbox-client", () => ({ getDropboxClient: () => null }));

vi.mock("@/lib/auction-archive-offer-service", () => ({
  prepareAuctionArchiveOffer: h.prepareArchive,
  recordAuctionArchiveChoice: h.recordChoice,
  loadAuctionArchiveOrderContext: async () => ({
    sessionId: SID,
    vin: VIN,
    title: "Test",
    paidCents: 1999,
    refunded: false,
    block: null,
  }),
  auctionArchiveSummaryFor: () => ({ vin: VIN }),
  markAuctionArchiveRefunded: (d: unknown) => d,
  withdrawAuctionArchiveOffer: (d: unknown) => d,
  isAuctionArchiveEligible: () => true,
  resolveAuctionArchiveLocale: () => "lv",
}));

vi.mock("@/lib/auction-archive-offer-store", () => ({
  readAuctionArchiveOffer: async () => null,
  readAuctionArchivePdf: async () => null,
  readAuctionArchivePhoto: async () => null,
  updateAuctionArchiveOffer: async () => null,
  deleteAuctionArchiveOffer: async () => undefined,
}));

vi.mock("@/lib/auction-archive-offer-photos", () => ({
  collectAuctionArchivePhotoSources: () => [],
}));

vi.mock("@/lib/carvertical-auto", () => ({
  getCarverticalOverview: async () => ({ credits: 1 }),
  readCarverticalAutoStatus: async () => null,
  startCarverticalPurchase: h.cvPurchase,
  startCarverticalReportDownload: h.cvDownload,
  carverticalSessionAction: async () => ({ ok: true }),
}));

vi.mock("@/lib/carvertical-auto-store", () => ({
  readCarverticalAutoStatus: async () => null,
}));

vi.mock("@/lib/speckr-api", () => ({ speckrApiConfigured: () => true }));
vi.mock("@/lib/speckr-manual-ingest", () => ({ runSpeckrManualIngest: h.runSpeckr }));

vi.mock("@/lib/oneauto-api", () => ({ getOneautoApiConfig: () => ({ apiKey: "x", baseUrl: "https://example.test" }) }));
vi.mock("@/lib/oneauto-manual-ingest", () => ({ runOneautoManualIngest: h.runOneauto }));
vi.mock("@/lib/oneauto-catalog", () => ({ parseOneautoProductIds: () => ["p1"] }));

import { GET as draftGet, PATCH as draftPatch } from "@/app/api/admin/order-draft/route";
import { GET as marksGet, POST as marksPost } from "@/app/api/admin/order-client-marks/route";
import { POST as notifyPost } from "@/app/api/admin/notify-report-ready/route";
import { POST as refundPreviewPost } from "@/app/api/admin/dealer-data/refund/preview/route";
import { POST as archivePost } from "@/app/api/admin/auction-archive-offer/route";
import { GET as cvGet, POST as cvPost } from "@/app/api/admin/carvertical/route";
import { POST as speckrPost } from "@/app/api/admin/sources/speckr/route";
import { POST as oneautoPost } from "@/app/api/admin/sources/oneautoapi/route";

function jsonReq(url: string, body?: unknown, origin = ORIGIN): Request {
  return new Request(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", origin, host: "www.provin.lv", "x-forwarded-proto": "https" },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

beforeEach(() => {
  h.session = true;
  h.order = {
    id: SID,
    vin: VIN,
    customerEmail: "klients@example.com",
    paymentStatus: "paid",
    isManual: false,
    notes: "",
    partnerId: null,
  };
  h.marks = {};
  h.afterCalls.length = 0;
  vi.clearAllMocks();
  h.draftPatch.mockResolvedValue({
    ok: true,
    updatedAt: "2026-12-04T00:00:00.000Z",
    durable: true,
    storageBackend: "filesystem",
    workspaceRevision: 1,
    workspaceChecksum: "x",
  });
});

describe("order-draft", () => {
  it("bez admin sesijas - 401", async () => {
    h.session = false;
    expect((await draftGet(new Request(`http://x/api/admin/order-draft?sessionId=${SID}&workspace=1`))).status).toBe(401);
  });

  it("PATCH ar neeksistējošu pasūtījumu - 404", async () => {
    h.draftPatch.mockResolvedValueOnce({ ok: false, error: "not_found" });
    const res = await draftPatch(jsonReq("http://x/api/admin/order-draft", { sessionId: SID, orderEdits: { notes: "x" } }));
    expect(res.status).toBe(404);
    expect(h.runDealerJob).not.toHaveBeenCalled();
  });

  it("PATCH ar piezīmi nepalaiž maksas dīlera ielādi sinhroni", async () => {
    const res = await draftPatch(
      jsonReq("http://x/api/admin/order-draft", {
        sessionId: SID,
        orderEdits: {
          adminNote: { text: "Gaida dokumentus", color: "yellow", resolved: false, updatedAt: "2026-12-04T10:00:00.000Z" },
        },
      }),
    );
    expect(res.status).toBe(200);
    expect(h.runDealerJob).not.toHaveBeenCalled();
  });
});

describe("order-client-marks", () => {
  it("bez sesijas - 401", async () => {
    h.session = false;
    expect((await marksGet(new Request(`http://x/api/admin/order-client-marks?sessionId=${SID}`))).status).toBe(401);
  });

  it("review_repeat bez iepriekšēja lūguma - 409 (nederīga pāreja)", async () => {
    const res = await marksPost(
      jsonReq("http://x/api/admin/order-client-marks", { sessionId: SID, action: "review_repeat", channel: "email" }),
    );
    expect(res.status).toBe(409);
    expect(h.sendReview).not.toHaveBeenCalled();
  });

  it("review_request bez pasūtījuma - 404", async () => {
    h.order = null;
    const res = await marksPost(
      jsonReq("http://x/api/admin/order-client-marks", { sessionId: SID, action: "review_request", channel: "email" }),
    );
    expect(res.status).toBe(404);
    expect(h.sendReview).not.toHaveBeenCalled();
  });
});

describe("notify-report-ready (Atskaite gatava)", () => {
  it("bez sesijas - 401", async () => {
    h.session = false;
    const res = await notifyPost(jsonReq("http://x/api/admin/notify-report-ready", { sessionId: SID }));
    expect(res.status).toBe(401);
    expect(h.sendReportReady).not.toHaveBeenCalled();
  });

  it("nederīgs sessionId / pasūtījums nav - 404, e-pasts neaiziet", async () => {
    h.order = null;
    const res = await notifyPost(
      jsonReq("http://x/api/admin/notify-report-ready", {
        sessionId: SID,
        customSubject: "PROVIN",
        customText: "Labdien",
      }),
    );
    expect(res.status).toBe(404);
    expect(h.sendReportReady).not.toHaveBeenCalled();
  });
});

describe("dealer-data/refund/preview", () => {
  it("tikai HTML priekšskats - nesūta e-pastu", async () => {
    h.session = false;
    expect(
      (await refundPreviewPost(
        jsonReq("http://x/api/admin/dealer-data/refund/preview", {
          sessionId: SID,
          channel: "email",
          subject: "S",
          text: "T",
          vin: VIN,
        }),
      )).status,
    ).toBe(401);

    h.session = true;
    const res = await refundPreviewPost(
      jsonReq("http://x/api/admin/dealer-data/refund/preview", {
        sessionId: SID,
        channel: "email",
        subject: "PROVIN · atmaksa",
        text: "Labdien!\n\nAtmaksa.\n\nAr cieņu,\nPROVIN.LV",
        vin: VIN,
        amountCents: 1749,
      }),
    );
    expect(res.status).toBe(200);
    expect(h.sendDealer).not.toHaveBeenCalled();
    const j = (await res.json()) as { html?: string };
    expect(j.html?.length).toBeGreaterThan(20);
  });
});

describe("auction-archive-offer", () => {
  it("prepare nesūta e-pastu klientam", async () => {
    const res = await archivePost(
      jsonReq("http://x/api/admin/auction-archive-offer", {
        sessionId: SID,
        action: "prepare",
        channel: "email",
        previewIds: [],
        manualSources: [],
      }),
    );
    expect(res.status).toBe(200);
    expect(h.prepareArchive).toHaveBeenCalledTimes(1);
    expect(h.sendAuction).not.toHaveBeenCalled();
  });

  it("slēgts piedāvājums: manual_choice - 409", async () => {
    const res = await archivePost(
      jsonReq("http://x/api/admin/auction-archive-offer", {
        sessionId: SID,
        action: "manual_choice",
        choice: "refund",
      }),
    );
    expect(res.status).toBe(409);
    expect(((await res.json()) as { error: string }).error).toBe("closed");
  });
});

describe("maksas avoti (tikai ar skaidru darbību)", () => {
  it("CarVertical: purchase bez confirm - 400, purchase netiek startēts", async () => {
    const res = await cvPost(
      jsonReq("http://x/api/admin/carvertical", { action: "purchase", sessionId: SID, vin: VIN }),
    );
    expect(res.status).toBe(400);
    expect(h.cvPurchase).not.toHaveBeenCalled();
  });

  it("CarVertical GET statuss nepalaiž pirkumu", async () => {
    const res = await cvGet(new Request(`http://x/api/admin/carvertical?sessionId=${encodeURIComponent(SID)}`));
    expect(res.status).toBe(200);
    expect(h.cvPurchase).not.toHaveBeenCalled();
    expect(h.cvDownload).not.toHaveBeenCalled();
  });

  it("Speckr / OneAuto: tikai POST izsauc ingest (nav automātiskas ielādes)", async () => {
    h.session = false;
    expect((await speckrPost(jsonReq("http://x/api/admin/sources/speckr", { vin: VIN }))).status).toBe(401);
    h.session = true;
    expect((await speckrPost(jsonReq("http://x/api/admin/sources/speckr", { vin: VIN }))).status).toBe(200);
    expect(h.runSpeckr).toHaveBeenCalledTimes(1);

    h.runSpeckr.mockClear();
    await cvGet(new Request(`http://x/api/admin/carvertical?sessionId=${encodeURIComponent(SID)}`));
    expect(h.runSpeckr).not.toHaveBeenCalled();

    h.runOneauto.mockClear();
    await oneautoPost(
      jsonReq("http://x/api/admin/sources/oneautoapi", { vin: VIN, sessionId: SID, productIds: ["p1"] }),
    );
    expect(h.runOneauto).toHaveBeenCalledTimes(1);
  });
});