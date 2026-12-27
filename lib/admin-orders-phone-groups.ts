/**
 * Pasūtījumu saraksts telefonā: grupas pēc termiņa (Kavē / Šodien / Vēlāk), nevis pēc ienākšanas.
 * Paraugi ir atsevišķi un nevienā skaitītājā vai summā neietilpst (Nila lēmums 23.12.2026).
 */
import { auditDeadlineMs, isAdminOrderInactive } from "@/lib/admin-audit-deadline";

export type OrdersPhoneGroupId = "late" | "today" | "later";

export const ORDERS_PHONE_GROUP_LABEL: Record<OrdersPhoneGroupId, string> = {
  late: "Kavē",
  today: "Šodien",
  later: "Vēlāk",
};

type Base = {
  created: number;
  isDemo?: boolean;
  auditComplete?: boolean;
  isB2bPack?: boolean;
  fullyReversed?: boolean;
  reopened?: boolean;
  amountTotal?: number | null;
};

const RIGA_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Riga", year: "numeric", month: "2-digit", day: "2-digit" });

/** «Šodien» = termiņš beidzas šajā kalendāra dienā Rīgā. */
export function ordersPhoneGroupOf(deadlineMs: number, nowMs: number): OrdersPhoneGroupId {
  if (deadlineMs <= nowMs) return "late";
  return RIGA_DAY.format(new Date(deadlineMs)) === RIGA_DAY.format(new Date(nowMs)) ? "today" : "later";
}

export type OrdersPhoneGroups<T> = {
  groups: { id: OrdersPhoneGroupId; rows: T[] }[];
  done: T[];
  demo: T[];
  activeCount: number;
  activeSumCents: number;
};

/**
 * Skaits un summa - viens avots telefonam un datora tabulai. Paraugi neskaitās (Nila lēmums 23.12.2026).
 */
export function ordersCountAndSum(rows: readonly Pick<Base, "isDemo" | "amountTotal">[]): { count: number; sum: number } {
  const real = rows.filter((r) => !r.isDemo);
  return { count: real.length, sum: real.reduce((n, r) => n + (typeof r.amountTotal === "number" ? r.amountTotal : 0), 0) };
}

/** `deadlineOf` atgriež termiņa sākumu (unix s) un loga garumu (ms) - tie paši, ko lieto datora tabula. */
export function groupOrdersForPhone<T extends Base>(
  rows: readonly T[],
  nowMs: number,
  deadlineOf: (row: T) => { startUnix: number; windowMs: number },
): OrdersPhoneGroups<T> {
  const by: Record<OrdersPhoneGroupId, { row: T; at: number }[]> = { late: [], today: [], later: [] };
  const done: T[] = [];
  const demo: T[] = [];
  for (const row of rows) {
    if (row.isDemo) {
      demo.push(row);
      continue;
    }
    if (isAdminOrderInactive(row)) {
      done.push(row);
      continue;
    }
    const d = deadlineOf(row);
    const at = auditDeadlineMs(d.startUnix, d.windowMs);
    by[ordersPhoneGroupOf(at, nowMs)].push({ row, at });
  }
  const groups = (["late", "today", "later"] as const)
    .map((id) => ({ id, rows: by[id].sort((a, b) => a.at - b.at).map((x) => x.row) }))
    .filter((g) => g.rows.length > 0);
  const total = ordersCountAndSum(groups.flatMap((g) => g.rows));
  return { groups, done, demo, activeCount: total.count, activeSumCents: total.sum };
}
