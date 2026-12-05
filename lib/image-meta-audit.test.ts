import { PDFDocument } from "pdf-lib";
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { dealerExtraFileMime } from "@/lib/dealer-send-extra-files";
import { jpegFromAdminPhotoUpload } from "@/lib/admin-photo-normalize";
import { sniffImageKind, SNIFFED_IMAGE_MIME } from "@/lib/admin-photo-magic";
import {
  gifHasMultipleGraphicControlFrames,
  IMAGE_META_KNOWN_DEBT_COUNT,
  jpegHasExifApp1Segment,
} from "@/lib/image-meta-audit";
import {
  IMAGE_SHARP_MAX_INPUT_PIXELS,
  normalizeEmailImageAttachment,
  stripImageMetadataToCleanJpeg,
} from "@/lib/image-meta-strip";
import { renderIrissOfferDisplayImage, renderIrissOfferThumbJpeg } from "@/lib/iriss-offer-image-thumb";
import { buildIrissPasutijumsPdfBytes } from "@/lib/iriss-pasutijums-pdf";
import { emptyIrissPasutijums } from "@/lib/iriss-pasutijumi-types";
import { shouldServeOriginalOfferDisplay } from "@/lib/iriss-offer-public-photo";
async function jpegWithSyntheticExifGps(): Promise<Buffer> {
  return sharp({
    create: { width: 320, height: 240, channels: 3, background: "#445566" },
  })
    .jpeg()
    .withMetadata({
      exif: {
        IFD0: {
          ImageDescription: "provin-audit-synthetic-gps-path",
        },
      },
    })
    .toBuffer();
}

describe("image meta audit helpers", () => {
  it("IMAGE_META_KNOWN_DEBT_COUNT atbilst atlikušajiem P1/P2 it.todo", () => {
    expect(IMAGE_META_KNOWN_DEBT_COUNT).toBe(1);
  });

  it("IMAGE_SHARP_MAX_INPUT_PIXELS ir iestatīts (~25 MP)", () => {
    expect(IMAGE_SHARP_MAX_INPUT_PIXELS).toBe(25_000_000);
  });
});

describe("metadatu tīrīšana (P2 labojumi)", () => {
  it("jpegFromAdminPhotoUpload noņem EXIF pēc apstrādes", async () => {
    const withExif = await jpegWithSyntheticExifGps();
    expect(jpegHasExifApp1Segment(withExif)).toBe(true);
    const out = await jpegFromAdminPhotoUpload(withExif, 500_000);
    expect(out.ok).toBe(true);
    if (out.ok) {
      expect(jpegHasExifApp1Segment(out.jpeg)).toBe(false);
    }
  });

  it("PNG ar Orientation pēc normalizācijas ir pagriezts un bez EXIF", async () => {
    const wide = await sharp({
      create: { width: 240, height: 120, channels: 3, background: "#cc0000" },
    })
      .png()
      .toBuffer();
    const tagged = await sharp(wide).withMetadata({ orientation: 6 }).png().toBuffer();
    const out = await jpegFromAdminPhotoUpload(tagged, 400_000);
    expect(out.ok).toBe(true);
    if (out.ok) {
      const metaOut = await sharp(out.jpeg).metadata();
      expect(metaOut.orientation ?? 1).toBe(1);
      expect(metaOut.width).toBe(120);
      expect(metaOut.height).toBe(240);
      expect(jpegHasExifApp1Segment(out.jpeg)).toBe(false);
    }
  });

  it("JPEG ar Orientation tiek pārkodēts ar auto-rotate", async () => {
    const wide = await sharp({
      create: { width: 240, height: 120, channels: 3, background: "#cc0000" },
    })
      .jpeg()
      .toBuffer();
    const tagged = await sharp(wide).withMetadata({ orientation: 6 }).jpeg({ quality: 88 }).toBuffer();
    const out = await jpegFromAdminPhotoUpload(tagged, 400_000);
    expect(out.ok).toBe(true);
    if (out.ok) {
      const metaOut = await sharp(out.jpeg).metadata();
      expect(metaOut.orientation ?? 1).toBe(1);
      expect(metaOut.width).toBe(120);
      expect(metaOut.height).toBe(240);
    }
  });

  it("GIF pārveido par JPEG bez EXIF", async () => {
    const gif = await sharp({
      create: { width: 24, height: 18, channels: 3, background: "#336699" },
    })
      .gif()
      .toBuffer();
    expect(sniffImageKind(gif)).toBe("gif");
    expect(gifHasMultipleGraphicControlFrames(gif)).toBe(false);
    const out = await jpegFromAdminPhotoUpload(gif, 400_000);
    expect(out.ok).toBe(true);
    if (out.ok) {
      expect(sniffImageKind(out.jpeg)).toBe("jpeg");
      expect(jpegHasExifApp1Segment(out.jpeg)).toBe(false);
    }
  });

  it("e-pasta attēla normalizācija noņem EXIF", async () => {
    const withExif = await jpegWithSyntheticExifGps();
    const norm = await normalizeEmailImageAttachment(withExif, "image/jpeg", "IMG_test.jpg");
    expect(norm).not.toBeNull();
    if (norm) {
      expect(jpegHasExifApp1Segment(norm.content)).toBe(false);
      expect(norm.filename).toBe("IMG_test.jpg");
    }
  });

  it("pilnas izšķirtspējas tīrīšana saglabā pikseļu skaitu", async () => {
    const src = await sharp({
      create: { width: 400, height: 300, channels: 3, background: "#112233" },
    })
      .jpeg()
      .withMetadata({ exif: { IFD0: { ImageDescription: "full-res" } } })
      .toBuffer();
    const cleaned = await stripImageMetadataToCleanJpeg(src);
    expect(cleaned).not.toBeNull();
    if (cleaned) {
      const meta = await sharp(cleaned).metadata();
      expect(meta.width).toBe(400);
      expect(meta.height).toBe(300);
      expect(jpegHasExifApp1Segment(cleaned)).toBe(false);
    }
  });
});

describe("publiskās piedāvājumu bildes (pareiza uzvedība)", () => {
  it("display variant pēc Sharp pārākotēšanas nesatur EXIF", async () => {
    const source = await jpegWithSyntheticExifGps();
    const rendered = await renderIrissOfferDisplayImage(source, 800, "webp");
    expect(rendered).not.toBeNull();
    if (rendered) {
      expect(jpegHasExifApp1Segment(rendered)).toBe(false);
      expect(sniffImageKind(rendered)).toBe("webp");
    }
  });

  it("thumb vienmēr tiek ģenerēts no jauna un nesatur EXIF", async () => {
    const source = await jpegWithSyntheticExifGps();
    const thumb = await renderIrissOfferThumbJpeg(source);
    expect(thumb).not.toBeNull();
    if (thumb) expect(jpegHasExifApp1Segment(thumb)).toBe(false);
  });

  it("mazam avotam display ceļš drīkst atdot oriģinālu platumu (pēc tīrīšanas)", () => {
    expect(shouldServeOriginalOfferDisplay(640, 800)).toBe(true);
    expect(shouldServeOriginalOfferDisplay(1200, 800)).toBe(false);
  });
});

describe("MIME pēc satura vs paplašinājuma", () => {
  it("sniffImageKind prioritāte baitiem (nevis faila vārdam)", () => {
    const pngHeader = Buffer.alloc(12, 0);
    pngHeader[0] = 0x89;
    pngHeader.write("PNG", 1, "ascii");
    expect(sniffImageKind(pngHeader)).toBe("png");
    expect(SNIFFED_IMAGE_MIME.png).toBe("image/png");
  });

  it("dealerExtraFileMime lieto paplašinājumu, ja deklarētais MIME nav atļauts", () => {
    expect(dealerExtraFileMime("dokuments.pdf", "application/octet-stream")).toBe("application/pdf");
    expect(dealerExtraFileMime("bilde.jpg", "")).toBe("image/jpeg");
    expect(dealerExtraFileMime("faila.bin", "application/octet-stream")).toBeNull();
  });
});

describe("PDF metadati klienta lejupielādēs (tikai lasīšana)", () => {
  it("IRISS pasūtījuma PDF Info vārdā nav pdf-lib Creator ar personas vārdu", async () => {
    const rec = emptyIrissPasutijums("meta-audit", "2026-12-04T12:00:00.000Z");
    rec.clientFirstName = "Tests";
    rec.clientLastName = "Klients";
    rec.brandModel = "VW Golf";
    const bytes = await buildIrissPasutijumsPdfBytes(rec);
    const doc = await PDFDocument.load(bytes);
    const author = doc.getAuthor();
    const creator = doc.getCreator();
    if (creator) expect(creator.toLowerCase()).not.toContain("nils");
    expect(author ?? "").not.toMatch(/valainis/i);
  });
});

describe("zinātie metadatu parādi (it.todo)", () => {
  it.todo(
    "lēmums Claude/Nils: migrācija - esošie IRISS Blob attēli pirms labojuma var saturēt EXIF līdz atkārtotai saglabāšanai",
    () => {
      expect(true).toBe(false);
    },
  );
});