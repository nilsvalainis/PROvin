/**
 * Admin Server Action palīgi: relatīvi /admin ceļi un login redirect (tīras funkcijas, testējamas).
 */

export const LISTING_PEEK_ADMIN_HOME = "/admin/atras-vertesanas";

/** Atļauts tikai relatīvs iekšējais /admin ceļš (bez shēmas, //, \\, ..). */
export function isSafeAdminRelativePath(path: string): boolean {
  const s = path.trim();
  if (!s.startsWith("/") || s.startsWith("//")) return false;
  if (s.includes("\\") || s.includes("\0")) return false;
  if (s.includes("..")) return false;
  if (!s.startsWith("/admin")) return false;
  if (/^[a-z][a-z0-9+.-]*:/i.test(s)) return false;
  return true;
}

export function safeAdminRelativeBack(raw: string | null | undefined, fallback: string): string {
  const s = typeof raw === "string" ? raw.trim() : "";
  return isSafeAdminRelativePath(s) ? s : fallback;
}

/** `redirect()` mērķis, ja nav admin sesijas (kā `requireAdminPage`). */
export function adminLoginRedirectTarget(
  intendedBack?: string | null,
  fallback: string = LISTING_PEEK_ADMIN_HOME,
): string {
  const next = safeAdminRelativeBack(intendedBack ?? null, fallback);
  return `/admin/login?next=${encodeURIComponent(next)}`;
}