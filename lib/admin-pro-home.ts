import {
  AUDIT_PREPARATION_DEADLINE_MS,
  DEALER_PREPARATION_DEADLINE_MS,
  formatAuditDeadlineRemaining,
  isAdminOrderInactive,
  orderDeadlineAnchor,
} from "@/lib/admin-audit-deadline";
import { isDealerHighlightAdminOrder } from "@/lib/admin-customer-identity";

/** PRO sākuma flīze: aktīvo skaits, kavētie un tuvākā VĒL NEKAVĒTĀ termiņa sākuma laiks (unix s). */
export type ProHomeTile = {
  count: number;
  overdue: number;
  nextDeadlineFromUnix: number | null;
  /** Vecākā kavētā termiņa sākums (unix s) - telefona «Šodien»: «vecākais 24 d». Tikai, ja ir kavētie. */
  oldestOverdueFromUnix?: number;
  /** Termiņa garums (ms): pasūtījumi 48 h, dīleri 36 h (Nils 30.12). Nav = 48 h. */
  windowMs?: number;
};

export type ProHomeSummary = {
  /** MINI + auditi (bez dīleriem). */
  orders: ProHomeTile;
  /** Oficiālo dīleru (Dīlera dati) pasūtījumi. */
  dealers: ProHomeTile;
  /** Šodien (Rīgas laikā) ienākušie maksājumi: summa centos un skaits (arī B2B pakas). */
  today: { revenueCents: number; count: number };
};

const RIGA_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Riga", year: "numeric", month: "2-digit", day: "2-digit" });

export function rigaDayKey(ms: number): string {
  return RIGA_DAY.format(new Date(ms));
}

type Row = {
  created: number;
  deadlineFromUnix?: number | null;
  urgentDeadlineIso?: string | null;
  partnerId?: string | null;
  auditComplete?: boolean;
  isB2bPack?: boolean;
  fullyReversed?: boolean;
  reopened?: boolean;
  checkoutLine?: string | null;
  amountTotalCents?: number | null;
};

function emptyTile(windowMs: number): ProHomeTile {
  return { count: 0, overdue: 0, nextDeadlineFromUnix: null, windowMs };
}

/**
 * PRO sākuma izvēlnes paziņojumi telefonā. Tā pati aktīvā definīcija kā sānjoslas žetonam:
 * nav "Izpildīts" un nav B2B paka. Dīleri atsevišķi, pārējie (MINI + auditi) kopā.
 */
export function summarizeProHome(rows: readonly Row[], nowMs: number): ProHomeSummary {
  const out: ProHomeSummary = {
    orders: emptyTile(AUDIT_PREPARATION_DEADLINE_MS),
    dealers: emptyTile(DEALER_PREPARATION_DEADLINE_MS),
    today: { revenueCents: 0, count: 0 },
  };
  const todayKey = rigaDayKey(nowMs);
  for (const r of rows) {
    // Ieņēmumi neatkarīgi no tā, vai audits jau gatavs.
    if (r.amountTotalCents != null && r.amountTotalCents > 0 && rigaDayKey(r.created * 1000) === todayKey) {
      out.today.revenueCents += r.amountTotalCents;
      out.today.count += 1;
    }
    if (isAdminOrderInactive(r)) continue;
    const tile = isDealerHighlightAdminOrder({ checkoutLine: r.checkoutLine, amountTotalCents: r.amountTotalCents }) ? out.dealers : out.orders;
    // Flīzei viens termiņa garums; «Steidzami» un B2B sākumu pārbīda tā, lai beigas sakristu ar īsto termiņu.
    const anchor = orderDeadlineAnchor(r);
    const from = anchor.startUnix + Math.round((anchor.windowMs - (tile.windowMs ?? 0)) / 1000);
    tile.count += 1;
    if (formatAuditDeadlineRemaining(from, nowMs, tile.windowMs).status === "overdue") {
      tile.overdue += 1;
      if (tile.oldestOverdueFromUnix == null || from < tile.oldestOverdueFromUnix) tile.oldestOverdueFromUnix = from;
      continue;
    }
    if (tile.nextDeadlineFromUnix == null || from < tile.nextDeadlineFromUnix) tile.nextDeadlineFromUnix = from;
  }
  return out;
}
