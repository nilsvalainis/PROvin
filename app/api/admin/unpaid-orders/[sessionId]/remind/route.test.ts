import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  log: [] as string[],
  upsert: vi.fn(),
  send: vi.fn(),
}));
vi.mock("@/lib/admin-auth", () => ({ getAdminSession: async () => ({ ok: true }) }));
vi.mock("@/lib/admin-unpaid-orders", () => ({
  listUnpaidAdminOrders: async () => ({
    rows: [{ sessionId: "cs_test_u1", aliasSessionIds: [], email: "klients@example.test", vin: "", remindable: true, created: 1, status: "expired", paymentStatus: "unpaid", amountTotal: 7999, currency: "EUR", locale: "lv" }],
    stripeError: null,
  }),
  paidIdentitiesForUnpaidFilter: async () => [],
}));
vi.mock("@/lib/admin-unpaid-reminder-store", () => ({ findUnpaidReminderRecord: () => null, listUnpaidReminderRecords: async () => [], upsertUnpaidReminderRecord: h.upsert }));
vi.mock("@/lib/email/send-transactional", () => ({ isSmtpConfigured: () => true, trySendUnpaidOrderReminderEmail: h.send }));
vi.mock("@/lib/messages/message-runtime", () => ({ warmMessageTemplatesCache: async () => undefined, getCachedMessageTemplatesDoc: () => null }));
vi.mock("@/lib/admin-unpaid-reminder-mail", () => ({ buildUnpaidReminderMailCopy: (o: { paymentUrl: string }) => ({ subject: "s", text: o.paymentUrl }) }));

import { POST } from "@/app/api/admin/unpaid-orders/[sessionId]/remind/route";

const post = () => POST(new Request("http://x", { method: "POST", body: "{}" }), { params: Promise.resolve({ sessionId: "cs_test_u1" }) });

beforeEach(() => {
  h.log.length = 0;
  h.upsert.mockReset().mockImplementation(async (r: { remindedAt: string | null }) => void h.log.push(r.remindedAt ? "atzīme" : "saite"));
  h.send.mockReset().mockImplementation(async () => (h.log.push("e-pasts"), true));
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("maksājuma atgādinājums", () => {
  it("saiti reģistrē pirms e-pasta", async () => {
    expect((await post()).status).toBe(200);
    expect(h.log).toEqual(["saite", "e-pasts", "atzīme"]);
  });

  it("saiti nevar saglabāt - e-pasts neaiziet", async () => {
    h.upsert.mockReset().mockRejectedValue(new Error("429"));
    expect((await post()).status).toBe(503);
    expect(h.send).not.toHaveBeenCalled();
  });

  it("e-pasts neaizgāja - nav atzīmes «nosūtīts», var mēģināt vēlreiz", async () => {
    h.send.mockReset().mockResolvedValue(false);
    expect((await post()).status).toBe(502);
    expect(h.log).toEqual(["saite"]);
  });
});
