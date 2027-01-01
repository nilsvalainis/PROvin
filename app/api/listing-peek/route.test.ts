import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  create: vi.fn(),
  snapshot: vi.fn(),
  email: vi.fn(async (_: Record<string, unknown>) => undefined),
  push: vi.fn(async () => ({ sent: 0, removed: 0 })),
}));
vi.mock("next/server", async (orig) => ({ ...(await orig<typeof import("next/server")>()), after: () => undefined }));
vi.mock("@/lib/listing-peek-store", () => ({ createListingPeek: h.create, getListingPeekQueueSnapshot: h.snapshot, isListingPeekRateLimitExempt: () => false }));
vi.mock("@/lib/email/send-transactional", () => ({ isSmtpConfigured: () => true, sendListingPeekLeadEmail: h.email }));
vi.mock("@/lib/notify", () => ({ getAdminOrderNotifyEmail: () => "admin@example.test" }));
vi.mock("@/lib/admin-push", () => ({ sendAdminPush: h.push }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: async () => ({ ok: true }) }));
vi.mock("@/lib/admin-auth", () => ({ getAdminSession: async () => null }));
vi.mock("@/lib/quick-eval-auto", () => ({ runQuickEvalAuto: async () => ({}) }));

import { GET, POST } from "@/app/api/listing-peek/route";

const LEAD = {
  email: "klients@example.test",
  phone: "+37120000000",
  listingUrl: "https://www.ss.lv/msg/lv/transport/cars/audi/a4/abcde.html",
  vin: "WVWZZZ1JZ3W386752",
  heardAbout: "google",
};
const post = () => POST(new Request("http://x/api/listing-peek", { method: "POST", body: JSON.stringify(LEAD) }));

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("ātrā vērtējuma pieteikums", () => {
  it("krātuves kļūda: klients redz kļūdu, Nils saņem e-pastu ar visiem datiem", async () => {
    h.create.mockRejectedValueOnce(new Error("Failed to fetch blob: 429"));
    const res = await post();
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: "store_failed" });
    expect(h.email).toHaveBeenCalledTimes(1);
    expect(h.email.mock.calls[0]![0]).toMatchObject({ id: null, email: LEAD.email, phone: LEAD.phone, vin: LEAD.vin });
  });

  it("push kļūda neaptur e-pastu un atbildi", async () => {
    h.create.mockResolvedValueOnce({ ok: true, entry: { id: "p1", ...LEAD }, queue: true });
    h.push.mockRejectedValueOnce(new Error("push"));
    const res = await post();
    expect(await res.json()).toEqual({ ok: true, id: "p1", queue: true });
    expect(h.email).toHaveBeenCalledTimes(1);
  });

  it("rinda: publiski tikai jā/nē bez skaita; krātuves kļūda formu neietekmē", async () => {
    h.snapshot.mockResolvedValueOnce({ openCount: 7, busy: true });
    const res = await GET();
    expect(await res.json()).toEqual({ queue: true });
    h.snapshot.mockRejectedValueOnce(new Error("blob"));
    const down = await GET();
    expect(down.status).toBe(200);
    expect(down.headers.get("Cache-Control")).toBe("no-store");
    expect(await down.json()).toEqual({ queue: false });
  });
});
