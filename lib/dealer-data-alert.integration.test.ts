/**
 * Dīlera datu «datu nav» brīdinājums pēc OneAuto 206 (mock job, bez SMTP tīkla).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DealerDataJob } from "@/lib/dealer-data-job-types";

const SESSION = "cs_test_dealer_alert000000001";
const VIN = "WAUZZZ000000NODE1";

const h = vi.hoisted(() => ({
  job: null as DealerDataJob | null,
  mails: [] as unknown[],
  pushes: [] as unknown[],
}));

vi.mock("@/lib/dealer-data-job-store", () => ({
  readDealerDataJob: async () => h.job,
  upsertDealerDataJob: async (_sid: string, patch: Partial<DealerDataJob>) => {
    h.job = { ...h.job!, ...patch } as DealerDataJob;
    return h.job;
  },
}));
vi.mock("@/lib/admin-order-draft-store", () => ({
  readOrderDraft: async () => ({ orderEdits: { notes: "" } }),
}));
vi.mock("@/lib/stripe-payment-adjustments-store", () => ({
  readStripePaymentAdjustments: async () => ({ bySession: {} }),
}));
vi.mock("@/lib/email/send-transactional", () => ({
  isSmtpConfigured: () => true,
  sendAdminDealerDataAlertEmail: vi.fn(async (opts: unknown) => {
    h.mails.push(opts);
  }),
}));
vi.mock("@/lib/admin-push", () => ({
  sendAdminPush: vi.fn(async (msg: unknown) => {
    h.pushes.push(msg);
    return { sent: 1, removed: 0 };
  }),
}));
vi.mock("@/lib/notify", () => ({ getAdminOrderNotifyEmail: () => "admin@example.com" }));

const { sendDealerDataAlertIfNeeded } = await import("@/lib/dealer-data-alert");

function noDataJob(): DealerDataJob {
  return {
    sessionId: SESSION,
    vin: VIN,
    status: "no_data",
    attempts: 1,
    trigger: "webhook",
    paidOutcomes: { oe_service_history: "no_data" },
    createdAt: "2026-11-27T10:00:00.000Z",
    updatedAt: "2026-11-27T10:00:05.000Z",
  };
}

describe("sendDealerDataAlertIfNeeded (OneAuto datu nav)", () => {
  beforeEach(() => {
    h.job = noDataJob();
    h.mails.length = 0;
    h.pushes.length = 0;
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "");
  });

  it("pēc http_206 iznākuma sūta admin push un e-pastu vienu reizi", async () => {
    const key = await sendDealerDataAlertIfNeeded(SESSION, { trigger: "webhook", job: h.job });
    expect(key).toBe("no_data");
    expect(h.pushes).toHaveLength(1);
    expect(h.mails).toHaveLength(1);
    expect(h.job?.alert?.key).toBe("no_data");

    const again = await sendDealerDataAlertIfNeeded(SESSION, { trigger: "webhook", job: h.job });
    expect(again).toBeNull();
    expect(h.pushes).toHaveLength(1);
  });
});