import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { sanitizeAdminNextPath } from "@/lib/admin-google-oidc";
import { fetchPartnerListingHtml } from "@/lib/business-partner-listing-fetch";
import {
  isAllowedListingSourceUrl,
  normalizeAllowedListingSourceUrl,
} from "@/lib/iriss-listings-platform";
import { isLogisticsListingUrl } from "@/lib/iriss-logistics-listing-parse";
import { fetchAndParseLogisticsListing } from "@/lib/iriss-logistics-listing-parse-server";
import { isFetchableIrissPdPhotoUrl } from "@/lib/iriss-piedavajumi-photo";
import { isAllowedListingScrapeHost } from "@/lib/listing-scrape";
import { fetchListingAiSnapshot } from "@/lib/listing-scrape-server";
import { canonicalizeListingUrl, isPlausibleListingUrl } from "@/lib/order-field-validation";
import {
  NON_HTTP_SCHEMES,
  OPEN_REDIRECT_NEXT_PATHS,
  SSRF_LISTING_LIKE_TARGETS,
} from "@/lib/security-url-test-vectors";

const PARTNER_DOMAINS = ["partner-dealer.example"] as const;

describe("open redirect: admin Google next ceļš", () => {
  it("neļauj ārēju URL, // protokolu un javascript/data", () => {
    for (const raw of OPEN_REDIRECT_NEXT_PATHS) {
      expect(sanitizeAdminNextPath(raw), raw).toBe("/admin");
    }
    expect(sanitizeAdminNextPath("/admin/orders?tab=1")).toBe("/admin/orders?tab=1");
  });
});

describe("SSRF: isPlausibleListingUrl (checkout / listing-peek ievade)", () => {
  it("noraida javascript:, data: un file:", () => {
    for (const raw of NON_HTTP_SCHEMES) {
      expect(isPlausibleListingUrl(raw), raw).toBe(false);
    }
  });

  it("noraida privātos IP un metadata mērķus", () => {
    for (const raw of SSRF_LISTING_LIKE_TARGETS) {
      if (raw.startsWith("file:") || raw.startsWith("gopher:")) continue;
      const canonical = canonicalizeListingUrl(raw);
      expect(isPlausibleListingUrl(canonical), canonical).toBe(false);
    }
  });

  it("pieņem ss.lv sludinājumu", () => {
    expect(isPlausibleListingUrl("https://www.ss.lv/msg/lv/transport/cars/a/b.html")).toBe(true);
  });
});

describe("SSRF: IRISS izsoļu avota URL", () => {
  it("noraida localhost, IP un nezināmas platformas", () => {
    expect(isAllowedListingSourceUrl("https://127.0.0.1/lot/1")).toBe(false);
    expect(isAllowedListingSourceUrl("https://169.254.169.254/")).toBe(false);
    expect(isAllowedListingSourceUrl("javascript:alert(1)")).toBe(false);
    expect(isAllowedListingSourceUrl("https://evil.example/car")).toBe(false);
  });

  it("atļauj zināmu platformu https", () => {
    const ok = normalizeAllowedListingSourceUrl("http://www.openlane.eu/en/findcar?makes=volvo");
    expect(ok).toMatch(/^https:\/\/www\.openlane\.eu/);
  });
});

describe("SSRF: listing scrape hosts", () => {
  it("noraida IP hostus un mobile.de apakšdomēnus", () => {
    expect(isAllowedListingScrapeHost("127.0.0.1")).toBe(false);
    expect(isAllowedListingScrapeHost("169.254.169.254")).toBe(false);
    expect(isAllowedListingScrapeHost("localhost")).toBe(false);
    expect(isAllowedListingScrapeHost("m.mobile.de")).toBe(false);
    expect(isAllowedListingScrapeHost("www.ss.com")).toBe(true);
  });

  describe("fetchListingAiSnapshot ar mock fetch", () => {
    afterEach(() => vi.unstubAllGlobals());

    it("neizsauc fetch uz metadata IP", async () => {
      const calls: string[] = [];
      vi.stubGlobal(
        "fetch",
        vi.fn(async (input: RequestInfo | URL) => {
          calls.push(String(input));
          return new Response("<html><title>x</title><body></body></html>", { status: 200 });
        }),
      );
      const target = "http://169.254.169.254/latest/meta-data/";
      const snap = await fetchListingAiSnapshot(target);
      expect(calls).toHaveLength(0);
      expect(snap.ok).toBe(false);
    });
  });
});

describe("SSRF: partnera sludinājuma fetch", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("neizpilda fetch uz localhost vai ārpus partnera domēna", async () => {
    const calls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        calls.push(String(input));
        return new Response("<html>VIN W0VZCYHZXN6843259</html>", { status: 200 });
      }),
    );
    const listing = `https://partner-dealer.example/auto/ZZ999-9.html`;
    const ok = await fetchPartnerListingHtml(listing, PARTNER_DOMAINS);
    expect(ok.ok).toBe(true);
    expect(calls).toEqual([listing]);

    calls.length = 0;
    const blocked = await fetchPartnerListingHtml("https://127.0.0.1/auto.html", PARTNER_DOMAINS);
    expect(blocked).toEqual({ ok: false, error: "host" });
    expect(calls).toHaveLength(0);
  });

  it("pāradresācija uz evil hostu netiek sekota", async () => {
    const calls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        calls.push(url);
        if (url.startsWith("https://partner-dealer.example/")) {
          return new Response(null, { status: 302, headers: { Location: "https://evil.example/x" } });
        }
        return new Response("html", { status: 200 });
      }),
    );
    const out = await fetchPartnerListingHtml("https://partner-dealer.example/a.html", PARTNER_DOMAINS);
    expect(out).toEqual({ ok: false, error: "host" });
    expect(calls).toHaveLength(1);
  });

  it("pāradresācija uz 169.254.169.254 netiek sekota", async () => {
    const calls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        calls.push(String(input));
        return new Response(null, {
          status: 302,
          headers: { Location: "http://169.254.169.254/latest/meta-data/" },
        });
      }),
    );
    const out = await fetchPartnerListingHtml("https://partner-dealer.example/a.html", PARTNER_DOMAINS);
    expect(out).toEqual({ ok: false, error: "host" });
    expect(calls).toHaveLength(1);
  });
});

describe("SSRF: loģistikas sludinājuma parse", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("noraida metadata un nezināmus hostus", () => {
    expect(isLogisticsListingUrl("http://169.254.169.254/latest/meta-data/")).toBe(false);
    expect(isLogisticsListingUrl("https://www.ss.lv/msg/lv/a/b.html")).toBe(false);
    expect(isLogisticsListingUrl("https://www.openlane.eu/en/findcar?makes=volvo")).toBe(true);
    expect(isLogisticsListingUrl("https://www.auto1.com/en/app/merchant/car/ZZ999")).toBe(true);
  });

  it("ar mock fetch neizsauc privātu IP", async () => {
    const calls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        calls.push(`${String(input)}|${init?.redirect ?? ""}`);
        return new Response("<html></html>", { status: 200 });
      }),
    );
    const target = "http://127.0.0.1:3040/admin";
    const parsed = await fetchAndParseLogisticsListing(target);
    expect(parsed.ok).toBe(false);
    expect(calls).toHaveLength(0);
  });
});

describe("SSRF: IRISS piedāvājumu foto URL", () => {
  it("noraida IP un localhost", () => {
    expect(isFetchableIrissPdPhotoUrl("https://127.0.0.1/a.jpg")).toBe(false);
    expect(isFetchableIrissPdPhotoUrl("https://localhost/a.jpg")).toBe(false);
  });

  it("noraida nezināmus https hostus", () => {
    expect(isFetchableIrissPdPhotoUrl("https://evil.example/x.jpg")).toBe(false);
  });

  it("atļauj zināmus izsoles CDN", () => {
    expect(isFetchableIrissPdPhotoUrl("https://cdn.autobid.de/data/cars/x.jpg")).toBe(true);
    expect(isFetchableIrissPdPhotoUrl("https://img-pa.auto1.com/x.jpg")).toBe(true);
    expect(isFetchableIrissPdPhotoUrl("https://images.openlane.eu/a.jpg")).toBe(true);
  });
});