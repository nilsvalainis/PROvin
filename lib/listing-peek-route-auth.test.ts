import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  admin: false,
  events: [] as string[],
}));

vi.mock("server-only", () => ({}));
vi.mock("next/server", async (orig) => ({ ...(await orig<typeof import("next/server")>()), after: () => undefined }));
vi.mock("@/lib/admin-auth", () => ({
  getAdminSession: async () => {
    state.events.push("session");
    return state.admin;
  },
}));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: async () => ({ ok: true, retryAfterSec: 0 }) }));
vi.mock("@/lib/listing-peek-store", () => ({
  createListingPeek: async () => ({ ok: false, reason: "queue_paused", retryAfterSec: 60 }),
  isListingPeekRateLimitExempt: () => false,
}));
vi.mock("@/lib/admin-push", () => ({ sendAdminPush: async () => undefined }));
vi.mock("@/lib/email/send-transactional", () => ({ isSmtpConfigured: () => false, sendListingPeekLeadEmail: async () => undefined }));
vi.mock("@/lib/notify", () => ({ getAdminOrderNotifyEmail: () => "" }));
vi.mock("@/lib/quick-eval-auto", () => ({ runQuickEvalAuto: async () => ({}) }));

import { POST } from "@/app/api/listing-peek/route";

const validBody = {
  email: "tests@example.com",
  phone: "37120000000",
  listingUrl: "https://www.ss.com/lv/transport/cars/bmw/12345678.html",
  vin: "WBA00000000000001",
  heardAbout: "instagram",
};

beforeEach(() => {
  state.admin = false;
  state.events = [];
});

describe("POST /api/listing-peek admin sesijas secība", () => {
  it("pārbauda admin sesiju pirms JSON nolasīšanas", async () => {
    const req = new Request("http://localhost/api/listing-peek", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(validBody),
    });
    vi.spyOn(req, "json").mockImplementation(async () => {
      state.events.push("json");
      return validBody;
    });

    await POST(req);
    expect(state.events.indexOf("session")).toBeLessThan(state.events.indexOf("json"));
  });
});