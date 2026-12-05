import { compareIsoDateTimeWithId } from "@/lib/list-sort";
import type { IrissScanListOrder, IrissScanListRow } from "@/lib/iriss-scan-types";

export function compareIrissScanRowsByUpdatedDesc(a: IrissScanListRow, b: IrissScanListRow): number {
  return compareIsoDateTimeWithId(a.updatedAt, b.updatedAt, a.id, b.id, "desc");
}

export function orderIrissScanListRows(
  rows: readonly IrissScanListRow[],
  order: IrissScanListOrder | null,
): IrissScanListRow[] {
  const byUpdated = compareIrissScanRowsByUpdatedDesc;
  if (!order) return [...rows].sort(byUpdated);
  const map = new Map(rows.map((r) => [r.id, r]));
  const used = new Set<string>();
  const pinned: IrissScanListRow[] = [];
  const unpinned: IrissScanListRow[] = [];
  for (const id of order.pinnedOrder) {
    const row = map.get(id);
    if (!row) continue;
    pinned.push(row);
    used.add(id);
  }
  for (const id of order.unpinnedOrder) {
    const row = map.get(id);
    if (!row) continue;
    unpinned.push(row);
    used.add(id);
  }
  const rest = rows.filter((r) => !used.has(r.id)).sort(byUpdated);
  return [...pinned, ...unpinned, ...rest];
}
