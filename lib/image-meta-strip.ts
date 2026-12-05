import sharp from "sharp";

import { isHeicMagicBytes, sniffImageKind } from "@/lib/admin-photo-magic";
import { jpegHasExifApp1Segment } from "@/lib/image-meta-audit";

/** ~25 MP: aizsardzība pret decompression bomb pirms Sharp dekodēšanas. */
export const IMAGE_SHARP_MAX_INPUT_PIXELS = 25_000_000;

/** Admin un krātuves JPEG: augsta kvalitāte, vizuāli tuvu oriģinālam. */
export const IMAGE_METADATA_STRIP_JPEG_QUALITY = 92;

export type ImageMetadataStripError = "image_too_many_pixels" | "invalid_image";

export function isSharpPixelLimitError(e: unknown): boolean {
  return e instanceof Error && /(exceeds pixel limit|Input image exceeds)/i.test(e.message);
}

export function sharpImageInput(input: Buffer) {
  return sharp(input, {
    failOn: "none",
    limitInputPixels: IMAGE_SHARP_MAX_INPUT_PIXELS,
  });
}

async function heicBufferToJpeg(input: Buffer): Promise<Buffer | null> {
  try {
    const { default: convert } = await import("heic-convert");
    const out = await convert({ buffer: input, format: "JPEG", quality: 0.92 });
    const jpeg = Buffer.from(out);
    return sniffImageKind(jpeg) === "jpeg" ? jpeg : null;
  } catch {
    return null;
  }
}

async function rasterToCleanJpeg(
  input: Buffer,
  opts?: { maxEdge?: number; quality?: number },
): Promise<Buffer | null> {
  const quality = opts?.quality ?? IMAGE_METADATA_STRIP_JPEG_QUALITY;
  try {
    let pipeline = sharpImageInput(input).rotate();
    if (opts?.maxEdge && opts.maxEdge > 0) {
      pipeline = pipeline.resize(opts.maxEdge, opts.maxEdge, { fit: "inside", withoutEnlargement: true });
    }
    const out = await pipeline.keepIccProfile().jpeg({ quality, mozjpeg: true }).toBuffer();
    return out.length > 0 ? out : null;
  } catch (e) {
    if (isSharpPixelLimitError(e)) throw new Error("image_too_many_pixels");
    return null;
  }
}

/**
 * Noņem EXIF/GPS/XMP/IPTC, pagriež pēc Orientation, saglabā ICC profilu.
 * Pilna izšķirtspēja, ja nav maxEdge.
 */
export async function stripImageMetadataToCleanJpeg(
  input: Buffer,
  opts?: { maxEdge?: number; quality?: number },
): Promise<Buffer | null> {
  if (input.length === 0) return null;
  const kind = sniffImageKind(input);
  if (kind === "heic" || isHeicMagicBytes(input)) {
    const jpeg = await heicBufferToJpeg(input);
    if (!jpeg) return null;
    return rasterToCleanJpeg(jpeg, opts);
  }
  return rasterToCleanJpeg(input, opts);
}

/** Ja JPEG jau bez Exif APP1 un orientation 1, var atgriezt kā ir (mazāka slodze publiskajam ceļam). */
export async function ensureMetadataCleanJpegAtFullResolution(input: Buffer): Promise<Buffer | null> {
  if (input.length === 0) return null;
  if (sniffImageKind(input) === "jpeg" && jpegHasExifApp1Segment(input)) {
    return stripImageMetadataToCleanJpeg(input);
  }
  try {
    const meta = await sharpImageInput(input).metadata();
    if (sniffImageKind(input) === "jpeg" && (meta.orientation ?? 1) === 1 && !jpegHasExifApp1Segment(input)) {
      return input;
    }
  } catch (e) {
    if (isSharpPixelLimitError(e)) throw new Error("image_too_many_pixels");
    return null;
  }
  return stripImageMetadataToCleanJpeg(input);
}

export function mapImageMetadataStripError(e: unknown): ImageMetadataStripError | null {
  if (e instanceof Error && e.message === "image_too_many_pixels") return "image_too_many_pixels";
  return null;
}

/** Pielikumiem e-pastā un IRISS krātuvei: attēli kļūst par tīru JPEG. */
export async function normalizeEmailImageAttachment(
  buf: Buffer,
  contentType: string,
  filename: string,
): Promise<{ content: Buffer; contentType: string; filename: string } | null> {
  const mime = contentType.split(";")[0]?.trim().toLowerCase() ?? "";
  if (!mime.startsWith("image/")) return { content: buf, contentType, filename };
  try {
    const cleaned = await stripImageMetadataToCleanJpeg(buf);
    if (!cleaned) return null;
    const base = filename.replace(/\.[^.\\/]+$/i, "").trim() || "image";
    return { content: cleaned, contentType: "image/jpeg", filename: `${base}.jpg` };
  } catch (e) {
    const code = mapImageMetadataStripError(e);
    if (code) throw e;
    return null;
  }
}