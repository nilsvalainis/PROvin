/**
 * Cron maršruti ar e-pastu/push: dubults izsaukums nedublē blakusiedarbību (mock krātuve).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { UnpaidOrderRow } from "@/lib/admin-unpaid-orders-core";

vi.mock("server-only", () => ({}));

const listUnpaidAdminOrders = vi.fn();
const sendAdminPush = vi.fn();
let stored: Record<string, string> = {};
let durable = true;

vi.mock("@/lib/admin-unpaid-orders", () => ({ listUnpaidAdminOrders: (...a: unknown[]) => listUnpaidAdminOrders(...a) }));
vi.mock("@/lib/admin-push", () => ({ sendAdminPush: (...a: unknown[]) => sendAdminPush(...a) }));
vi.mock("@/lib/email/send-transactional", () => ({
  trySendUnpaidOrderReminderEmail: vi.fn(),
  isSmtpConfigured: () => true,
}));
vi.mock("@/lib/cron-notify-dedupe-store", () => ({
  isCronNotifyStoreDurable: () => durable,
  readCronNotifyEntries: async () => ({ ...stored }),
  writeCronNotifyEntries: async (_s: string, e: Record<string, string>) => {
    stored = { ...e };
    return true;
  },
}));

function row(id: string): UnpaidOrderRow {
  return {
    sessionId: id,
    aliasSessionIds: [],
    email: "klients@example.com",
    vin: "ZZ999ZZ999ZZZZZZZ",
    created: 1_790_000_000,
    amountTotal: 3900,
    currency: "EUR",
    status: "expired",
    paymentStatus: "unpaid",
    checkoutLine: "audit",
    productName: "Audits",
    ageHours: 30,
    attemptCount: 1,
    hasValidEmail: true,
    remindedAt: null,
    hidden: false,
    paymentPublicUrl: null,
    remindable: true,
  };
}

const NOW = Date.parse("2026-10-22T07:00:00Z");
const SECRET = "cron-idem-zz999";

describe("unpaid-orders-remind route", () => {
  beforeEach(() => {
    stored = {};
    durable = true;
    listUnpaidAdminOrders.mockReset();
    sendAdminPush.mockReset().mockResolvedValue({ sent: 1, removed: 0 });
    vi.stubEnv("CRON_SECRET", SECRET);
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });

  it("divkāršs GET ar pareizu Bearer nesūta admin push atkārtoti", async () => {
    listUnpaidAdminOrders.mockResolvedValue({ rows: [row("cs_zz999")], stripeError: null });
    const { GET } = await import("@/app/api/cron/unpaid-orders-remind/route");
    const req = () =>
      GET(new Request("http://127.0.0.1/api/cron/unpaid-orders-remind", { headers: { authorization: `Bearer ${SECRET}` } }));
    const a = await req();
    expect(a.status).toBe(200);
    vi.setSystemTime(NOW + 24 * 3600_000);
    const b = await req();
    expect(b.status).toBe(200);
    expect(sendAdminPush).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });
});