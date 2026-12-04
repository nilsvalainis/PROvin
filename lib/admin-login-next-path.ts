/**
 * Pēc pieteikšanās novirzīšana no `/admin/login?next=...` un citi admin/staff login redirecti.
 * Viena sanitizācija OAuth, lapām, middleware un klienta formām.
 */

export type SanitizeLoginNextOptions = {
  /** Atļautais ceļa sakne, piem. `/admin` vai `/b2b-demo`. */
  allowedPrefix: string;
  /** Noklusējuma lapa, ja ceļš nav derīgs. */
  defaultPath: string;
  /** Ceļi vai prefiksi, kurus nekad neatļaut (piem. `/admin/login`). */
  blockedPrefixes?: readonly string[];
};

const ADMIN_LOGIN_BLOCKED = "/admin/login";

function hasControlChars(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

function looksLikeScheme(value: string): boolean {
  return /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(value);
}

function normalizeLoginNextRaw(raw: unknown): string {
  if (typeof raw !== "string") return "";
  if (hasControlChars(raw)) return "";
  let v = raw.trim();
  if (!v) return "";
  if (v.includes("%")) {
    try {
      const decoded = decodeURIComponent(v);
      if (decoded !== v) v = decoded.trim();
    } catch {
      return "";
    }
  }
  return v;
}

function allowedPrefixPattern(prefix: string): RegExp {
  if (prefix === "/admin") return /^\/admin(?:[/?#]|$)/;
  const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`^${escaped}(?:[/?#]|$)`);
}

function isBlockedPath(path: string, blockedPrefixes: readonly string[]): boolean {
  for (const blocked of blockedPrefixes) {
    if (path === blocked || path.startsWith(`${blocked}/`) || path.startsWith(`${blocked}?`) || path.startsWith(`${blocked}#`)) {
      return true;
    }
  }
  return false;
}

/** Relatīvs ceļs ar atļauto prefiksu; bez shēmām, `//`, `/\\`, kontroles simboliem. */
export function sanitizeLoginNextPath(raw: unknown, options: SanitizeLoginNextOptions): string {
  const { allowedPrefix, defaultPath, blockedPrefixes = [] } = options;
  const v = normalizeLoginNextRaw(raw);
  if (
    !v ||
    hasControlChars(v) ||
    looksLikeScheme(v) ||
    !v.startsWith("/") ||
    v.startsWith("//") ||
    v.startsWith("/\\") ||
    v.includes("\\")
  ) {
    return defaultPath;
  }
  if (!v.startsWith(allowedPrefix) || !allowedPrefixPattern(allowedPrefix).test(v)) {
    return defaultPath;
  }
  if (isBlockedPath(v, blockedPrefixes)) {
    return defaultPath;
  }
  return v.slice(0, 500);
}

const adminNextOptions: SanitizeLoginNextOptions = {
  allowedPrefix: "/admin",
  defaultPath: "/admin",
  blockedPrefixes: [ADMIN_LOGIN_BLOCKED],
};

/** Tikai relatīvs `/admin...` ceļš (ne `/admin/login`, ne `//`, ne shēmas). */
export function sanitizeAdminNextPath(raw: unknown): string {
  return sanitizeLoginNextPath(raw, adminNextOptions);
}

/** `?next=` admin login lapā un pēc OAuth. */
export function resolveAdminLoginNextPath(nextParam: string | undefined): string {
  return sanitizeAdminNextPath(nextParam);
}

/** Middleware/layout `x-admin-intended-path` pirms `?next=` ielikšanas login URL. */
export function sanitizeAdminIntendedPath(intended: string | undefined | null, defaultPath: string): string {
  return sanitizeLoginNextPath(intended, {
    ...adminNextOptions,
    defaultPath: sanitizeAdminNextPath(defaultPath),
  });
}

const b2bDemoNextOptions: SanitizeLoginNextOptions = {
  allowedPrefix: "/b2b-demo",
  defaultPath: "/b2b-demo/pasutijumi",
  blockedPrefixes: ["/b2b-demo/login"],
};

/** B2B demo login redirecti (`/b2b-demo/...`). */
export function sanitizeB2bDemoNextPath(raw: unknown): string {
  return sanitizeLoginNextPath(raw, b2bDemoNextOptions);
}