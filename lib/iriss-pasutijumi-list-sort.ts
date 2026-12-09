import { parseIrissOrderBudget } from "@/lib/iriss-listings-orders";
import { compareFiniteNumber, compareIsoDateTimeWithId, compareLocaleLvWithId } from "@/lib/list-sort";
import type { IrissPasutijumiListOrder, IrissPasutijumsListRow } from "@/lib/iriss-pasutijumi-types";

export type IrissPasutijumiListSortMode =
  | "created_desc"
  | "created_asc"
  | "brand_asc"
  | "brand_desc"
  | "budget_asc"
  | "budget_desc";

function budgetToNumber(v: string): number {
  return parseIrissOrderBudget(v) ?? Number.NaN;
}

function compareBudget(
  a: IrissPasutijumsListRow,
  b: IrissPasutijumsListRow,
  direction: "asc" | "desc",
): number {
  const na = budgetToNumber(a.totalBudget);
  const nb = budgetToNumber(b.totalBudget);
  return (
    compareFiniteNumber(na, nb, direction, true) ||
    compareLocaleLvWithId(a.brandModel, b.brandModel, a.id, b.id) ||
    compareIsoDateTimeWithId(a.createdAt, b.createdAt, a.id, b.id, "desc")
  );
}

/** Kārtošana ne-piespraustajiem (PG-009, PG-010). */
export function sortIrissPasutijumiListRows(
  rows: readonly IrissPasutijumsListRow[],
  mode: IrissPasutijumiListSortMode,
): IrissPasutijumsListRow[] {
  const out = [...rows];
  if (mode === "created_desc") {
    return out.sort((a, b) => compareIsoDateTimeWithId(a.createdAt, b.createdAt, a.id, b.id, "desc"));
  }
  if (mode === "created_asc") {
    return out.sort((a, b) => compareIsoDateTimeWithId(a.createdAt, b.createdAt, a.id, b.id, "asc"));
  }
  if (mode === "brand_asc") {
    return out.sort((a, b) => compareLocaleLvWithId(a.brandModel, b.brandModel, a.id, b.id));
  }
  if (mode === "brand_desc") {
    return out.sort((a, b) => compareLocaleLvWithId(b.brandModel, a.brandModel, a.id, b.id));
  }
  if (mode === "budget_asc") {
    return out.sort((a, b) => compareBudget(a, b, "asc"));
  }
  return out.sort((a, b) => compareBudget(a, b, "desc"));
}

export function sortIrissPasutijumiPinnedRows(rows: readonly IrissPasutijumsListRow[]): IrissPasutijumsListRow[] {
  return [...rows].sort((a, b) =>
    compareIsoDateTimeWithId(a.pinnedAt ?? "", b.pinnedAt ?? "", a.id, b.id, "desc"),
  );
}

export function orderIrissPasutijumiPinnedByIds(
  pinned: IrissPasutijumsListRow[],
  orderIds: string[],
): IrissPasutijumsListRow[] {
  const map = new Map(pinned.map((r) => [r.id, r]));
  const ordered: IrissPasutijumsListRow[] = [];
  const seen = new Set<string>();
  for (const id of orderIds) {
    const it = map.get(id);
    if (it) {
      ordered.push(it);
      seen.add(id);
    }
  }
  const missing = pinned.filter((r) => !seen.has(r.id));
  ordered.push(...sortIrissPasutijumiPinnedRows(missing));
  return ordered;
}

export function orderIrissPasutijumiUnpinnedByIds(
  unpinned: IrissPasutijumsListRow[],
  orderIds: string[],
  mode: IrissPasutijumiListSortMode,
): IrissPasutijumsListRow[] {
  const map = new Map(unpinned.map((r) => [r.id, r]));
  const ordered: IrissPasutijumsListRow[] = [];
  const seen = new Set<string>();
  for (const id of orderIds) {
    const it = map.get(id);
    if (it) {
      ordered.push(it);
      seen.add(id);
    }
  }
  const missing = unpinned.filter((r) => !seen.has(r.id));
  ordered.push(...sortIrissPasutijumiListRows(missing, mode));
  return ordered;
}

export function buildDefaultIrissPasutijumiListOrder(
  rows: IrissPasutijumsListRow[],
  mode: IrissPasutijumiListSortMode,
): IrissPasutijumiListOrder {
  const pinned = sortIrissPasutijumiPinnedRows(rows.filter((r) => Boolean(r.pinnedAt)));
  const unpinned = sortIrissPasutijumiListRows(
    rows.filter((r) => !r.pinnedAt),
    mode,
  );
  return { pinnedOrder: pinned.map((r) => r.id), unpinnedOrder: unpinned.map((r) => r.id) };
}
