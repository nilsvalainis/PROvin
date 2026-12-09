import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { IRISS_OFFER_PUBLIC_PHOTO_CACHE_CONTROL } from "@/lib/iriss-offer-public-photo";

const ROOT = path.resolve(__dirname, "..");

type ProxyRouteSpec = {
  file: string;
  auth: "admin_session" | "staff_iriss" | "token" | "token_rate_limit";
  upstream: "none" | "auction_cdn_allowlist" | "open_https" | "dropbox" | "blob_allowlist" | "local_store";
  serves: "image/jpeg" | "image_or_pdf" | "image";
  mustHaveCacheControl: boolean;
  mustHaveNoSniff?: boolean;
  mustHaveRateLimit?: boolean;
};

/** Pašu maršruti, kas servē attēlus/PDF un/vai iet caur ārēju fetch (audits 2026-12). */
export const IMAGE_FILE_PROXY_ROUTE_SPECS: readonly ProxyRouteSpec[] = [
  {
    file: "app/api/admin/iriss-offer-seed/photo/route.ts",
    auth: "staff_iriss",
    upstream: "dropbox",
    serves: "image/jpeg",
    mustHaveCacheControl: true,
    mustHaveNoSniff: true,
  },
  {
    file: "app/api/admin/iriss-piedavajumi/[id]/foto/[n]/route.ts",
    auth: "staff_iriss",
    upstream: "open_https",
    serves: "image",
    mustHaveCacheControl: true,
    mustHaveNoSniff: true,
  },
  {
    file: "app/api/admin/iriss-pasutijumi/[id]/offer/[offerId]/photo/[attId]/route.ts",
    auth: "staff_iriss",
    upstream: "local_store",
    serves: "image",
    mustHaveCacheControl: true,
    mustHaveNoSniff: true,
  },
  {
    file: "app/api/admin/iriss-autoparks-v2/pamatdati/[id]/foto/kandidati/[dropboxId]/route.ts",
    auth: "staff_iriss",
    upstream: "dropbox",
    serves: "image/jpeg",
    mustHaveCacheControl: true,
  },
  {
    file: "app/api/admin/sources/thecarapi/photo/route.ts",
    auth: "admin_session",
    upstream: "local_store",
    serves: "image/jpeg",
    mustHaveCacheControl: true,
  },
  {
    file: "app/api/admin/listing-peek-photo/route.ts",
    auth: "admin_session",
    upstream: "local_store",
    serves: "image/jpeg",
    mustHaveCacheControl: true,
  },
  {
    file: "app/p/[token]/photo/[attachmentId]/route.ts",
    auth: "token_rate_limit",
    upstream: "local_store",
    serves: "image",
    mustHaveCacheControl: true,
    mustHaveNoSniff: true,
    mustHaveRateLimit: true,
  },
  {
    file: "app/p/d/[token]/foto/[n]/route.ts",
    auth: "token_rate_limit",
    upstream: "open_https",
    serves: "image",
    mustHaveCacheControl: true,
    mustHaveNoSniff: true,
    mustHaveRateLimit: true,
  },
  {
    file: "app/api/izvele/[token]/foto/[n]/route.ts",
    auth: "token_rate_limit",
    upstream: "local_store",
    serves: "image/jpeg",
    mustHaveCacheControl: true,
    mustHaveRateLimit: true,
  },
  {
    file: "app/a/[token]/foto/route.ts",
    auth: "token",
    upstream: "local_store",
    serves: "image/jpeg",
    mustHaveCacheControl: true,
  },
  {
    file: "app/api/admin/copilot/vendor-pdf/route.ts",
    auth: "admin_session",
    upstream: "blob_allowlist",
    serves: "image_or_pdf",
    mustHaveCacheControl: false,
  },
];

const AUTH_RE: Record<ProxyRouteSpec["auth"], RegExp> = {
  admin_session: /getAdminSession\(/,
  staff_iriss: /requireIrissSectionApi\(|requireAutoparksV2Api\(/,
  token: /isSafeIriss|isSafe.*Token|readIriss.*ByToken|findAuctionArchiveOfferByToken/,
  token_rate_limit: /checkRateLimit\(/,
};

describe("attēlu un failu starpniekservera maršruti eksistē un ir aizsargāti", () => {
  it.each(IMAGE_FILE_PROXY_ROUTE_SPECS.map((s) => [s.file, s] as const))("%s", (rel, spec) => {
    const src = readFileSync(path.join(ROOT, rel), "utf8");
    expect(src).toMatch(AUTH_RE[spec.auth]);
    if (spec.auth === "token_rate_limit") {
      expect(src).toMatch(AUTH_RE.token);
    }
    if (spec.mustHaveCacheControl) expect(src).toMatch(/Cache-Control|AUCTION_ARCHIVE_HEADERS/);
    if (spec.mustHaveNoSniff) expect(src).toMatch(/nosniff/i);
    if (spec.mustHaveRateLimit) expect(src).toMatch(/checkRateLimit\(/);
    expect(src).not.toMatch(/x-vercel-id/i);
  });
});

describe("publiskā /p/ bilžu kešs", () => {
  it("maršruts lieto fiksēto Cache-Control un neizpauž iekšējos headerus", () => {
    const src = readFileSync(path.join(ROOT, "app/p/[token]/photo/[attachmentId]/route.ts"), "utf8");
    expect(src).toContain("IRISS_OFFER_PUBLIC_PHOTO_CACHE_CONTROL");
    expect(IRISS_OFFER_PUBLIC_PHOTO_CACHE_CONTROL).toContain("immutable");
    expect(src).not.toMatch(/Vercel-Cache/i);
  });
});