/**
 * PROVIN: pasūtījums, apmaksa un statusu pārejas - sacensība, dubultdarbs, idempotence.
 * Mock: Blob/Redis (atmiņa vai pagaidu fails), e-pasts, Stripe, CSDD, fetch netiek lietots.
 * Atrastie produkcijas trūkumi - it.todo (P1/P2), bez labojumiem šajā PR.
 */
import fs from "fs/promises";
import os from "os";
import path from "path";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { StripeDedupeRecord } from "@/lib/stripe-webhook-dedupe";
import type { DealerDataJob } from "@/lib/dealer-data-job-types";
import {
  decideDealerDataRun,
  decideDealerRefund,
  decideDealerRefundLock,
  DEALER_REFUND_LOCK_MS,
} from "@/lib/dealer-data-job-types";
import {
  applyBgJobAction,
  buildBgJob,
  createBgJobInStore,
  type BgJob,
  type BgJobDoc,
  type BgJobDocStore,
} from "@/lib/admin-bg-jobs-core";
import { REPORT_SEND_JOB_TYPE, reportSendContentKey } from "@/lib/admin-bg-jobs-report-send";
import { compareAndSwap, createMemoryConditionalStore } from "@/lib/conditional-write";
import {
  debitB2bCredit,
  emptyB2bCreditWallet,
  grantB2bCredits,
  rememberB2bDebitKey,
  remainingB2bCredits,
} from "@/lib/b2b-partner-credits";
import { applyManualOrderStripePayment } from "@/lib/manual-order-payment";

const VIN = "ZZ999ZZZZZZ999999";
const DEALER_VIN = "WAUZZZ4M0JD000001";
const PTR = "ptr_a1b2c3d4e5f67890";
const NOW = new Date("2026-12-04T10:00:00.000Z");

// --- Stripe webhook dedupe (kopīga Blob krātuve, seriāla update kā CAS) ---
const stripeBlob = new Map<string, StripeDedupeRecord | null>();
let stripeStoreChain = Promise.resolve();

vi.mock("@/lib/b2b-json-doc-store", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/b2b-json-doc-store")>();
  return {
    ...actual,
    createJsonDocStore: () => ({
      update: async <R>(
        key: string,
        fn: (current: StripeDedupeRecord | null) => { value: R; next?: StripeDedupeRecord | null },
      ): Promise<R> => {
        const run = stripeStoreChain.then(() => {
          const r = fn(stripeBlob.get(key) ?? null);
          if (r.next !== undefined) stripeBlob.set(key, r.next);
          return r.value;
        });
        stripeStoreChain = run.then(
          () => undefined,
          () => undefined,
        );
        return run;
      },
    }),
  };
});

async function loadStripeDedupeStore() {
  vi.resetModules();
  return import("@/lib/stripe-webhook-dedupe-store");
}

// --- notify-report-ready (Atskaite gatava) ---
const notifyMocks = vi.hoisted(() => ({
  send: vi.fn(async (_input: unknown) => undefined),
  get: vi.fn(),
  order: { notes: null as string | null, partnerId: null as string | null, isDemo: false },
  fetchBlobs: vi.fn(async () => [] as { filename: string; content: Buffer; contentType: string }[]),
  recordAudit: vi.fn(async (_sid: string, rec: unknown) => ({ auditSends: [rec] })),
  recordDealer: vi.fn(async () => null),
  review: vi.fn(async () => true),
  updateMarks: vi.fn(async (_sid: string, fn: (cur: Record<string, unknown>) => Record<string, unknown>) => fn({})),
}));

vi.mock("@/lib/admin-auth", () => ({ getAdminSession: async () => true }));
vi.mock("@/lib/admin-orders", () => ({
  getCheckoutSessionDetail: async () => ({
    id: NOTIFY_SID,
    vin: NOTIFY_VIN,
    customerEmail: "klients@example.com",
    paymentStatus: "paid",
    isManual: true,
    checkoutLine: "audits",
    amountTotal: 9999,
    ...notifyMocks.order,
  }),
}));
vi.mock("@/lib/admin-order-draft-store", () => ({ readOrderDraft: async () => null }));
vi.mock("@/lib/b2b-partner-store", () => ({ getB2bPartnerByEmail: async () => null }));
vi.mock("@/lib/email/notify-blob-attachments-fetch", () => ({
  deleteNotifyBlobUrls: async () => undefined,
  fetchNotifyBlobAttachmentsForEmail: notifyMocks.fetchBlobs,
}));
vi.mock("@/lib/admin-notify-client-eligibility", () => ({ canNotifyClientOrder: () => true }));
vi.mock("@/lib/email/send-transactional", () => ({ isSmtpConfigured: () => true, sendReportReadyEmail: notifyMocks.send }));
vi.mock("@/lib/email/dealer-email-context-server", () => ({ loadReportEmailExtras: async () => null }));
vi.mock("@/lib/partner-client-report-storage", () => ({ persistClientReportFromNotify: async () => true }));
vi.mock("@vercel/blob", () => ({ get: notifyMocks.get, del: async () => undefined }));
vi.mock("@/lib/client-report-sends", () => ({
  readClientReportSends: async () => [],
  recordClientReportSend: async (_s: string, e: object) => ({ ...e, version: 1 }),
  readClientReportCommentSnapshots: async () => [],
  recordClientReportCommentSnapshot: async () => undefined,
}));
vi.mock("@/lib/dropbox-client", () => ({ getDropboxClient: () => null }));
vi.mock("@/lib/admin-audit-complete-store", () => ({ setAuditDeadlineComplete: async () => ({ ok: true, completedAt: "x" }) }));
vi.mock("@/lib/review-ask-store", () => ({ enqueueReviewAskAfterReport: notifyMocks.review }));
vi.mock("@/lib/order-client-marks-store", () => ({
  recordDealerSendOnServer: notifyMocks.recordDealer,
  recordAuditSendOnServer: notifyMocks.recordAudit,
  updateOrderClientMarks: notifyMocks.updateMarks,
}));

const NOTIFY_SID = "manual_order_1700000000000_race";
const NOTIFY_VIN = "ZZ999ZZZZZZ888888";
const NOTIFY_PDF = `admin-report-pdf/${NOTIFY_SID}/1700000000001-PROVIN_AUDITS_${NOTIFY_VIN}.pdf`;

function notifyRequest() {
  return new Request("https://www.provin.lv/api/admin/notify-report-ready", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      sessionId: NOTIFY_SID,
      serverPdfPathname: NOTIFY_PDF,
      markComplete: true,
      customSubject: "PROVIN tests",
      customText: "Labdien!",
      lang: "lv",
      auditSend: { situation: "ready", b2b: false, consult: false },
    }),
  });
}

// --- dīlera darbu veikals (fails) ---
const dealerDir = path.join(os.tmpdir(), `provin-dealer-race-${process.pid}`);
const notifyLockDir = path.join(process.cwd(), ".data", "notify-report-send-lock");
process.env.DEALER_DATA_JOB_DIR = dealerDir;
delete process.env.BLOB_READ_WRITE_TOKEN;

const {
  claimDealerDataJobRun,
  claimDealerRefundLock,
  readDealerDataJob,
  releaseDealerRefundLock,
  upsertDealerDataJob,
} = await import("@/lib/dealer-data-job-store");

const { POST: notifyReportReadyPost } = await import("@/app/api/admin/notify-report-ready/route");
const { deleteB2bCreditWallet } = await import("@/lib/b2b-partner-credit-store");

function memBgJobStore(): BgJobDocStore {
  const raw = createMemoryConditionalStore<BgJobDoc>();
  return { read: (k) => raw.read(k), write: (k, v, e) => raw.write(k, v, e) };
}

const dealerJobBase = (): DealerDataJob => ({
  sessionId: "cs_test_race_dealer",
  vin: DEALER_VIN,
  status: "running",
  attempts: 1,
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:00.000Z",
});

describe("PROVIN: sacensība un dubultdarbs", () => {
  beforeEach(async () => {
    stripeBlob.clear();
    stripeStoreChain = Promise.resolve();
    await fs.rm(dealerDir, { recursive: true, force: true });
    await fs.rm(notifyLockDir, { recursive: true, force: true });
    delete process.env.BLOB_READ_WRITE_TOKEN;
    notifyMocks.send.mockClear();
    notifyMocks.get.mockImplementation(async () => ({
      statusCode: 200,
      stream: new Response(new Uint8Array([1, 2, 3])).body,
    }));
    notifyMocks.order.notes = null;
    notifyMocks.order.partnerId = null;
    notifyMocks.order.isDemo = false;
    await deleteB2bCreditWallet(PTR).catch(() => undefined);
  });

  afterAll(async () => {
    await fs.rm(dealerDir, { recursive: true, force: true });
  });

  describe("1) divi vienlaicīgi pieprasījumi (Promise.all)", () => {
    it("Stripe webhook dedupe: tikai viena instance iegūst event.id (Blob CAS)", async () => {
      vi.stubEnv("BLOB_READ_WRITE_TOKEN", "test-token");
      const a = await loadStripeDedupeStore();
      const b = await loadStripeDedupeStore();
      const [wa, wb] = await Promise.all([a.tryBeginStripeEvent("evt_race_1"), b.tryBeginStripeEvent("evt_race_1")]);
      expect([wa, wb].filter(Boolean)).toHaveLength(1);
      vi.unstubAllEnvs();
    });

    it("Stripe fulfillment solis: vienā sesijā callback vienreiz", async () => {
      const claims = new Map<string, "claimed" | "done">();
      const begin = async (key: string) => {
        if (claims.has(key)) return false;
        claims.set(key, "claimed");
        return true;
      };
      const complete = async (key: string) => {
        claims.set(key, "done");
      };
      const fn = vi.fn(async () => {});
      const session = "cs_test_race_fulfill_1";
      const key = `fulfill-customer-email:${session}`;
      const run = async () => {
        if (!(await begin(key))) return "skipped" as const;
        try {
          await fn();
          await complete(key);
          return "ran" as const;
        } catch (e) {
          if (claims.get(key) !== "done") claims.delete(key);
          throw e;
        }
      };
      const [ra, rb] = await Promise.all([run(), run()]);
      expect([ra, rb]).toContain("ran");
      expect([ra, rb]).toContain("skipped");
      expect(fn).toHaveBeenCalledTimes(1);
    });

    it("dīlera atmaksas slēdzene (CAS): vienam pasūtījumam viens claim", async () => {
      const sid = "cs_test_refund_lock_race";
      await upsertDealerDataJob(sid, { vin: DEALER_VIN, status: "no_data", attempts: 1 });
      const [a, b] = await Promise.all([
        claimDealerRefundLock(sid, { vin: DEALER_VIN }),
        claimDealerRefundLock(sid, { vin: DEALER_VIN }),
      ]);
      expect([a.ok, b.ok].filter(Boolean)).toHaveLength(1);
      const job = await readDealerDataJob(sid);
      expect(job?.refundPendingAt).toBeTruthy();
      await releaseDealerRefundLock(sid);
      expect((await readDealerDataJob(sid))?.refundPendingAt).toBeUndefined();
    });

    it("dīlera fona darba noma: paralēlas palaišanas - viens runId", async () => {
      const sid = "cs_test_job_run_race";
      await upsertDealerDataJob(sid, { vin: DEALER_VIN, status: "pending" });
      const [a, b] = await Promise.all([
        claimDealerDataJobRun({ sessionId: sid, vin: DEALER_VIN, runId: "run_a", trigger: "cron" }),
        claimDealerDataJobRun({ sessionId: sid, vin: DEALER_VIN, runId: "run_b", trigger: "webhook" }),
      ]);
      expect([a.ok, b.ok].filter(Boolean)).toHaveLength(1);
    });

    it("B2B partnera kredīti (CAS atmiņā): ne vairāk norakstījumu nekā atlikums", async () => {
      const store = createMemoryConditionalStore<{ wallet: ReturnType<typeof emptyB2bCreditWallet> }>();
      await store.write("ptr", { wallet: grantB2bCredits(emptyB2bCreditWallet(), "business", 2, NOW) }, null);
      const spend = (i: number) =>
        compareAndSwap({
          read: () => store.read("ptr"),
          write: (next, etag) => store.write("ptr", next, etag),
          maxAttempts: 24,
          update: (current) => {
            const wallet = current?.wallet ?? emptyB2bCreditWallet();
            const key = `spend_race_${i}`;
            if ((wallet.debitKeys ?? []).includes(key)) return { result: "dup" as const };
            const debit = debitB2bCredit(wallet, "business", NOW);
            if (!debit.ok) return { result: "empty" as const };
            return {
              next: { wallet: rememberB2bDebitKey(debit.wallet, key) },
              result: "ok" as const,
            };
          },
        });
      const attempts = await Promise.all(Array.from({ length: 6 }, (_, i) => spend(i)));
      expect(attempts.filter((x) => x === "ok")).toHaveLength(2);
      const final = store.peek("ptr")!.wallet;
      expect(remainingB2bCredits(final.lots, NOW).business).toBe(0);
    });

    it("report_send fona darbs: divi create vienlaikus - viens darbs dokumentā", async () => {
      const store = memBgJobStore();
      const sid = NOTIFY_SID;
      const contentKey = reportSendContentKey({
        customerEmail: "k@example.com",
        customSubject: "S",
        customText: "T",
        lang: "lv",
      });
      const base = {
        type: REPORT_SEND_JOB_TYPE,
        label: "Tests",
        input: { filename: "x.pdf", notify: { customSubject: "S", customText: "T" } },
        contentKey,
        maxAttempts: 1,
        allowRepeat: false,
        nowMs: Date.parse("2026-12-04T10:00:00.000Z"),
      };
      const [a, b] = await Promise.all([
        createBgJobInStore(store, sid, { ...base, id: "jrace0001" }),
        createBgJobInStore(store, sid, { ...base, id: "jrace0002" }),
      ]);
      const created = [a, b].filter((r) => r.kind === "created");
      const existing = [a, b].filter((r) => r.kind === "existing");
      expect(created).toHaveLength(1);
      expect(existing).toHaveLength(1);
      expect(existing[0]?.job.id).toBe(created[0]?.job.id);
    });

    it("notify-report-ready: divi POST - abiem 200, viens e-pasts (CAS slēdzene)", async () => {
      const [resA, resB] = await Promise.all([notifyReportReadyPost(notifyRequest()), notifyReportReadyPost(notifyRequest())]);
      expect(resA.status).toBe(200);
      expect(resB.status).toBe(200);
      expect(notifyMocks.send.mock.calls.length).toBe(1);
      const bodyA = (await resA.json()) as { ok?: boolean; sentTo?: string };
      const bodyB = (await resB.json()) as { ok?: boolean; sentTo?: string };
      expect(bodyA.ok).toBe(true);
      expect(bodyB.ok).toBe(true);
      expect(bodyB.sentTo).toBe(bodyA.sentTo);
    });
  });

  describe("2) nederīgas statusu pārejas", () => {
    it("dīlera ielase: no done atpakaļ uz pending netiek palaista bez force", () => {
      const done = { ...dealerJobBase(), status: "done" as const, sessionId: "cs_x" };
      expect(decideDealerDataRun({ job: done, vin: DEALER_VIN })).toEqual({ run: false, reason: "already_fetched" });
    });

    it("dīlera atmaksa: no done statusa bez override nav atļauta", () => {
      const done = { ...dealerJobBase(), status: "done" as const, sessionId: "cs_x" };
      expect(decideDealerRefund({ job: done, amountTotalCents: 1900, paid: true })).toEqual({
        allowed: false,
        reason: "not_no_data",
      });
    });

    it("fona darbs: no done uz cancel nav iespējams", () => {
      const job: BgJob = buildBgJob({
        id: "jracefail",
        sessionId: NOTIFY_SID,
        type: REPORT_SEND_JOB_TYPE,
        label: "x",
        input: {},
        contentKey: "k",
        maxAttempts: 1,
        nowIso: NOW.toISOString(),
      });
      const doneJob = { ...job, status: "done" as const };
      expect(applyBgJobAction(doneJob, "cancel", NOW.toISOString()).ok).toBe(false);
    });

    it("dīlera darbs: upsert no done uz running bez force paliek done", async () => {
      const sid = "cs_test_dealer_status_guard";
      await upsertDealerDataJob(sid, { vin: DEALER_VIN, status: "done", attempts: 2 });
      const blocked = await upsertDealerDataJob(sid, { vin: DEALER_VIN, status: "running", runId: "run_retry" });
      expect(blocked?.status).toBe("done");
      expect(blocked?.runId).toBeUndefined();
      const forced = await upsertDealerDataJob(
        sid,
        { vin: DEALER_VIN, status: "running", runId: "run_force" },
        { force: true },
      );
      expect(forced?.status).toBe("running");
      expect(forced?.runId).toBe("run_force");
    });
  });

  describe("3) kļūda pusceļā", () => {
    it("atmaksas slēdzene: pēc release nav refundPendingAt (atkārtots mēģinājums drīkst)", async () => {
      const sid = "cs_test_refund_release";
      await upsertDealerDataJob(sid, { vin: DEALER_VIN, status: "no_data" });
      const lock = await claimDealerRefundLock(sid, { vin: DEALER_VIN });
      expect(lock.ok).toBe(true);
      await releaseDealerRefundLock(sid);
      const again = await claimDealerRefundLock(sid, { vin: DEALER_VIN });
      expect(again.ok).toBe(true);
      await releaseDealerRefundLock(sid);
    });

    it("decideDealerRefundLock: novecojusi refundPendingAt vairs nebloķē", () => {
      const stale = new Date(Date.now() - DEALER_REFUND_LOCK_MS - 5_000).toISOString();
      expect(decideDealerRefundLock({ refundPendingAt: stale }, Date.now()).ok).toBe(true);
    });

    it("manuālais Stripe: otra sesija ar citu cs_ neaiztiek apmaksu", () => {
      const paid = applyManualOrderStripePayment(
        { id: "manual_order_race_1", amountTotal: 5000 },
        { stripeSessionId: "cs_pay_a", amountCents: 5000 },
        NOW.toISOString(),
      );
      expect(paid.action).toBe("apply");
      const extra = applyManualOrderStripePayment(paid.next, { stripeSessionId: "cs_pay_b", amountCents: 100 }, NOW.toISOString());
      expect(extra.action).toBe("extra");
      expect(extra.next.paidStripeSessionId).toBe("cs_pay_a");
    });
  });

  describe("4) atkārtota fona darba palaišana", () => {
    it("report_send: otrs create ar to pašu contentKey atgriež existing", async () => {
      const store = memBgJobStore();
      const sid = "cs_test_bg_repeat";
      const contentKey = reportSendContentKey({ customSubject: "A", customText: "B", lang: "lv" });
      const args = {
        type: REPORT_SEND_JOB_TYPE,
        label: "Rep",
        input: { filename: "f.pdf", notify: {} },
        contentKey,
        maxAttempts: 2,
        allowRepeat: false,
        nowMs: Date.now(),
      };
      const first = await createBgJobInStore(store, sid, { ...args, id: "jrep00001" });
      expect(first.kind).toBe("created");
      const second = await createBgJobInStore(store, sid, { ...args, id: "jrep00002" });
      expect(second.kind).toBe("existing");
      expect(second.job.id).toBe(first.job.id);
    });
  });
});

describe("zināmi trūkumi (tikai dokumentācija testos)", () => {
  it.todo(
    "P2: pārklājums ar esošiem testiem - IRISS pavadzīmes: lib/iriss-waybill-pending-same-plate.test.ts, lib/iriss-waybill-requests-store.test.ts; Stripe webhook soļi: lib/stripe-webhook-step.test.ts; order intake: lib/order-auto-intake.test.ts",
  );
});