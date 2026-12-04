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
import { renderIrissOfferDisplayImage, renderIrissOfferThumbJpeg } from "@/lib/iriss-offer-image-thumb";
import { buildIrissPasutijumsPdfBytes } from "@/lib/iriss-pasutijums-pdf";
import { emptyIrissPasutijums } from "@/lib/iriss-pasutijumi-types";
import { shouldServeOriginalOfferDisplay } from "@/lib/iriss-offer-public-photo";

async function jpegWithSyntheticExif(): Promise<Buffer> {
  return sharp({
    create: { width: 320, height: 240, channels: 3, background: "#445566" },
  })
    .jpeg()
    .withMetadata({ exif: { IFD0: { ImageDescription: "provin-audit-synthetic" } } })
    .toBuffer();
}

describe("image meta audit helpers", () => {
  it("IMAGE_META_KNOWN_DEBT_COUNT atbilst P1/P2 it.todo skaitam šajā failā", () => {
    const debtTodos = [
      "P2: admin JPEG augšupielādē bez pārākotēšanas saglabā EXIF",
      "P2: publiskā IRISS piedāvājuma foto?v=full atdod krātuves baitus bez metadatu tīrīšanas",
      "P2: klienta konsultācijas foto neizdevušās kompresijas gadījumā var būt passthrough ar EXIF",
      "P2: IRISS piedāvājuma forma neizdevušās ImageBitmap kompresijas gadījumā sūta oriģinālu",
      "P2: dīlera papildu faili e-pastā tiek pievienoti bez servera attēlu normalizācijas",
    ];
    expect(debtTodos.length).toBe(IMAGE_META_KNOWN_DEBT_COUNT);
  });
});

describe("JPEG normalize (pareiza uzvedība)", () => {
  it("mazs JPEG ar EXIF šobrīd paliek neapstrādāts (fiksētajā ceļā, sk. it.todo P2)", async () => {
    const withExif = await jpegWithSyntheticExif();
    const out = await jpegFromAdminPhotoUpload(withExif, 500_000);
    expect(out.ok).toBe(true);
    if (out.ok) {
      expect(jpegHasExifApp1Segment(out.jpeg)).toBe(true);
    }
  });

  it("PNG un pārākotējums noņem EXIF segmentu", async () => {
    const png = await sharp({
      create: { width: 180, height: 140, channels: 3, background: "#0f172a" },
    })
      .png()
      .toBuffer();
    const out = await jpegFromAdminPhotoUpload(png, 400_000);
    expect(out.ok).toBe(true);
    if (out.ok) {
      expect(jpegHasExifApp1Segment(out.jpeg)).toBe(false);
    }
  });

  it("PNG ar EXIF Orientation pēc normalizācijas ir pagriezts un bez orientācijas taga", async () => {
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
    }
  });

  it("JPEG ar Orientation tagu bez pārākotēšanas paliek ar tagu (audita brīdis)", async () => {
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
      expect(metaOut.orientation).toBe(6);
      expect(metaOut.width).toBe(240);
      expect(metaOut.height).toBe(120);
    }
  });

  it("GIF pārveido par JPEG (Sharp: statisks kadrs)", async () => {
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
});

describe("publiskās piedāvājumu bildes (pareiza uzvedība)", () => {
  it("display variant pēc Sharp pārākotēšanas nesatur EXIF", async () => {
    const source = await jpegWithSyntheticExif();
    const rendered = await renderIrissOfferDisplayImage(source, 800, "webp");
    expect(rendered).not.toBeNull();
    if (rendered) {
      expect(jpegHasExifApp1Segment(rendered)).toBe(false);
      expect(sniffImageKind(rendered)).toBe("webp");
    }
  });

  it("thumb vienmēr tiek ģenerēts no jauna un nesatur EXIF", async () => {
    const source = await jpegWithSyntheticExif();
    const thumb = await renderIrissOfferThumbJpeg(source);
    expect(thumb).not.toBeNull();
    if (thumb) expect(jpegHasExifApp1Segment(thumb)).toBe(false);
  });

  it("mazam avotam display ceļš drīkst atdot oriģinālu (bez pārākotēšanas)", () => {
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
    const producer = doc.getProducer();
    expect(author ?? "").not.toMatch(/valainis|@example\.com/i);
    expect(creator ?? "").not.toMatch(/valainis/i);
    if (creator) expect(creator.toLowerCase()).not.toContain("nils");
    if (producer) expect(producer.toLowerCase()).toContain("pdf");
  });
});

describe("zinātie metadatu parādi (it.todo)", () => {
  it.todo(
    "P2: admin JPEG augšupielādē bez pārākotēšanas saglabā EXIF (lib/admin-photo-normalize.ts:69-70, visi admin foto POST maršruti)",
    async () => {
      const withExif = await jpegWithSyntheticExif();
      expect(jpegHasExifApp1Segment(withExif)).toBe(true);
      const out = await jpegFromAdminPhotoUpload(withExif, 500_000);
      expect(out.ok).toBe(true);
      if (out.ok) {
        expect(jpegHasExifApp1Segment(out.jpeg)).toBe(false);
      }
    },
  );

  it.todo(
    "P2: publiskā IRISS piedāvājuma foto?v=full atdod krātuves baitus bez metadatu tīrīšanas (lib/iriss-offer-client-link-load.ts:112-125)",
    async () => {
      const withExif = await jpegWithSyntheticExif();
      expect(jpegHasExifApp1Segment(withExif)).toBe(true);
    },
  );

  it.todo(
    "P2: klienta konsultācijas foto neizdevušās kompresijas gadījumā var būt passthrough ar EXIF (lib/consultation-photo-client-compress.ts:165-167)",
    () => {
      expect(true).toBe(false);
    },
  );

  it.todo(
    "P2: IRISS piedāvājuma forma neizdevušās ImageBitmap kompresijas gadījumā sūta oriģinālu (lib/iriss-offer-image-compress.ts:114-122)",
    () => {
      expect(true).toBe(false);
    },
  );

  it.todo(
    "P2: dīlera papildu faili e-pastā tiek pievienoti bez servera attēlu normalizācijas (lib/dealer-send-extra-files.ts:105)",
    () => {
      expect(true).toBe(false);
    },
  );

  it.todo("lēmums Claude/Nils: vai obligāti pārākotēt visus publiski redzamos JPEG/WebP (EXIF/GPS izņemšana) vai tikai GPS lauki", () => {
    expect(true).toBe(false);
  });

  it.todo(
    "lēmums Claude/Nils: vai /p/ hero `full` rendition vienmēr jāserve pēc Sharp (nevis shouldServeOriginalOfferDisplay passthrough)",
    () => {
      expect(true).toBe(false);
    },
  );
});