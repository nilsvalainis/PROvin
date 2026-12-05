/**
 * PRO pasūtījumu saraksta URL parametri un atgriešanās saite pēc pasūtījuma skata.
 */
import type { AuditResultColor } from "@/lib/admin-audit-result-color";
import { AUDIT_RESULT_COLORS } from "@/lib/admin-audit-result-color";
import type { AdminIngestFilter } from "@/lib/admin-mobile-ingest";
import { ADMIN_ORDERS_INGEST_PARAM, parseAdminOrdersIngestParam } from "@/lib/admin-pro-today";
import { isAuctionArchiveStatus, type AuctionArchiveStatus } from "@/lib/auction-archive-offer";

export const ADMIN_ORDERS_RESULT_PARAM = "rez";

const RETURN_KEY = "provin-admin-orders-return-href";
const RETURN_MAX_AGE_MS = 60 * 60 * 1000;

export type AdminOrdersResultFilter = AuditResultColor | "all" | "none";

export function parseAdminOrdersResultFilter(raw: string | null | undefined): AdminOrdersResultFilter {
  const v = (raw ?? "").trim().toLowerCase();
  if (v === "none" || v === "bez") return "none";
  if ((AUDIT_RESULT_COLORS as readonly string[]).includes(v)) return v as AuditResultColor;
  return "all";
}

export function adminOrdersResultFilterParam(f: AdminOrdersResultFilter): string | null {
  if (f === "all") return null;
  return f;
}

export function adminOrdersIngestToParam(filter: AdminIngestFilter): string | null {
  if (filter === "not_sent") return "nav-nosutiti";
  if (filter === "errors") return "kludas";
  if (filter === "running") return "ielasa";
  return null;
}

export type AdminOrdersListUrlPatch = {
  rez?: AdminOrdersResultFilter;
  ingest?: AdminIngestFilter;
};

/** Atjaunina tikai saraksta filtru parametrus; pārējos (?q, sort, limit utt.) atstāj. */
export function applyAdminOrdersListUrlPatch(
  base: URLSearchParams | string,
  patch: AdminOrdersListUrlPatch,
): URLSearchParams {
  const p = new URLSearchParams(typeof base === "string" ? base : base.toString());
  if (patch.rez !== undefined) {
    const v = adminOrdersResultFilterParam(patch.rez);
    if (v) p.set(ADMIN_ORDERS_RESULT_PARAM, v);
    else p.delete(ADMIN_ORDERS_RESULT_PARAM);
  }
  if (patch.ingest !== undefined) {
    const v = adminOrdersIngestToParam(patch.ingest);
    if (v) p.set(ADMIN_ORDERS_INGEST_PARAM, v);
    else p.delete(ADMIN_ORDERS_INGEST_PARAM);
  }
  return p;
}

export function parseAuctionArchiveListFilter(raw: string | null | undefined): AuctionArchiveStatus | null {
  const v = (raw ?? "").trim();
  return isAuctionArchiveStatus(v) ? v : null;
}

/** Drošs iekšējais ceļš login `next` (tikai /admin, bez open redirect). */
export function sanitizeAdminIntendedPath(pathWithSearch: string, fallback = "/admin"): string {
  const raw = pathWithSearch.trim();
  if (!raw.startsWith("/admin") || raw.startsWith("/admin/login")) return fallback;
  if (raw.includes("\\") || raw.includes("\0") || raw.length > 2048) return fallback;
  try {
    const u = new URL(raw, "https://provin.internal");
    if (!u.pathname.startsWith("/admin") || u.pathname.startsWith("/admin/login")) return fallback;
    return `${u.pathname}${u.search}`;
  } catch {
    return fallback;
  }
}

type ReturnRecord = { href: string; at: number };

export function rememberAdminOrdersListReturnHref(
  href: string,
  storage: Pick<Storage, "setItem"> | null = safeSession(),
  now = Date.now(),
): void {
  if (!href.startsWith("/admin/dashboard")) return;
  try {
    storage?.setItem(RETURN_KEY, JSON.stringify({ href, at: now } satisfies ReturnRecord));
  } catch {
    /* ignore */
  }
}

export function resolveAdminOrdersListReturnHref(
  fallback = "/admin/dashboard",
  storage: Pick<Storage, "getItem" | "removeItem"> | null = safeSession(),
  now = Date.now(),
): string {
  try {
    const raw = storage?.getItem(RETURN_KEY);
    if (!raw) return fallback;
    const o = JSON.parse(raw) as ReturnRecord;
    if (typeof o.href !== "string" || typeof o.at !== "number") return fallback;
    if (now - o.at > RETURN_MAX_AGE_MS) {
      storage?.removeItem(RETURN_KEY);
      return fallback;
    }
    return sanitizeAdminIntendedPath(o.href, fallback);
  } catch {
    return fallback;
  }
}

export function captureAdminOrdersListReturnFromPathname(pathname: string, search: string): void {
  if (pathname !== "/admin/dashboard" && pathname !== "/admin/dashboard/") return;
  const qs = search.startsWith("?") ? search : search ? `?${search}` : "";
  rememberAdminOrdersListReturnHref(`${pathname.replace(/\/$/, "") || "/admin/dashboard"}${qs}`);
}

export { parseAdminOrdersIngestParam, ADMIN_ORDERS_INGEST_PARAM };

function safeSession(): Storage | null {
  try {
    return typeof window !== "undefined" ? window.sessionStorage : null;
  } catch {
    return null;
  }
}