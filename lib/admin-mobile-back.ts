/**
 * Mobilais «Atpakaļ»: iekšējā admin navigācija (sessionStorage), ne document.referrer.
 * SPA un iOS PWA referrer ir tukšs vai paliek /admin/login. Login nekad nav atpakaļ mērķis.
 */

export const ADMIN_NAV_STACK_KEY = "provin-admin-nav-stack";
const MAX_ADMIN_NAV_STACK = 30;
const ADMIN_BACK_FALLBACK = "/admin/dashboard";

export type AdminNavStorage = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

export function normalizeAdminPath(pathname: string): string {
  const raw = pathname.split("#")[0]?.split("?")[0] ?? "";
  if (!raw.startsWith("/admin")) return "";
  return raw.replace(/\/+$/, "") || "/admin";
}

export function isAdminLoginPath(pathname: string): boolean {
  return normalizeAdminPath(pathname) === "/admin/login";
}

function safeFallback(href: string): string {
  return isAdminLoginPath(href) ? ADMIN_BACK_FALLBACK : href;
}

/** Iepriekšējās admin lapas, bez login un bez ārējām adresēm. */
export function rememberAdminPath(stack: readonly string[], pathname: string): string[] {
  const cleaned = stack.filter((p) => p.startsWith("/admin") && !isAdminLoginPath(p));
  const path = normalizeAdminPath(pathname);
  if (!path || isAdminLoginPath(path)) return cleaned.slice(-MAX_ADMIN_NAV_STACK);
  const at = cleaned.lastIndexOf(path);
  const next = at >= 0 ? cleaned.slice(0, at + 1) : [...cleaned, path];
  return next.slice(-MAX_ADMIN_NAV_STACK);
}

export function readAdminNavStack(storage: AdminNavStorage | null): string[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(ADMIN_NAV_STACK_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return rememberAdminPath(
      parsed.filter((p): p is string => typeof p === "string"),
      "",
    );
  } catch {
    return [];
  }
}

export function writeAdminNavStack(storage: AdminNavStorage | null, stack: readonly string[]): void {
  if (!storage) return;
  try {
    storage.setItem(ADMIN_NAV_STACK_KEY, JSON.stringify(rememberAdminPath(stack, "")));
  } catch {
    // Privātajā režīmā sessionStorage var atteikt. Atpakaļ tad iet uz fiksēto sarakstu.
  }
}

export function syncAdminNavStack(storage: AdminNavStorage | null, pathname: string): string[] {
  const next = rememberAdminPath(readAdminNavStack(storage), pathname);
  writeAdminNavStack(storage, next);
  return next;
}

export function adminMobileBackDecision(
  stack: readonly string[],
  pathname: string,
  fallbackHref: string,
): { kind: "push"; href: string } | { kind: "fallback"; href: string } {
  const current = normalizeAdminPath(pathname);
  const cleaned = rememberAdminPath(stack, pathname);
  const previous =
    cleaned.length >= 2 && cleaned[cleaned.length - 1] === current ? cleaned[cleaned.length - 2] : undefined;
  if (previous && !isAdminLoginPath(previous)) return { kind: "push", href: previous };
  return { kind: "fallback", href: safeFallback(fallbackHref) };
}

/** Vai iekšējā vēsture dod admin lapu, kas nav login. Referrer šeit nav. */
export function adminMobileCanUseHistoryBack(input: { stack: readonly string[]; pathname: string }): boolean {
  return adminMobileBackDecision(input.stack, input.pathname, ADMIN_BACK_FALLBACK).kind === "push";
}

/** Atpakaļ mērķis un saīsināta vēsture (pašreizējo lapu noņem, lai nākamā nepieskaita to vēlreiz). */
export function consumeAdminBack(storage: AdminNavStorage | null, pathname: string, fallbackHref: string): string {
  const stack = readAdminNavStack(storage);
  const decision = adminMobileBackDecision(stack, pathname, fallbackHref);
  const current = normalizeAdminPath(pathname);
  const withCurrent = rememberAdminPath(stack, pathname);
  const trimmed =
    decision.kind === "push" && withCurrent[withCurrent.length - 1] === current
      ? withCurrent.slice(0, -1)
      : withCurrent;
  writeAdminNavStack(storage, trimmed);
  return decision.href;
}
