import { beforeEach, describe, expect, it, vi } from "vitest";

const rateLimit = { ok: true, retryAfterSec: 0 };
const rateLimitCalls: unknown[][] = [];

vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: async (...args: unknown[]) => {
    rateLimitCalls.push(args);
    return rateLimit;
  },
}));
vi.mock("@/lib/admin-auth", () => ({ getAdminSession: async () => false }));
vi.mock("@/lib/listing-peek-store", () => ({
  createListingPeek: async () => ({ ok: true, id: "peek-1" }),
  isListingPeekRateLimitExempt: () => false,
}));
vi.mock("@/lib/email/send-transactional", () => ({ isSmtpConfigured: () => false }));
vi.mock("@/lib/admin-push", () => ({ sendAdminPush: async () => undefined }));
vi.mock("next/server", async (importOriginal) => {
  const mod = await importOriginal<typeof import("next/server")>();
  return { ...mod, after: (fn: () => void) => fn() };
});

const { POST } = await import("@/app/api/listing-peek/route");

function validBody() {
  return {
    email: "lead@example.com",
    phone: "+37120000001",
    listingUrl: "https://www.ss.com/transport/cars/example/123",
    vin: "W0VZCYHZXN6843259",
    heardAbout: "google",
  };
}

beforeEach(() => {
  rateLimit.ok = true;
  rateLimit.retryAfterSec = 0;
  rateLimitCalls.length = 0;
});

describe("/api/listing-peek (kontaktu forma) rate limit", () => {
  it("burst limits -> 429 rate_limited", async () => {
    rateLimit.ok = false;
    rateLimit.retryAfterSec = 90;
    const res = await POST(
      new Request("https://www.provin.lv/api/listing-peek", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "198.51.100.4" },
        body: JSON.stringify(validBody()),
      }),
    );
    expect(res.status).toBe(429);
    const body = await res.json();
    expect(body).toMatchObject({ error: "rate_limited", retryAfterSec: 90 });
    expect(rateLimitCalls[0]?.[0]).toMatch(/^listing-peek-burst:/);
  });
});