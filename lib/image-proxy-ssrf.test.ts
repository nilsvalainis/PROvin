import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ADMIN_PHOTO_UPLOAD_MAX_SOURCE_BYTES } from "@/lib/admin-photo-normalize";
import { fetchAuctionPhotoJpeg } from "@/lib/auction-photo-fetch";
import { IRISS_LISTING_IMAGE_HOST_SUFFIXES } from "@/lib/iriss-listing-image";
import { isAllowedImageProxyFetchUrl } from "@/lib/image-proxy-fetch-hosts";
import { fetchRemoteOfferImage } from "@/lib/image-proxy-remote-offer-image";
import { isFetchableIrissPdPhotoUrl, loadIrissPdPhoto } from "@/lib/iriss-piedavajumi-photo";
import type { IrissPiedavajums } from "@/lib/iriss-piedavajumi-types";
import { isAllowedVinScanAuctionPhotoUrl } from "@/lib/order-vin-scan-photos";
import { isSafeThecarapiImageUrl } from "@/lib/thecarapi-photo-wait";

const ROOT = path.resolve(__dirname, "..");
const NEXT_CONFIG = readFileSync(path.join(ROOT, "next.config.ts"), "utf8");

describe("next.config images (nav atvērts proxy uz jebkuru hostu)", () => {
  it("neieslēdz dangerouslyAllowSVG, unoptimized vai globālu hostname zvaigznīti", () => {
    expect(NEXT_CONFIG).not.toMatch(/dangerouslyAllowSVG\s*:\s*true/);
    expect(NEXT_CONFIG).not.toMatch(/unoptimized\s*:\s*true/);
    expect(NEXT_CONFIG).not.toMatch(/hostname\s*:\s*["'`]\*\*["'`]/);
    expect(NEXT_CONFIG).not.toMatch(/hostname\s*:\s*["'`]\*["'`]/);
    expect(NEXT_CONFIG).not.toMatch(/\bdomains\s*:/);
  });

  it("remotePatterns ir tikai zinātie izsoļu sufiksi (ar apakšdomēnu **.suffix)", () => {
    expect(NEXT_CONFIG).toContain("remotePatterns: IRISS_LISTING_IMAGE_HOST_SUFFIXES.flatMap");
    expect(NEXT_CONFIG).toContain("hostname: `**.${suffix}`");
    expect(NEXT_CONFIG).toMatch(/hostname:\s*suffix/);
    expect(IRISS_LISTING_IMAGE_HOST_SUFFIXES.length).toBeGreaterThan(3);
  });
});

describe("VIN SCAN izsoļu foto hostu allowlist", () => {
  it("ārējs hosts ārpus allowlist ir noraidīts", () => {
    expect(isAllowedVinScanAuctionPhotoUrl("https://evil-proxy-audit.example/ZZ999-9.jpg")).toBe(false);
    expect(isAllowedVinScanAuctionPhotoUrl("https://cs.copart.com/lot/ZZ999-9.jpg")).toBe(true);
  });
});

describe("izsoļu foto lejupielāde (mock fetch)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("50 MB atbilde tiek pārtraukta kā too_large", async () => {
    const big = Buffer.alloc(50 * 1024 * 1024, 1);
    expect(big.length).toBeGreaterThan(ADMIN_PHOTO_UPLOAD_MAX_SOURCE_BYTES);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(new Uint8Array(big), { status: 200, headers: { "Content-Type": "image/jpeg" } })),
    );
    const out = await fetchAuctionPhotoJpeg("https://cs.copart.com/lot/huge.jpg", 320 * 1024);
    expect(out).toMatchObject({ ok: false, reason: "too_large" });
  });

  it("TheCarApi uzticamā saite ar text/html Content-Type ir noraidīta", async () => {
    const trusted = "https://cdn.autobid.de/thecarapi/ZZ999/1.jpg";
    expect(isSafeThecarapiImageUrl(trusted)).toBe(true);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("<html>xss</html>", { status: 200, headers: { "Content-Type": "text/html" } })),
    );
    const out = await fetchAuctionPhotoJpeg(trusted, 320 * 1024, undefined, new Set([trusted]));
    expect(out).toMatchObject({ ok: false, reason: "not_image" });
  });

  it("allowlist host ar text/html maskētu kā JPEG failu neatbalsta (jpeg normalizācija)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("<html>not a jpeg</html>", { status: 200, headers: { "Content-Type": "text/html" } })),
    );
    const out = await fetchAuctionPhotoJpeg("https://cs.copart.com/lot/fake.jpg", 320 * 1024);
    expect(out.ok).toBe(false);
    if (!out.ok) expect(["not_image", "invalid_image", "invalid_jpeg", "decode_failed", "empty"]).toContain(out.reason);
  });
});

describe("IRISS piedāvājuma foto fetch (mock fetch)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const pdRec = (url: string): IrissPiedavajums =>
    ({
      id: "iriss_pd_audit_zz999",
      status: "draft",
      photos: [{ kind: "url", url }],
      linkToken: "",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    }) as IrissPiedavajums;

  it("iekšējie un IP hosti nav fetchable", () => {
    expect(isFetchableIrissPdPhotoUrl("https://127.0.0.1/a.jpg")).toBe(false);
    expect(isFetchableIrissPdPhotoUrl("https://169.254.169.254/latest")).toBe(false);
    expect(isFetchableIrissPdPhotoUrl("https://img-pa.auto1.com/ZZ999/1.jpg")).toBe(true);
  });

  it("hosts ārpus allowlist nav fetchable", () => {
    expect(isFetchableIrissPdPhotoUrl("https://evil-proxy-audit.example/ZZ999/1.jpg")).toBe(false);
    expect(isAllowedImageProxyFetchUrl("https://abc.public.blob.vercel-storage.com/x.jpg")).toBe(true);
    expect(isAllowedImageProxyFetchUrl("https://dl.dropboxusercontent.com/s/zz999/photo.jpg")).toBe(true);
  });

  it("text/html ar image/jpeg headere atbilde netiek pieņemta", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("<html>x</html>", { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } })),
    );
    const photo = await loadIrissPdPhoto(pdRec("https://img-pa.auto1.com/ZZ999/1.jpg"), 0, "thumb");
    expect(photo).toBeNull();
  });

  it("vairāk par 15 MB atbilde netiek pieņemta", async () => {
    const bytes = Buffer.alloc(16 * 1024 * 1024, 2);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(new Uint8Array(bytes), { status: 200, headers: { "Content-Type": "image/jpeg" } })),
    );
    const photo = await loadIrissPdPhoto(pdRec("https://img-pa.auto1.com/ZZ999/2.jpg"), 0, "thumb");
    expect(photo).toBeNull();
  });
});

describe("pasūtījuma piedāvājuma blobUrl fetch (mock fetch)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("ārējs hosts bez allowlist netiek lejupielādēts", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect(await fetchRemoteOfferImage("https://img.example/1.jpg")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("text/html atbilde netiek saglabāta kā attēls", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("<html>x</html>", { status: 200, headers: { "Content-Type": "text/html" } })),
    );
    expect(await fetchRemoteOfferImage("https://img-pa.auto1.com/ZZ999/1.jpg")).toBeNull();
  });

  it("allowlist host ar image/jpeg tiek pieņemts", async () => {
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(new Uint8Array(jpeg), { status: 200, headers: { "Content-Type": "image/jpeg" } })),
    );
    const out = await fetchRemoteOfferImage("https://img-pa.auto1.com/ZZ999/1.jpg");
    expect(out?.mimeType).toBe("image/jpeg");
    expect(out?.bytes.length).toBe(jpeg.length);
  });
});

describe("TheCarApi uzticamās saites un allowlist", () => {
  it("izsoles CDN un Vercel Blob ir atļauti; nezināms publisks hosts nē", () => {
    expect(isSafeThecarapiImageUrl("https://img-pa.auto1.com/ZZ999/1.jpg")).toBe(true);
    expect(isSafeThecarapiImageUrl("https://x.public.blob.vercel-storage.com/a.jpg")).toBe(true);
    expect(isSafeThecarapiImageUrl("https://storage.thecarapi-audit.example/ZZ999/1.jpg")).toBe(false);
    expect(isSafeThecarapiImageUrl("https://127.0.0.1/a.jpg")).toBe(false);
  });
});