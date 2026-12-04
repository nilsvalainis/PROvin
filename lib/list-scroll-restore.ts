import { ADMIN_MAIN_SCROLL_ID } from "@/lib/admin-mobile-shell";

export const LIST_SCROLL_STORAGE_VERSION = "v1";

export type ListScrollSnapshot = {
  scrollY: number;
  mainScrollTop: number;
  listLimit?: number;
};

function dataKey(routeKey: string): string {
  return `provin-list-scroll:${LIST_SCROLL_STORAGE_VERSION}:data:${routeKey}`;
}

function pendingKey(routeKey: string): string {
  return `provin-list-scroll:${LIST_SCROLL_STORAGE_VERSION}:pending:${routeKey}`;
}

/** Route atslēga (tikai maršruts; URL filtru vērtības paliek, bet to loģiku nemaina). */
export function buildListScrollRouteKey(pathname: string, search: string): string {
  const path = pathname.trim() || "/";
  const qs = search.trim().replace(/^\?/, "");
  return qs ? `${path}?${qs}` : path;
}

export function getNavigationEntryType(): PerformanceNavigationTiming["type"] | "navigate" {
  if (typeof performance === "undefined") return "navigate";
  const entry = performance.getEntriesByType("navigation")[0];
  if (entry && "type" in entry && typeof entry.type === "string") {
    return entry.type as PerformanceNavigationTiming["type"];
  }
  return "navigate";
}

export function writeListScrollSnapshot(routeKey: string, snapshot: ListScrollSnapshot): void {
  if (typeof sessionStorage === "undefined") return;
  sessionStorage.setItem(pendingKey(routeKey), "1");
  sessionStorage.setItem(dataKey(routeKey), JSON.stringify(snapshot));
}

export function readListScrollSnapshot(routeKey: string): ListScrollSnapshot | null {
  if (typeof sessionStorage === "undefined") return null;
  const raw = sessionStorage.getItem(dataKey(routeKey));
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as ListScrollSnapshot;
    if (typeof parsed.scrollY !== "number" || typeof parsed.mainScrollTop !== "number") return null;
    if (parsed.listLimit != null && typeof parsed.listLimit !== "number") return null;
    return parsed;
  } catch {
    return null;
  }
}

/** Atjauno tikai pēc Atpakaļ (back_forward) un ja pirms detaļas saglabāts pending. */
export function shouldRestoreListScroll(
  routeKey: string,
  navigationType: PerformanceNavigationTiming["type"] | "navigate" = getNavigationEntryType(),
): boolean {
  if (typeof sessionStorage === "undefined") return false;
  if (navigationType !== "back_forward") return false;
  return sessionStorage.getItem(pendingKey(routeKey)) === "1";
}

export function clearListScrollRestore(routeKey: string): void {
  if (typeof sessionStorage === "undefined") return;
  sessionStorage.removeItem(pendingKey(routeKey));
  sessionStorage.removeItem(dataKey(routeKey));
}

export function readAdminListScrollSnapshot(): ListScrollSnapshot {
  const main = typeof document !== "undefined" ? document.getElementById(ADMIN_MAIN_SCROLL_ID) : null;
  return {
    scrollY: typeof window !== "undefined" ? window.scrollY : 0,
    mainScrollTop: main?.scrollTop ?? 0,
  };
}

export function applyListScrollSnapshot(snapshot: ListScrollSnapshot): void {
  if (typeof window === "undefined") return;
  window.scrollTo(0, snapshot.scrollY);
  const main = document.getElementById(ADMIN_MAIN_SCROLL_ID);
  if (main) main.scrollTop = snapshot.mainScrollTop;
}

export function scrollAdminListToTop(): void {
  if (typeof window === "undefined") return;
  window.scrollTo(0, 0);
  const main = document.getElementById(ADMIN_MAIN_SCROLL_ID);
  if (main) main.scrollTop = 0;
}

/** Sākotnējais listLimit, ja atgriežamies ar back (citādi undefined). */
export function readInitialListLimitFromRestore(
  routeKey: string,
  defaultLimit: number,
  navigationType: PerformanceNavigationTiming["type"] | "navigate" = getNavigationEntryType(),
): number {
  if (!shouldRestoreListScroll(routeKey, navigationType)) return defaultLimit;
  const snap = readListScrollSnapshot(routeKey);
  if (snap?.listLimit != null && snap.listLimit >= defaultLimit) return snap.listLimit;
  return defaultLimit;
}