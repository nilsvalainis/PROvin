/** Debounce intervāls PRO pasūtījumu `?q=` meklēšanai (nemainīt bez produkta lēmuma). */
export const ADMIN_DASHBOARD_QUERY_DEBOUNCE_MS = 300;

export type AdminDashboardOrderSort = "newest" | "oldest";

export function buildAdminDashboardOrderSearchHref(
  pathname: string,
  current: URLSearchParams,
  next: { q?: string; sort?: AdminDashboardOrderSort },
  state: { q: string; sort: AdminDashboardOrderSort },
): string {
  const p = new URLSearchParams(current.toString());
  const nq = next.q !== undefined ? next.q : state.q;
  if (nq.trim()) p.set("q", nq.trim());
  else p.delete("q");
  const ns = next.sort ?? state.sort;
  if (ns === "oldest") p.set("sort", "oldest");
  else p.delete("sort");
  p.delete("limit");
  const qs = p.toString();
  return qs ? `${pathname}?${qs}` : pathname;
}