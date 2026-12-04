/**
 * Vercel Blob pathname: segmentu normalizācija (bez `..` izkļūšanas) pārbaudei pret prefiksu.
 */

/** Atgriež pathname segmentus vai null, ja ceļā ir `..` vai nederīgs URL kodējums. */
export function vercelBlobPathnameSegments(pathname: string): string[] | null {
  let raw = pathname.trim();
  try {
    raw = decodeURIComponent(raw);
  } catch {
    return null;
  }
  const segs: string[] = [];
  for (const part of raw.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") return null;
    segs.push(part);
  }
  return segs;
}

/** Vai normalizētais pathname sākas ar `prefixSegments` (kā ceļa sakne, ne apakšvirkne). */
export function vercelBlobPathHasPrefix(pathname: string, prefixSegments: readonly string[]): boolean {
  const segs = vercelBlobPathnameSegments(pathname);
  if (!segs || segs.length < prefixSegments.length) return false;
  for (let i = 0; i < prefixSegments.length; i++) {
    if (segs[i]!.toLowerCase() !== prefixSegments[i]!.toLowerCase()) return false;
  }
  return true;
}