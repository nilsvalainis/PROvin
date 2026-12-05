/**
 * Pasūtījumu draft, klienta atzīmes, neatmaksātie atgādinājumi, manuālie e-pasti, priekšskats.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ hasSession: false }));

const SESSION = "cs_test_session_handler_01";
const MANUAL = "manual_order_1730000000000_abc123";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/admin-auth", () => ({
  getAdminSession: vi.fn(async () => (auth.hasSession ? { email: "admin@test.local" } : null)),
}));

vi.mock("@/lib/admin-order-draft-store", () => ({
  isSafeOrderDraftSessionId: (id: string) => /^[a-zA-Z0-9_]+$/.test(id) && id.length <= 200,
  isOrderDraftStorageDurable: () => true,
  listOrderDraftRevisions: vi.fn(async () => []),
  readOrderDraft: vi.fn(async () => ({
    workspace: null,
    orderEdits: { customerEmail: "client@example.com" },
    updatedAt: "2020-01-01T00:00:00.000Z",
  })),
  restoreOrderDraftRevision: vi.fn(async () => ({ ok: true, updatedAt: "2020-01-01T00:00:00.000Z", workspaceRevision: 1 })),
  patchOrderDraft: vi.fn(async () => ({
    ok: true,
    updatedAt: "2020-01-01T00:00:00.000Z",
    workspaceRevision: 2,
  })),
  upsertOrderDraftVinScan: vi.fn(),
}));

vi.mock("@/lib/dealer-manual-data-sync", () => ({ syncDealerJobWithDraftData: vi.fn() }));
vi.mock("@/lib/order-vin-scan-run", () => ({ runOrderFreeVinScan: vi.fn() }));

vi.mock("@/lib/admin-manual-orders", () => ({
  getManualOrder: vi.fn(async (id: string) =>
    id === MANUAL
      ? { id, stripeCheckoutUrl: "https://checkout.test/pay", paidAt: "", partnerCredit: false }
      : null,
  ),
  isManualOrderId: (id: string) => id.startsWith("manual_order_") && /^[a-zA-Z0-9_]+$/.test(id),
  isPartnerCreditManualOrder: () => false,
}));

vi.mock("@/lib/admin-orders", () => ({
  getCheckoutSessionDetail: vi.fn(async (id: string) =>
    id === SESSION || id === MANUAL
      ? {
          sessionId: id,
          customerEmail: "client@example.com",
          customerDetailsEmail: "",
          vin: "",
        }
      : null,
  ),
}));

vi.mock("@/lib/admin-notify-client-eligibility", () => ({
  canNotifyClientOrder: () => true,
}));

vi.mock("@/lib/manual-order-payment", () => ({
  ensureManualOrderPayUrlInText: (t: string) => t,
  isManualOrderStripePaid: () => false,
}));

vi.mock("@/lib/email/send-transactional", () => ({
  trySendDealerDataOperatorEmail: vi.fn(async () => true),
  trySendUnpaidOrderReminderEmail: vi.fn(async () => true),
  isSmtpConfigured: () => true,
}));

vi.mock("@/lib/admin-unpaid-orders-core", () => ({
  isSafeCheckoutSessionId: (id: string) => /^cs_[A-Za-z0-9_]+$/.test(id),
  unpaidMatchesPaidIdentity: () => false,
  UNPAID_REMINDER_LINK_TTL_MS: 86400000,
}));

vi.mock("@/lib/admin-unpaid-orders", () => ({
  listUnpaidAdminOrders: vi.fn(async () => ({ rows: [{ sessionId: SESSION, email: "client@example.com" }] })),
  paidIdentitiesForUnpaidFilter: vi.fn(async () => new Set()),
}));

vi.mock("@/lib/admin-unpaid-reminder-store", () => ({
  findUnpaidReminderRecord: vi.fn(async () => null),
  listUnpaidReminderRecords: vi.fn(async () => []),
  upsertUnpaidReminderRecord: vi.fn(async () => ({ ok: true })),
}));

vi.mock("@/lib/admin-unpaid-reminder-mail", () => ({
  buildUnpaidReminderMailCopy: () => ({ subject: "Tests", text: "Tests" }),
}));

vi.mock("@/lib/admin-unpaid-payment-link", () => ({
  unpaidPaymentAbsoluteUrl: () => "https://pay.test/link",
}));

vi.mock("@/lib/client-link-crypto", () => ({
  hashClientLinkToken: () => "a".repeat(64),
  newClientLinkToken: () => "tok_test",
}));

vi.mock("@/lib/messages/message-runtime", () => ({
  getCachedMessageTemplatesDoc: async () => ({}),
  warmMessageTemplatesCache: vi.fn(),
}));

vi.mock("@/lib/site-url", () => ({ getPublicSiteOrigin: () => "http://localhost:3040" }));

vi.mock("@/lib/order-client-marks-store", () => ({
  readOrderClientMarks: vi.fn(async () => ({ dealerSends: [], auditSends: [] })),
  updateOrderClientMarks: vi.fn(async (_id: string, fn: (m: object) => object) => fn({ dealerSends: [], auditSends: [] })),
}));

vi.mock("@/lib/review-ask-store", () => ({
  readReviewAskDoc: vi.fn(async () => ({ settings: {}, entries: {} })),
  readReviewAskEntry: vi.fn(async () => null),
  updateReviewAskDoc: vi.fn(async () => ({})),
}));

vi.mock("@/lib/admin-audit-complete-store", () => ({
  getAuditCompletedAtMap: vi.fn(async () => ({})),
}));

vi.mock("@/lib/review-queue-server", () => ({ computeReviewQueueScore: vi.fn(async () => 0) }));
vi.mock("@/lib/review-queue", () => ({
  reviewQueueProduct: () => "provins",
  reviewQueueState: () => ({ eligible: false }),
}));

import { GET as draftGET, POST as draftPOST, PATCH as draftPATCH } from "@/app/api/admin/order-draft/route";
import { POST as manualSendPOST } from "@/app/api/admin/manual-orders/send/route";
import { POST as remindPOST } from "@/app/api/admin/unpaid-orders/[sessionId]/remind/route";
import { GET as marksGET, POST as marksPOST } from "@/app/api/admin/order-client-marks/route";
import { POST as previewPOST } from "@/app/api/admin/report-preview/route";

function jsonReq(url: string, body: unknown, method = "POST") {
  return new Request(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
}

beforeEach(() => {
  auth.hasSession = false;
});

describe("order-draft", () => {
  it("GET bez sesijas 401", async () => {
    const res = await draftGET(new Request(`http://localhost/?sessionId=${SESSION}`));
    expect(res.status).toBe(401);
  });

  it("GET ar sesiju bez sessionId 400", async () => {
    auth.hasSession = true;
    const res = await draftGET(new Request("http://localhost/"));
    expect(res.status).toBe(400);
  });

  it("GET ar sesiju un sessionId 200", async () => {
    auth.hasSession = true;
    const res = await draftGET(new Request(`http://localhost/?sessionId=${SESSION}&workspace=1`));
    expect(res.status).toBe(200);
  });

  it("POST bez sesijas 401", async () => {
    const res = await draftPOST(jsonReq("http://localhost/", { action: "restore_revision", sessionId: SESSION, revisionId: "rev1" }));
    expect(res.status).toBe(401);
  });

  it("POST ar sesiju nepareiza action 400", async () => {
    auth.hasSession = true;
    const res = await draftPOST(jsonReq("http://localhost/", { action: "noop", sessionId: SESSION }));
    expect(res.status).toBe(400);
  });

  it("POST ar sesiju restore 200", async () => {
    auth.hasSession = true;
    const res = await draftPOST(
      jsonReq("http://localhost/", { action: "restore_revision", sessionId: SESSION, revisionId: "rev1" }),
    );
    expect(res.status).toBe(200);
  });

  it("PATCH bez sesijas 401", async () => {
    const res = await draftPATCH(jsonReq("http://localhost/", { sessionId: SESSION, orderEdits: { notes: "x" } }, "PATCH"));
    expect(res.status).toBe(401);
  });

  it("PATCH ar sesiju tukšs patches 400", async () => {
    auth.hasSession = true;
    const res = await draftPATCH(jsonReq("http://localhost/", { sessionId: SESSION }, "PATCH"));
    expect(res.status).toBe(400);
  });

  it("PATCH ar sesiju orderEdits 200", async () => {
    auth.hasSession = true;
    const res = await draftPATCH(
      jsonReq("http://localhost/", { sessionId: SESSION, orderEdits: { notes: "Tests" } }, "PATCH"),
    );
    expect(res.status).toBe(200);
  });
});

describe("manual-orders send", () => {
  it("bez sesijas 401", async () => {
    const res = await manualSendPOST(
      jsonReq("http://localhost/", {
        sessionId: MANUAL,
        to: "client@example.com",
        subject: "Tests",
        text: "Tests",
        url: "https://checkout.test/pay",
      }),
    );
    expect(res.status).toBe(401);
  });

  it("ar sesiju nederīgs e-pasts 400", async () => {
    auth.hasSession = true;
    const res = await manualSendPOST(
      jsonReq("http://localhost/", { sessionId: MANUAL, to: "bad", subject: "Tests", text: "Tests" }),
    );
    expect(res.status).toBe(400);
  });

  it("ar sesiju derīgs 200", async () => {
    auth.hasSession = true;
    const res = await manualSendPOST(
      jsonReq("http://localhost/", {
        sessionId: MANUAL,
        to: "client@example.com",
        subject: "Tests",
        text: "Tests",
        url: "https://checkout.test/pay",
      }),
    );
    expect(res.status).toBe(200);
  });
});

describe("unpaid remind", () => {
  const ctx = { params: Promise.resolve({ sessionId: SESSION }) };

  it("bez sesijas 401", async () => {
    const res = await remindPOST(jsonReq("http://localhost/", {}), ctx);
    expect(res.status).toBe(401);
  });

  it("ar sesiju nederīgs sessionId 400", async () => {
    auth.hasSession = true;
    const bad = { params: Promise.resolve({ sessionId: "not_cs" }) };
    const res = await remindPOST(jsonReq("http://localhost/", {}), bad);
    expect(res.status).toBe(400);
  });
});

describe("order-client-marks", () => {
  it("GET bez sesijas 401", async () => {
    const res = await marksGET(new Request(`http://localhost/?sessionId=${SESSION}`));
    expect(res.status).toBe(401);
  });

  it("POST bez sesijas 401", async () => {
    const res = await marksPOST(jsonReq("http://localhost/", { action: "review_queue", ids: [] }));
    expect(res.status).toBe(401);
  });

  it("POST ar sesiju review_queue tukšs 200", async () => {
    auth.hasSession = true;
    const res = await marksPOST(jsonReq("http://localhost/", { action: "review_queue", ids: [] }));
    expect(res.status).toBe(200);
  });
});

describe("report-preview", () => {
  it("bez sesijas 401", async () => {
    const res = await previewPOST(jsonReq("http://localhost/", { payload: { vin: "WBAFF41030L065449" } }));
    expect(res.status).toBe(401);
  });

  it("ar sesiju bez payload 400", async () => {
    auth.hasSession = true;
    const res = await previewPOST(jsonReq("http://localhost/", {}));
    expect(res.status).toBe(400);
  });
});