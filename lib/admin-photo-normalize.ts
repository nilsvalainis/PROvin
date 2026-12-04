import { isHeicMagicBytes, sniffImageKind } from "@/lib/admin-photo-magic";
import { jpegWithCheckcarWatermarkCovered } from "@/lib/checkcar-watermark-cover";
import {
  IMAGE_METADATA_STRIP_JPEG_QUALITY,
  isSharpPixelLimitError,
  mapImageMetadataStripError,
  stripImageMetadataToCleanJpeg,
} from "@/lib/image-meta-strip";

function isJpegMagicBuffer(buf: Buffer): boolean {
  return sniffImageKind(buf) === "jpeg";
}

/** iPhone HEIC pirms kompresijas; pēc konversijas tiek samazināts līdz store limitam. */
export const ADMIN_PHOTO_UPLOAD_MAX_SOURCE_BYTES = 12 * 1024 * 1024;

const MAX_EDGE = 1680;

export function isHeicMagicBuffer(buf: Buffer): boolean {
  return isHeicMagicBytes(buf);
}

export function isLikelyHeicImageFile(file: { type?: string; name?: string }): boolean {
  const type = (file.type ?? "").toLowerCase();
  if (type === "image/heic" || type === "image/heif") return true;
  return /\.hei[cf]$/i.test(file.name ?? "");
}

async function shrinkJpegToMax(jpeg: Buffer, maxBytes: number): Promise<Buffer> {
  if (jpeg.length <= maxBytes) return jpeg;
  let edge = MAX_EDGE;
  let quality = 80;
  let out = jpeg;
  for (let i = 0; i < 14; i++) {
    if (out.length <= maxBytes) return out;
    edge = Math.max(480, Math.round(edge * 0.86));
    quality = Math.max(34, quality - 6);
    const next = await stripImageMetadataToCleanJpeg(jpeg, { maxEdge: edge, quality });
    out = next ?? jpeg;
  }
  return out.length <= maxBytes ? out : jpeg;
}

async function toJpegBuffer(raw: Buffer): Promise<Buffer | null> {
  return stripImageMetadataToCleanJpeg(raw, { maxEdge: MAX_EDGE, quality: IMAGE_METADATA_STRIP_JPEG_QUALITY });
}

/**
 * Admin foto POST: visi raster formāti kļūst par metadatu-tīru JPEG (EXIF Orientation pielietots).
 * `coverCheckcarWatermark` - CheckCar.vin centra joslas slēpšana pirms saglabāšanas.
 */
export async function jpegFromAdminPhotoUpload(
  raw: Buffer,
  storedMaxBytes: number,
  options?: { coverCheckcarWatermark?: boolean },
): Promise<
  | { ok: true; jpeg: Buffer }
  | { ok: false; error: "file_too_large" | "invalid_jpeg" | "image_too_many_pixels" }
> {
  if (raw.length === 0) return { ok: false, error: "invalid_jpeg" };
  if (raw.length > ADMIN_PHOTO_UPLOAD_MAX_SOURCE_BYTES) return { ok: false, error: "file_too_large" };

  let jpeg: Buffer | null;
  try {
    jpeg = await toJpegBuffer(raw);
  } catch (e) {
    const mapped = mapImageMetadataStripError(e);
    if (mapped === "image_too_many_pixels") return { ok: false, error: "image_too_many_pixels" };
    return { ok: false, error: "invalid_jpeg" };
  }
  if (!jpeg || !isJpegMagicBuffer(jpeg)) return { ok: false, error: "invalid_jpeg" };

  try {
    const fitted = await shrinkJpegToMax(jpeg, storedMaxBytes);
    if (!isJpegMagicBuffer(fitted)) return { ok: false, error: "invalid_jpeg" };
    if (fitted.length > storedMaxBytes) return { ok: false, error: "file_too_large" };
    if (!options?.coverCheckcarWatermark) return { ok: true, jpeg: fitted };
    const covered = await jpegWithCheckcarWatermarkCovered(fitted);
    if (!isJpegMagicBuffer(covered)) return { ok: true, jpeg: fitted };
    if (covered.length > storedMaxBytes) return { ok: true, jpeg: fitted };
    return { ok: true, jpeg: covered };
  } catch (e) {
    if (isSharpPixelLimitError(e)) return { ok: false, error: "image_too_many_pixels" };
    return { ok: false, error: "invalid_jpeg" };
  }
}