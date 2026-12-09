import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ session: true as boolean, fetched: null as string | null }));

vi.mock("@/lib/admin-auth", () => ({ getAdminSession: async () => (h.session ? { sub: "admin" } : null) }));
vi.mock("@/lib/listing-price-history", () => ({
  LISTING_HISTORY_HTML_MAX_CHARS: 500_000,
  fetchListingPriceHistory: async (url: string) => {
    h.fetched = url;
    return { ok: true, host: "adify", fetchedAt: "", daysListed: null, postedDateRaw: null, currentKm: null, currentPriceEur: null, priceChanges: [] };
  },
  snapshotFromVendorHistoryHtml: () => ({ ok: true }),
}));

import { POST } from "@/app/api/admin/adify-history/route";
import { NON_HTTP_SCHEMES } from "@/lib/security-url-test-vectors";

function req(body: unknown): Request {
  return new Request("https://www.provin.lv/api/admin/adify-history", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/admin/adify-history (URL drošība)", () => {
  beforeEach(() => {
    h.session = true;
    h.fetched = null;
  });

  it("401 bez admin sesijas", async () => {
    h.session = false;
    expect((await POST(req({ url: "https://www.ss.lv/msg/lv/a/b.html" }))).status).toBe(401);
  });

  it("400 invalid_url un neizsauc fetch", async () => {
    for (const url of NON_HTTP_SCHEMES) {
      expect((await POST(req({ url }))).status).toBe(400);
    }
    expect(h.fetched).toBeNull();
  });

  it("derīga saite izsauc fetchListingPriceHistory", async () => {
    const url = "https://www.ss.lv/msg/lv/transport/cars/a/b.html";
    expect((await POST(req({ url }))).status).toBe(200);
    expect(h.fetched).toBe(url);
  });

  it("inline html neizsauc fetch", async () => {
    const res = await POST(req({ url: "https://www.ss.lv/msg/lv/a/b.html", html: "<p>x</p>" }));
    expect(res.status).toBe(200);
    expect(h.fetched).toBeNull();
  });
});