import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { listingImageHostnameAllowed } from "@/lib/iriss-listing-image";
import { mobileDeImageDisplayUrl } from "@/lib/marketplace/image-url";

/** Jāsaskan ar `### IMG-XXX` virsrakstiem `docs/audits/image-fallback.md`. */
export const IMAGE_FALLBACK_KNOWN_DEBT_COUNT = 26;

const DEBT_IDS = [
  "IMG-001",
  "IMG-002",
  "IMG-003",
  "IMG-004",
  "IMG-005",
  "IMG-006",
  "IMG-007",
  "IMG-008",
  "IMG-009",
  "IMG-010",
  "IMG-011",
  "IMG-012",
  "IMG-013",
  "IMG-014",
  "IMG-015",
  "IMG-016",
  "IMG-017",
  "IMG-018",
  "IMG-019",
  "IMG-020",
  "IMG-021",
  "IMG-022",
  "IMG-023",
  "IMG-024",
  "IMG-025",
  "IMG-026",
] as const;

function readRepo(rel: string): string {
  return readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");
}

describe("image fallback audit debt registry", () => {
  it("keeps debt todo count in sync with docs/audits/image-fallback.md", () => {
    const doc = readRepo("docs/audits/image-fallback.md");
    const ids = [...doc.matchAll(/^### (IMG-\d{3})\b/gm)].map((m) => m[1]);
    expect(ids).toHaveLength(IMAGE_FALLBACK_KNOWN_DEBT_COUNT);
    expect(ids).toEqual([...DEBT_IDS]);
    expect(doc).toContain("## IMG-OK");
  });

  it.todo("IMG-001: IrissOfferPublicGallery hero full img onError + placeholder");
  it.todo("IMG-002: IrissOfferPublicGallery strip thumbs onError");
  it.todo("IMG-003: IrissOfferPublicGallery lightbox onError");
  it.todo("IMG-004: IrissListDrawer hero auction CDN onError");
  it.todo("IMG-005: IrissListDrawer thumb strip onError");
  it.todo("IMG-006: IrissBrandLogoSlot OEM logo onError to text fallback");
  it.todo("IMG-007: iriss-logistika IrissAuctionLogo align with admin onError");
  it.todo("IMG-008: AdminListingAnalysisPhotos grid/lightbox onError");
  it.todo("IMG-009: AdminListingCoverPhoto preview onError");
  it.todo("IMG-010: AdminListingPeekPhotos thumbs onError");
  it.todo("IMG-011: AdminDealerPhotos thumbs onError");
  it.todo("IMG-012: AdminPhotoLightbox onError");
  it.todo("IMG-013: AdminAuctionArchive + ArchiveView photos onError");
  it.todo("IMG-014: IrissOfferImageSorter onError");
  it.todo("IMG-015: PiedavajumiList pd-thumb onError");
  it.todo("IMG-016: PdPhotoSorter overlay/lightbox onBroken wiring");
  it.todo("IMG-017: DocThumb image branch onError like PDF fail path");
  it.todo("IMG-018: Autoparks v2 ServissPhone/PhotoPicker/TitlePhoto CarImg pattern");
  it.todo("IMG-019: VIN SCAN cards external photoUrl onError");
  it.todo("IMG-020: BusinessPartnerLinkPage logo/car/background onError");
  it.todo("IMG-021: external partner logos vs next/image remotePatterns policy");
  it.todo("IMG-022: IrissCarSharePublicView /a foto onError + placeholder");
  it.todo("IMG-023: auction-archive email external img URLs policy");
  it.todo("IMG-024: offer photo immutable cache vs deleted Blob UI");
  it.todo("IMG-025: IrissYoutubePreview thumb onError");
  it.todo("IMG-026: rich editor / scanner background-image failure UX");
});

describe("image fallback guards (existing correct behavior)", () => {
  it("Autoparks CarImg uses CarPlaceholder and onError", () => {
    const ui = readRepo("components/admin/iriss-autoparks-v2/ui.tsx");
    expect(ui).toMatch(/function CarPlaceholder/);
    expect(ui).toMatch(/onError=\{\(\) => setFailed\(true\)\}/);
    expect(ui).toMatch(/<CarPlaceholder \/>/);
  });

  it("admin IrissAuctionLogo falls back on broken mark", () => {
    const src = readRepo("components/admin/IrissAuctionLogo.tsx");
    expect(src).toMatch(/onError=\{\(\) => setBroken\(true\)\}/);
    expect(src).toMatch(/broken\)/);
  });

  it("PdPhotoSorter grid marks broken photos in UI", () => {
    const src = readRepo("components/admin/iriss-piedavajumi/PdPhotoSorter.tsx");
    expect(src).toMatch(/onError=\{onBroken\}/);
    expect(src).toMatch(/pd-ps-broken/);
  });

  it("IrissListingCardPhotoGallery shows neutral block when hero URL missing", () => {
    const src = readRepo("components/admin/IrissListingCardPhotoGallery.tsx");
    expect(src).toMatch(/bg-slate-50/);
    expect(src).toMatch(/onError=\{\(\) => onImageError/);
  });

  it("IrissLazyImage forwards onError to img and next/image branches", () => {
    const src = readRepo("components/admin/IrissLazyImage.tsx");
    expect(src).toMatch(/onError=\{onError\}/);
    expect(src).toMatch(/listingImageHostnameAllowed/);
  });

  it("DocThumb PDF path shows PdfIcon placeholder on render failure", () => {
    const src = readRepo("components/admin/iriss-autoparks-v2/DocThumb.tsx");
    expect(src).toMatch(/setState\("fail"\)/);
    expect(src).toMatch(/<PdfIcon \/>/);
  });

  it("FileModal image preview uses onError before download fallback", () => {
    const src = readRepo("components/admin/iriss-autoparks-v2/FileModal.tsx");
    expect(src).toMatch(/onError=\{\(\) => setImgFailed\(true\)\}/);
    expect(src).toMatch(/imgFailed/);
  });

  it("known auction hosts match next/image remotePatterns policy", () => {
    const cfg = readRepo("next.config.ts");
    expect(cfg).toMatch(/remotePatterns: IRISS_LISTING_IMAGE_HOST_SUFFIXES/);
    expect(listingImageHostnameAllowed("https://img-pa.auto1.com/example.jpg")).toBe(true);
    expect(listingImageHostnameAllowed("https://cdn.example.invalid/x.jpg")).toBe(false);
  });

  it("mobile.de listing images are rewritten off yams-proxy (Akamai)", () => {
    const id = "ba/ba5900000000000000000000000000";
    const out = mobileDeImageDisplayUrl(`https://m.mobile.de/yams-proxy/img.classistatic.de/api/v1/mo-prod/images/${id}`);
    expect(out).toContain("img.classistatic.de");
    expect(out).not.toContain("m.mobile.de");
  });

  it("public offer view gates gallery on photos.length (no mount when empty)", () => {
    const src = readRepo("components/iriss-offer-public/IrissOfferPublicView.tsx");
    expect(src).toMatch(/const hasPhotos = view\.photos\.length > 0/);
    expect(src).toMatch(/\{hasPhotos \? <IrissOfferPublicGallery/);
  });
});