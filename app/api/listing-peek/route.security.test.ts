import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: async () => ({ ok: true as const, retryAfterSec: 0 }),
}));
vi.mock("@/lib/admin-auth", () => ({ getAdminSession: async () => null }));
vi.mock("@/lib/listing-peek-store", () => ({
  createListingPeek: async () => ({ ok: false, reason: "should_not_run", retryAfterSec: 60 }),
  isListingPeekRateLimitExempt: () => false,
}));
vi.mock("@/lib/email/send-transactional", () => ({ isSmtpConfigured: () => false, sendListingPeekLeadEmail: async () => undefined }));
vi.mock("@/lib/quick-eval-auto", () => ({ runQuickEvalAuto: async () => undefined }));
vi.mock("@/lib/admin-push", () => ({ sendAdminPush: async () => undefined }));

import { POST } from "@/app/api/listing-peek/route";
import { NON_HTTP_SCHEMES } from "@/lib/security-url-test-vectors";

const BASE_BODY = {
  email: "tests@provin.lv",
  phone: "+37120000000",
  vin: "W0VZCYHZXN6843259",
  heardAbout: "google",
};

function req(body: unknown): Request {
  return new Request("https://www.provin.lv/api/listing-peek", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.10" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/listing-peek (listingUrl drošība)", () => {
  it("400 invalid_listing: javascript un data", async () => {
    for (const listingUrl of NON_HTTP_SCHEMES) {
      const res = await POST(req({ ...BASE_BODY, listingUrl }));
      expect(res.status, listingUrl).toBe(400);
      expect(await res.json()).toMatchObject({ error: "invalid_listing" });
    }
  });

  it("400 invalid_listing: tikai saknes URL bez parametriem", async () => {
    const res = await POST(req({ ...BASE_BODY, listingUrl: "https://www.ss.lv/" }));
    expect(res.status).toBe(400);
  });

  it.todo(
    "P2: app/api/listing-peek/route.ts - isPlausibleListingUrl var pieņemt privātus IP; fona automatika varētu fetchot SSRF mērķi",
  );
});