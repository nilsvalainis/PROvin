import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { listingImageHostnameAllowed } from "@/lib/iriss-listing-image";
import { mobileDeImageDisplayUrl } from "@/lib/marketplace/image-url";

/** Jāsaskan ar `### IMG-XXX` virsrakstiem `docs/audits/image-fallback.md`. */
export const IMAGE_FALLBACK_KNOWN_DEBT_COUNT = 26;

/** Atvērtie punkti pēc 2. solīša (turpina `it.todo`). */
export const IMAGE_FALLBACK_OPEN_TODO_COUNT = 8;

const OPEN_DEBT_IDS = [
  "IMG-001",
  "IMG-002",
  "IMG-003",
  "IMG-021",
  "IMG-022",
  "IMG-023",
  "IMG-024",
  "IMG-026",
] as const;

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
    expect(doc).toContain("## Statuss pēc 2. solīša");
    expect(OPEN_DEBT_IDS).toHaveLength(IMAGE_FALLBACK_OPEN_TODO_COUNT);
  });

  it.todo("IMG-001: IrissOfferPublicGallery hero full img onError + placeholder");
  it.todo("IMG-002: IrissOfferPublicGallery strip thumbs onError");
  it.todo("IMG-003: IrissOfferPublicGallery lightbox onError");

  it("IMG-004: IrissListDrawer hero uses onceImgOnError", () => {
    const src = readRepo("components/admin/IrissListDrawer.tsx");
    expect(src).toMatch(/function ListDrawerHeroImg/);
    expect(src).toMatch(/onError=\{onceImgOnError\(setFailed\)\}/);
  });

  it("IMG-005: IrissListDrawer strip thumb uses onceImgOnError", () => {
    const src = readRepo("components/admin/IrissListDrawer.tsx");
    expect(src).toMatch(/function ListDrawerStripThumb/);
    expect(src).toMatch(/onError=\{onceImgOnError\(setFailed\)\}/);
  });

  it("IMG-006: IrissBrandLogoSlot broken logo falls back to text", () => {
    const src = readRepo("components/admin/IrissBrandLogoSlot.tsx");
    expect(src).toMatch(/onError=\{onceImgOnError\(setBroken\)\}/);
    expect(src).toMatch(/!src \|\| broken/);
  });

  it("IMG-007: logistics IrissAuctionLogo matches admin onError", () => {
    const src = readRepo("components/admin/iriss-logistika/IrissAuctionLogo.tsx");
    expect(src).toMatch(/onError=\{onceImgOnError\(setBroken\)\}/);
  });

  it("IMG-008: AdminListingAnalysisPhotos grid and overlay use fallback handlers", () => {
    const src = readRepo("components/admin/AdminListingAnalysisPhotos.tsx");
    expect(src).toMatch(/onError=\{onceImgOnError\(setFailed\)\}/);
    expect(src).toMatch(/AdminFallbackImg/);
  });

  it("IMG-009: AdminListingCoverPhoto preview hides on error", () => {
    const src = readRepo("components/admin/AdminListingCoverPhoto.tsx");
    expect(src).toMatch(/previewFailed/);
    expect(src).toMatch(/onError=\{onceImgOnError\(setPreviewFailed\)\}/);
  });

  it("IMG-010: AdminListingPeekPhotos uses AdminFallbackImg", () => {
    expect(readRepo("components/admin/AdminListingPeekPhotos.tsx")).toMatch(/AdminFallbackImg/);
  });

  it("IMG-011: AdminDealerPhotos thumbs use AdminFallbackImg", () => {
    const src = readRepo("components/admin/AdminDealerPhotos.tsx");
    expect(src.match(/AdminFallbackImg/g)?.length).toBeGreaterThanOrEqual(2);
  });

  it("IMG-012: AdminPhotoLightbox marks broken main and strip images", () => {
    const src = readRepo("components/admin/AdminPhotoLightbox.tsx");
    expect(src).toMatch(/onError=\{onceImgOnError\(setImgFailed\)\}/);
    expect(src).toMatch(/Bilde nav ielādējusies/);
    expect(src).toMatch(/function LightboxStripThumb/);
  });

  it("IMG-013: AdminAuctionArchive thumbs use AdminFallbackImg", () => {
    expect(readRepo("components/admin/AdminAuctionArchive.tsx")).toMatch(/AdminFallbackImg/);
    expect(readRepo("components/admin/AdminAuctionArchiveView.tsx")).toMatch(/AdminAuctionArchivePhotoThumb/);
  });

  it("IMG-014: IrissOfferImageSorter uses AdminFallbackImg", () => {
    expect(readRepo("components/admin/IrissOfferImageSorter.tsx")).toMatch(/AdminFallbackImg/);
  });

  it("IMG-015: PiedavajumiList pd list thumb uses onceImgOnError", () => {
    const src = readRepo("components/admin/iriss-piedavajumi/PiedavajumiList.tsx");
    expect(src).toMatch(/function PdListThumb/);
    expect(src).toMatch(/onError=\{onceImgOnError\(setFailed\)\}/);
  });

  it("IMG-016: PdPhotoSorter wires onBroken for overlay and lightbox", () => {
    const src = readRepo("components/admin/iriss-piedavajumi/PdPhotoSorter.tsx");
    expect(src).toMatch(/onError=\{onBroken\}/);
    expect(src).toMatch(/pd-ps-broken/);
  });

  it("IMG-017: DocThumb image branch clears onerror before fail state", () => {
    const src = readRepo("components/admin/iriss-autoparks-v2/DocThumb.tsx");
    expect(src).toMatch(/e\.currentTarget\.onerror = null/);
    expect(src).toMatch(/setState\("fail"\)/);
  });

  it("IMG-018: Autoparks v2 phone/picker/title/CarImg fallback pattern", () => {
    expect(readRepo("components/admin/iriss-autoparks-v2/ServissPhone.tsx")).toMatch(/AdminFallbackImg/);
    expect(readRepo("components/admin/iriss-autoparks-v2/AutoparksV2PhotoPicker.tsx")).toMatch(/AdminFallbackImg/);
    expect(readRepo("components/admin/iriss-autoparks-v2/AutoparksV2TitlePhoto.tsx")).toMatch(/onceImgOnError/);
    expect(readRepo("components/admin/iriss-autoparks-v2/ui.tsx")).toMatch(/onceImgOnError/);
  });

  it("IMG-019: VIN SCAN external photoUrl onError", () => {
    expect(readRepo("components/admin/AdminVinScanResultCards.tsx")).toMatch(/onceImgOnError/);
    expect(readRepo("components/admin/IrissScanFinds.tsx")).toMatch(/onceImgOnError\(setImageFailed\)/);
    expect(readRepo("components/admin/vin-scan-v4/AdminVinScanV4.tsx")).toMatch(/AdminFallbackImg/);
  });

  it("IMG-020: BusinessPartnerLinkPage logo/car/background guard", () => {
    const src = readRepo("components/business-link/BusinessPartnerLinkPage.tsx");
    expect(src).toMatch(/onceImgOnError\(setLogoFailed\)/);
    expect(src).toMatch(/onceImgOnError\(setCarImageFailed\)/);
    expect(src).toMatch(/carDecorReady/);
    expect(src).toMatch(/alt=\{carAlt\}/);
  });

  it.todo("IMG-021: external partner logos vs next/image remotePatterns policy");
  it.todo("IMG-022: IrissCarSharePublicView /a foto onError + placeholder");
  it.todo("IMG-023: auction-archive email external img URLs policy");
  it.todo("IMG-024: offer photo immutable cache vs deleted Blob UI");

  it("IMG-025: IrissYoutubePreview thumb onError leaves play on zinc background", () => {
    const src = readRepo("components/IrissYoutubePreview.tsx");
    expect(src).toMatch(/thumbFailed/);
    expect(src).toMatch(/onError=\{onceImgOnError\(setThumbFailed\)\}/);
    expect(src).toMatch(/bg-zinc-800/);
  });

  it.todo("IMG-026: rich editor / scanner background-image failure UX");
});

describe("image fallback guards (existing correct behavior)", () => {
  it("Autoparks CarImg uses CarPlaceholder and onError", () => {
    const ui = readRepo("components/admin/iriss-autoparks-v2/ui.tsx");
    expect(ui).toMatch(/function CarPlaceholder/);
    expect(ui).toMatch(/onError=\{onceImgOnError\(setFailed\)\}/);
    expect(ui).toMatch(/<CarPlaceholder \/>/);
  });

  it("admin IrissAuctionLogo falls back on broken mark", () => {
    const src = readRepo("components/admin/IrissAuctionLogo.tsx");
    expect(src).toMatch(/onError=\{onceImgOnError\(setBroken\)\}/);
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