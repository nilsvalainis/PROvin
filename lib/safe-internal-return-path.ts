/**
 * Droša iekšējā atgriešanās saite pēc login (?next=).
 * Atļauts tikai relatīvs ceļš no lapas saknes (nav protokola, nav //).
 */

export function isSafeInternalReturnPath(raw: string | null | undefined): raw is string {
  const path = typeof raw === "string" ? raw.trim() : "";
  if (!path.startsWith("/")) return false;
  if (path.startsWith("//")) return false;
  if (path.includes("://")) return false;
  if (/^\/[^/]*:/i.test(path)) return false;
  return true;
}

export function resolveSafeInternalReturnPath(raw: string | null | undefined, fallback: string): string {
  return isSafeInternalReturnPath(raw) ? raw : fallback;
}

/** `next` ar obligātu prefiksu (piem. `/admin`, `/partneriem`, `/b2b-demo`). */
export function resolveSafePrefixedReturnPath(
  raw: string | null | undefined,
  prefix: string,
  fallback: string,
): string {
  const fallbackSafe = isSafeInternalReturnPath(fallback) ? fallback : prefix;
  if (!isSafeInternalReturnPath(raw)) return fallbackSafe;
  const pathOnly = raw.split("?")[0] ?? raw;
  if (pathOnly === prefix || pathOnly.startsWith(`${prefix}/`)) return pathOnly;
  return fallbackSafe;
}

export function loginUrlWithNext(loginPath: string, returnPath: string | null | undefined): string {
  const safe = isSafeInternalReturnPath(returnPath) ? returnPath : null;
  if (!safe || safe === loginPath || safe.startsWith(`${loginPath}?`)) return loginPath;
  return `${loginPath}?next=${encodeURIComponent(safe)}`;
}