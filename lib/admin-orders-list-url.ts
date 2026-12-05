/** Atjaunina PRO pasūtījumu saraksta `q` / `sort` URL, neskarot `limit`, `show_all`, `arh`, u.c. (PG-005). */

export type AdminOrdersListUrlSort = "newest" | "oldest";

export function patchAdminOrdersListSearchParams(
  current: URLSearchParams | string,
  patch: { q?: string; sort?: AdminOrdersListUrlSort },
): URLSearchParams {
  const p = new URLSearchParams(typeof current === "string" ? current : current.toString());
  const q = patch.q;
  if (q !== undefined) {
    const trimmed = q.trim();
    if (trimmed) p.set("q", trimmed);
    else p.delete("q");
  }
  const sort = patch.sort;
  if (sort !== undefined) {
    if (sort === "oldest") p.set("sort", "oldest");
    else p.delete("sort");
  }
  return p;
}