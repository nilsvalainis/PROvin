import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ session: true as boolean, fetched: null as string | null }));

vi.mock("@/lib/admin-auth", () => ({ getAdminSession: async () => (h.session ? { sub: "admin" } : null) }));
vi.mock("@/lib/listing-scrape-server", () => ({
  fetchListingAiSnapshot: async (url: string) => {
    h.fetched = url;
    return { ok: true, host: "test", fetchedAt: new Date().toISOString(), url, pageTitle: null, description: null, options: [], photoCount: null, daysListed: null, postedDateRaw: null, currentKm: null, currentPriceEur: null, priceChanges: [] };
  },
}));

import { POST } from "@/app/api/admin/scrape-listing/route";
import { NON_HTTP_SCHEMES, urlOverMaxLen } from "@/lib/security-url-test-vectors";

function req(body: unknown): Request {
  return new Request("https://www.provin.lv/api/admin/scrape-listing", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/admin/scrape-listing (URL drošība)", () => {
  beforeEach(() => {
    h.session = true;
    h.fetched = null;
  });

  it("401 bez admin sesijas", async () => {
    h.session = false;
    expect((await POST(req({ url: "https://www.ss.lv/msg/lv/a/b.html" }))).status).toBe(401);
    expect(h.fetched).toBeNull();
  });

  it("400 invalid_json", async () => {
    const bad = new Request("https://www.provin.lv/api/admin/scrape-listing", { method: "POST", body: "{" });
    expect((await POST(bad)).status).toBe(400);
  });

  it("400 invalid_url: tukšs, javascript, data", async () => {
    for (const url of ["", "   ", ...NON_HTTP_SCHEMES]) {
      const res = await POST(req({ url }));
      expect(res.status, url).toBe(400);
      expect(await res.json()).toEqual({ error: "invalid_url" });
    }
    expect(h.fetched).toBeNull();
  });

  it("400 invalid_url: pārāk gara saite", async () => {
    const res = await POST(req({ url: urlOverMaxLen(2100) }));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "invalid_url" });
    expect(h.fetched).toBeNull();
  });

  it("derīga ss.lv saite izsauc snapshot", async () => {
    const url = "https://www.ss.lv/msg/lv/transport/cars/a/b.html";
    expect((await POST(req({ url }))).status).toBe(200);
    expect(h.fetched).toBe(url);
  });

  it("400 invalid_url: metadata IP netiek fetchots", async () => {
    const url = "http://169.254.169.254/latest/meta-data/inst";
    const res = await POST(req({ url }));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "invalid_url" });
    expect(h.fetched).toBeNull();
  });
});