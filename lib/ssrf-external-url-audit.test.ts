/**
 * SSRF un ārējo URL drošības audits (tikai testi, bez produkcijas koda labojumiem).
 * Statiska inventarizācija + uzvedības pārbaudes ar mockiem (bez reāla tīkla).
 */
import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

import { fetchAuctionPhotoJpeg } from "@/lib/auction-photo-fetch";
import { fetchPartnerListingHtml } from "@/lib/business-partner-listing-fetch";
import { isAllowedListingScrapeHost } from "@/lib/listing-scrape";
import { fetchListingAiSnapshot } from "@/lib/listing-scrape-server";
import { isFetchableIrissPdPhotoUrl } from "@/lib/iriss-piedavajumi-photo";
import { isAllowedReportPdfRequestUrl } from "@/lib/report-pdf-server";
import {
  canonicalizeListingUrl,
  isPlausibleListingUrl,
  isValidHttpUrl,
} from "@/lib/order-field-validation";
import { isAllowedVinScanAuctionPhotoUrl } from "@/lib/order-vin-scan-photos";
import { isSafeThecarapiImageUrl } from "@/lib/thecarapi-photo-wait";

vi.mock("server-only", () => ({}));

const ROOT = path.resolve(__dirname, "..");

/** Ja pievieno jaunu trūkumu, palielini skaitu - CI krīt, ja saraksts un skaitlis nesakrīt. */
export const SSRF_KNOWN_DEBT_COUNT = 7;

export const SSRF_KNOWN_DEBTS = [
  {
    id: "listing-scrape-metadata-host",
    priority: "P1" as const,
    summary:
      "Publisks listingUrl (piem. POST /api/listing-peek) ar ceļu uz http://169.254.169.254/... iziet isPlausibleListingUrl un isAllowedListingScrapeHost; serveris var fetchot metadata.",
  },
  {
    id: "listing-scrape-ip-literal-host",
    priority: "P1" as const,
    summary:
      "isAllowedListingScrapeHost atļauj 127.0.0.1 un citus IP literāļus (izņemot localhost prefiksu); nav kopīga privātā IP bloķēšana kā izsoļu fotot.",
  },
  {
    id: "listing-url-ip-encoding",
    priority: "P1" as const,
    summary:
      "isPlausibleListingUrl pieņem alternatīvus IP pierakstus (decimāls, hex, octal), kas var apiet vienkāršu hostname filtru pēc DNS.",
  },
  {
    id: "listing-scrape-html-leak",
    priority: "P1" as const,
    summary:
      "Ja fetch izdodas, atbildes HTML nonāk ListingAiSnapshot un tiek atgriezts JSON (admin scrape / automātika), iespējama iekšējas atbildes noplūde.",
  },
  {
    id: "listing-scrape-redirect-follow",
    priority: "P2" as const,
    summary:
      "Tiešais fetch listing-scrape-server izmanto redirect=follow; pēc pāradresācijas uz citu hostu nav atkārtotas pārbaudes.",
  },
  {
    id: "iriss-pd-photo-redirect-follow",
    priority: "P2" as const,
    summary:
      "iriss-piedavajumi-photo lejupielādē ar redirect=follow bez per-hop hostu pārbaudes (admin / token maršruts).",
  },
  {
    id: "hostname-allowlist-no-resolve",
    priority: "P2" as const,
    summary:
      "Hostu allowlist funkcijas nepārbauda IP pēc DNS; iespējams DNS rebinding pret atļautu hostname.",
  },
] as const;

/** Lietotāja ievades virsmas, kur URL/host nonāk servera fetch / goto ceļā (atjaunini, ja pievieno jaunu). */
const SSRF_USER_INPUT_SURFACES = [
  {
    id: "listing-scrape-server",
    file: "lib/listing-scrape-server.ts",
    input: "listingUrl (sludinājums, adify/tirgusdati unwrap)",
    api: ["app/api/listing-peek/route.ts", "app/api/admin/scrape-listing/route.ts", "app/api/checkout/route.ts"],
  },
  {
    id: "listing-scrape-jina",
    file: "lib/listing-scrape.ts",
    fn: "fetchListingHtmlViaJina",
    input: "targetUrl",
  },
  {
    id: "auction-photo-fetch",
    file: "lib/auction-photo-fetch.ts",
    input: "izsoles bildes URL / TheCarApi uzticamās saites",
  },
  {
    id: "business-partner-listing-fetch",
    file: "lib/business-partner-listing-fetch.ts",
    input: "partnera listingUrl (Business poga)",
    api: ["app/b/p/[partnerId]/route.ts"],
  },
  {
    id: "iriss-piedavajumi-photo",
    file: "lib/iriss-piedavajumi-photo.ts",
    input: "ārējais photo.url importā",
    api: ["app/api/admin/iriss-piedavajumi/[id]/foto/[n]/route.ts"],
  },
  {
    id: "iriss-listings-photos-zip",
    file: "lib/iriss-listings-photos-zip.ts",
    input: "marketplace bildes URL saraksts",
  },
  {
    id: "report-pdf-render-csp",
    file: "lib/report-pdf-server.ts",
    input: "HTML iegultie resursi (ne tīkla fetch serverī)",
  },
  {
    id: "listing-history-relay",
    file: "lib/listing-history-relay.ts",
    input: "listing URL Hetzner Chrome relejam",
  },
  {
    id: "adify-listing-history",
    file: "lib/adify-listing-history.ts",
    input: "listingUrl vēstures pieprasījumam",
  },
  {
    id: "tirgusdati-listing-history",
    file: "lib/tirgusdati-listing-history-server.ts",
    input: "listingUrl",
  },
  {
    id: "iriss-logistics-listing-parse",
    file: "lib/iriss-logistics-listing-parse-server.ts",
    input: "sludinājuma saite loģistikai",
  },
  {
    id: "asv-oneauto-api",
    file: "lib/asv-oneauto-api.ts",
    input: "izsoles attēlu URL (admin)",
  },
  {
    id: "vendor-archive-relay",
    file: "lib/vendor-archive-relay.ts",
    input: "relaye nodotais listing/photo konteksts",
  },
  {
    id: "vin-sources-http",
    file: "lib/vin-sources/http.ts",
    input: "VIN avota URL (ne klienta brīvas saites)",
  },
  {
    id: "relay-listings-vinscan",
    file: "relay/provin-listings/lib/vinscan-page.mjs",
    input: "page.goto / navigācija uz izsoles lapām",
  },
  {
    id: "relay-archive-photos",
    file: "relay/provin-autodna/lib/archive-photos.mjs",
    input: "foto URL no arhīva",
  },
] as const;

const SSRF_SCAN_ROOTS = [
  path.join(ROOT, "lib"),
  path.join(ROOT, "app", "api"),
  path.join(ROOT, "app", "b"),
  path.join(ROOT, "relay"),
] as const;

const SSRF_SCAN_EXT = new Set([".ts", ".tsx", ".mjs"]);

function walkFiles(dir: string, out: string[]): void {
  if (!fs.existsSync(dir)) return;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name === "node_modules" || ent.name.startsWith(".")) continue;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) walkFiles(full, out);
    else if (SSRF_SCAN_EXT.has(path.extname(ent.name))) out.push(full);
  }
}

function rel(p: string): string {
  return path.relative(ROOT, p).replace(/\\/g, "/");
}

function fileUsesServerFetchOrGoto(src: string): boolean {
  return /\bfetch\s*\(/.test(src) || /\.goto\s*\(/.test(src);
}

/** Daži moduļi izsauc tīklu caur injicētu FetchLike (noklusējums `fetch`). */
function surfaceUsesNetwork(surfaceFile: string, src: string): boolean {
  if (surfaceFile.includes("report-pdf-server")) return true;
  if (surfaceFile === "lib/listing-history-relay.ts") {
    return /fetchImpl|FetchLike|fetchViaChromeRelay/.test(src);
  }
  return fileUsesServerFetchOrGoto(src);
}

function scanServerFetchFiles(): string[] {
  const files: string[] = [];
  for (const root of SSRF_SCAN_ROOTS) walkFiles(root, files);
  const hit = files.filter((f) => fileUsesServerFetchOrGoto(fs.readFileSync(f, "utf8")));
  return hit.map(rel).sort();
}

/** Fiksēts skaits no 2026-12-04 audita; jauns servera fetch fails liek atjaunināt sarakstu apzināti. */
const SSRF_FETCH_FILE_SNAPSHOT_COUNT = 95;

describe("SSRF audits - known debt reģistrs", () => {
  it("saraksta garums sakrīt ar SSRF_KNOWN_DEBT_COUNT", () => {
    expect(SSRF_KNOWN_DEBTS).toHaveLength(SSRF_KNOWN_DEBT_COUNT);
  });

  for (const debt of SSRF_KNOWN_DEBTS) {
    it.todo(`[${debt.priority}] ${debt.id}: ${debt.summary}`);
  }
});

describe("SSRF audits - statiskā inventarizācija", () => {
  it("atrod servera fetch un page.goto failus lib, app/api, app/b, relay", () => {
    const found = scanServerFetchFiles();
    expect(found.length).toBeGreaterThanOrEqual(40);
    expect(found.length).toBe(SSRF_FETCH_FILE_SNAPSHOT_COUNT);
  });

  it("lietotāja ievades virsmu avota faili joprojām satur fetch vai goto", () => {
    for (const surface of SSRF_USER_INPUT_SURFACES) {
      const abs = path.join(ROOT, surface.file);
      expect(fs.existsSync(abs), surface.file).toBe(true);
      const src = fs.readFileSync(abs, "utf8");
      if ("fn" in surface && surface.fn) {
        expect(src, surface.file).toContain(surface.fn);
      }
      expect(surfaceUsesNetwork(surface.file, src), surface.file).toBe(true);
    }
  });

  it("API entry faili no inventāra eksistē", () => {
    const apis = new Set(
      SSRF_USER_INPUT_SURFACES.flatMap((s) => ("api" in s && s.api ? s.api : [])),
    );
    for (const api of apis) {
      expect(fs.existsSync(path.join(ROOT, api)), api).toBe(true);
    }
  });
});

describe("SSRF audits - protokoli un deny-by-default matrica (tīra loģika)", () => {
  const blockedProtocols = [
    "file:///etc/passwd",
    "gopher://127.0.0.1:70/1",
    "ftp://example.com/a",
    "javascript:alert(1)",
  ] as const;

  it("isValidHttpUrl: tikai http un https", () => {
    expect(isValidHttpUrl("https://www.ss.com/a.html")).toBe(true);
    for (const raw of blockedProtocols) {
      expect(isValidHttpUrl(raw), raw).toBe(false);
    }
  });

  it("izsoļu foto, PDF renderis un TheCarApi: noraida metadata, localhost un file", () => {
    const deny = [
      "http://169.254.169.254/latest/meta-data/",
      "http://localhost:3000/admin",
      "https://127.0.0.1/a.jpg",
      "file:///etc/passwd",
      "gopher://internal/",
    ];
    for (const url of deny) {
      expect(isAllowedVinScanAuctionPhotoUrl(url), url).toBe(false);
      expect(isSafeThecarapiImageUrl(url), url).toBe(false);
      expect(isAllowedReportPdfRequestUrl(url), url).toBe(false);
    }
  });

  it("isFetchableIrissPdPhotoUrl: tikai https bez IP un lokāliem hostiem", () => {
    expect(isFetchableIrissPdPhotoUrl("https://img.openlane.eu/a.jpg")).toBe(true);
    expect(isFetchableIrissPdPhotoUrl("http://169.254.169.254/")).toBe(false);
    expect(isFetchableIrissPdPhotoUrl("https://127.0.0.1/x")).toBe(false);
    expect(isFetchableIrissPdPhotoUrl("file:///x")).toBe(false);
  });
});

describe("SSRF audits - uzvedība ar mock fetch (bez tīkla)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("fetchAuctionPhotoJpeg noraida tiešu metadata, localhost un file URL", async () => {
    for (const url of [
      "http://169.254.169.254/latest/meta-data/",
      "http://localhost/a.jpg",
      "file:///etc/passwd",
      "gopher://evil/",
    ]) {
      const out = await fetchAuctionPhotoJpeg(url, 320 * 1024);
      expect(out, url).toMatchObject({ ok: false, reason: "host_not_allowed" });
    }
    expect(vi.isMockFunction(globalThis.fetch)).toBe(false);
  });

  it("fetchPartnerListingHtml: neatļauts hosts netiek fetchots", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const partnerDomains = ["partner-demo.lv"];
    const bad = await fetchPartnerListingHtml("https://169.254.169.254/latest/", partnerDomains);
    expect(bad).toEqual({ ok: false, error: "host" });
    expect(fetchMock).not.toHaveBeenCalled();

    fetchMock.mockResolvedValueOnce(
      new Response("<html><body>ZZ999-9</body></html>", { status: 200, headers: { "Content-Type": "text/html" } }),
    );
    const ok = await fetchPartnerListingHtml("https://www.partner-demo.lv/auto/1", partnerDomains);
    expect(ok.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("fetchPartnerListingHtml: pāradresācija uz neatļautu hostu apstājas pirms otrā fetch", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.startsWith("https://www.partner-demo.lv/")) {
        return new Response(null, { status: 302, headers: { Location: "http://169.254.169.254/" } });
      }
      throw new Error(`unexpected fetch ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);
    const out = await fetchPartnerListingHtml("https://www.partner-demo.lv/a", ["partner-demo.lv"]);
    expect(out).toEqual({ ok: false, error: "host" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("listing-scrape: metadata URL iziet validāciju un izsauc servera fetch (zināmais P1 risks)", async () => {
    const metadata = "http://169.254.169.254/latest/meta-data/";
    expect(isPlausibleListingUrl(metadata)).toBe(true);
    expect(isAllowedListingScrapeHost(new URL(metadata).hostname)).toBe(true);

    const fetchMock = vi.fn(async () =>
      new Response("<html><head><title>meta</title></head><body>role-secret</body></html>", {
        status: 200,
        headers: { "Content-Type": "text/html" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const snapshot = await fetchListingAiSnapshot(metadata);
    expect(fetchMock).toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalled();
    const calledUrl = String((fetchMock.mock.calls as unknown[][])[0]![0]);
    expect(calledUrl).toContain("169.254.169.254");
    expect(snapshot.ok).toBe(true);
    expect(snapshot.description ?? snapshot.pageTitle ?? "").toMatch(/role-secret|meta/);
  });

  it("alternatīvie IP pieraksti iziet isPlausibleListingUrl (zināmais P1 risks)", () => {
    for (const url of ["http://2130706433/x", "http://0x7f000001/x", "http://0177.0.0.1/x"]) {
      expect(isPlausibleListingUrl(url), url).toBe(true);
      expect(isAllowedListingScrapeHost(new URL(url).hostname), url).toBe(true);
    }
    expect(isPlausibleListingUrl("http://[::1]/x")).toBe(false);
  });

  it("file un gopher netiek canonicalizēti par fetchāmu listing URL", () => {
    for (const url of ["file:///etc/passwd", "gopher://evil/"]) {
      expect(isValidHttpUrl(url)).toBe(false);
      expect(isPlausibleListingUrl(url)).toBe(false);
    }
    const canonical = canonicalizeListingUrl("https://www.ss.com/msg/lv/a/b.html");
    expect(canonical).toMatch(/^https:\/\//);
  });
});