import { sniffImageKind, type SniffedImageKind } from "@/lib/admin-photo-magic";

export const ADMIN_PHOTO_UPLOAD_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

const ALLOWED_MIMES = new Set<string>(ADMIN_PHOTO_UPLOAD_MIME_TYPES);
const ALLOWED_KINDS = new Set<SniffedImageKind>(["jpeg", "png", "webp"]);

export function adminPhotoUploadMimeAllowed(file: { type?: string; name?: string }): boolean {
  const mime = (file.type ?? "").trim().toLowerCase();
  if (mime) return ALLOWED_MIMES.has(mime);
  const name = (file.name ?? "").trim().toLowerCase();
  return /\.(jpe?g|png|webp)$/.test(name);
}

export function adminPhotoUploadBytesAllowed(bytes: Uint8Array): boolean {
  const kind = sniffImageKind(bytes);
  return kind !== null && ALLOWED_KINDS.has(kind);
}

/** true, ja augšupielādi nedrīkst pieņemt (MIME vai paraksts). */
export function rejectAdminPhotoUpload(file: { type?: string; name?: string }, bytes: Uint8Array): boolean {
  return !adminPhotoUploadMimeAllowed(file) || !adminPhotoUploadBytesAllowed(bytes);
}