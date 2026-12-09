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

  it.todo(
    "P2: lib/order-field-validation.ts isPlausibleListingUrl nepārbauda privātos IP un metadata (piem. 169.254.169.254) - publiskās formas var pieņemt SSRF mērķi",
  );

  it("šodien daži privātie IP iziet cauri (dokumentēts)", () => {
    for (const raw of SSRF_LISTING_LIKE_TARGETS) {
      if (raw.startsWith("file:") || raw.startsWith("gopher:")) continue;
      const canonical = canonicalizeListingUrl(raw);
      const passes = isPlausibleListingUrl(canonical);
      if (raw.includes("169.254") || raw.includes("127.0.0.1") || raw.includes("10.0.0.1")) {
        expect(passes, canonical).toBe(true);
      }
    }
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
  it.todo(
    "P1: lib/listing-scrape.ts isAllowedListingScrapeHost atļauj jebkuru hostname ar punktu (iesk. 127.0.0.1, 169.254.169.254) - fetchListingAiSnapshot var sasniegt iekšējos servisus",
  );

  it("šodien IP hosti scrape allowlistā (zināms risks)", () => {
    expect(isAllowedListingScrapeHost("127.0.0.1")).toBe(true);
    expect(isAllowedListingScrapeHost("169.254.169.254")).toBe(true);
    expect(isAllowedListingScrapeHost("localhost")).toBe(false);
    expect(isAllowedListingScrapeHost("m.mobile.de")).toBe(false);
  });

  describe("fetchListingAiSnapshot ar mock fetch", () => {
    afterEach(() => vi.unstubAllGlobals());

    it("neizsauc fetch uz metadata IP, ja hostu vēlāk aizliedz (tagad var izsaukt)", async () => {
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
      if (isAllowedListingScrapeHost("169.254.169.254")) {
        expect(calls.length).toBeGreaterThan(0);
        expect(calls[0]).toContain("169.254.169.254");
        expect(snap.ok).toBeDefined();
      } else {
        expect(calls).toHaveLength(0);
      }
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

  it.todo(
    "P1: lib/iriss-logistics-listing-parse.ts isLogisticsListingUrl atļauj jebkuru http(s) URL - fetchAndParseLogisticsListing var fetchot iekšējās adreses",
  );

  it("šodien isLogisticsListingUrl pieņem metadata URL", () => {
    expect(isLogisticsListingUrl("http://169.254.169.254/latest/meta-data/")).toBe(true);
  });

  it("ar mock fetch tiešais zvans uz IP notiek, ja URL tiek pieņemts", async () => {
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
    if (isLogisticsListingUrl(target)) {
      expect(calls.some((c) => c.startsWith(target))).toBe(true);
    }
  });
});

describe("SSRF: IRISS piedāvājumu foto URL", () => {
  it("noraida IP un localhost", () => {
    expect(isFetchableIrissPdPhotoUrl("https://127.0.0.1/a.jpg")).toBe(false);
    expect(isFetchableIrissPdPhotoUrl("https://localhost/a.jpg")).toBe(false);
  });

  it.todo(
    "P2: lib/iriss-piedavajumi-photo.ts isFetchableIrissPdPhotoUrl atļauj jebkuru https hostu ar punktu - fetchPhoto var sasniegt ārēju evil.example",
  );
});