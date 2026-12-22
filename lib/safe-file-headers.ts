import { contentDispositionHeader } from "@/lib/content-disposition";

/** Tipi, ko pārlūks drīkst atvērt mūsu domēnā. Pārējais ir lejupielāde. */
const INLINE_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
  "image/heic",
  "image/heif",
]);

/** Galvenes augšupielādēta faila atdošanai: neaktīvs saturs `inline`, viss cits `attachment` kā octet-stream. */
export function storedFileHeaders(args: {
  contentType: string | null | undefined;
  fileName: string;
  download?: boolean;
}): Record<"Content-Type" | "Content-Disposition" | "X-Content-Type-Options", string> {
  const base = (args.contentType ?? "").split(";")[0]!.trim().toLowerCase();
  const safe = INLINE_TYPES.has(base);
  return {
    "Content-Type": safe ? base : "application/octet-stream",
    "Content-Disposition": contentDispositionHeader(args.fileName, safe && !args.download ? "inline" : "attachment", "dokuments"),
    "X-Content-Type-Options": "nosniff",
  };
}
