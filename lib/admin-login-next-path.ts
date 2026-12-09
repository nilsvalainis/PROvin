/**
 * Pēc pieteikšanās novirzīšana no `/admin/login?next=...` (kopīga ar lapu un testiem).
 */

export function resolveAdminLoginNextPath(nextParam: string | undefined): string {
  const raw = typeof nextParam === "string" ? nextParam.trim() : "";
  if (raw.startsWith("/admin") && !raw.startsWith("/admin/login")) return raw;
  return "/admin";
}