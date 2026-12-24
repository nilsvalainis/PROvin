/**
 * Pirmdienas skaitļi rīta e-pastā: 6 īsas rindas par pagājušo nedēļu pret iepriekšējo.
 * Tīrs modulis; I/O - lib/weekly-numbers-load.ts.
 */
import { isDealerHighlightAdminOrder } from "@/lib/admin-customer-identity";
import { rigaCalendarDayKey } from "@/lib/admin-riga-calendar";
import { dealerDataGroupLabel, topNoDataGroups, type DealerDataGroup } from "@/lib/dealer-data-groups";
import { irissOrderAdvanceReceived } from "@/lib/iriss-order-stage";
import { timelineFromPasutijums } from "@/lib/iriss-communication-timeline";
import type { IrissPasutijumsRecord } from "@/lib/iriss-pasutijumi-types";
import type { MorningCheckLine, MorningCheckLink } from "@/lib/morning-check-line";
import { formatEurFromCents, isSettledUpsell, type UpsellOfferSnapshot } from "@/lib/order-upsell";
import { rigaParts, rigaWallTimeToUtcMs } from "@/lib/urgent-order";

const DAY_MS = 24 * 60 * 60 * 1000;
export const IRISS_SILENT_DAYS = 14;

export function isRigaMonday(nowMs: number): boolean {
  return new Date(`${rigaCalendarDayKey(nowMs)}T12:00:00Z`).getUTCDay() === 1;
}

export type WeekWindow = { fromMs: number; toMs: number };

/** Pagājusī un aizpagājusī nedēļa (pirmdiena 00:00 - pirmdiena 00:00 pēc Rīgas laika). */
export function weeklyWindows(nowMs: number): { last: WeekWindow; prev: WeekWindow; mondayKey: string; prevMondayKey: string } {
  const p = rigaParts(nowMs);
  const sinceMonday = (new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay() + 6) % 7;
  const monday = (weeksBack: number) => rigaWallTimeToUtcMs(p.y, p.m, p.d - sinceMonday - 7 * weeksBack, 0, 0);
  return {
    last: { fromMs: monday(1), toMs: monday(0) },
    prev: { fromMs: monday(2), toMs: monday(1) },
    mondayKey: rigaCalendarDayKey(monday(0)),
    prevMondayKey: rigaCalendarDayKey(monday(1)),
  };
}

const inWindow = (ms: number, w: WeekWindow) => ms >= w.fromMs && ms < w.toMs;

export type WeeklyOrder = {
  id: string;
  created: number;
  paid: boolean;
  isDemo?: boolean;
  /** Kredītu paka / maka papildinājums - tas nav pasūtījums. */
  isB2bPack: boolean;
  checkoutLine?: string | null;
  amountTotal: number | null;
  /** Summa mīnus Stripe atmaksa / zaudēts strīds. */
  netCents: number | null;
  fullyReversed: boolean;
};

export function weeklyOrderNumbers(orders: readonly WeeklyOrder[], w: WeekWindow): { count: number; netCents: number } {
  const own = orders.filter((o) => o.paid && !o.isDemo && !o.isB2bPack && inWindow(o.created * 1000, w));
  return { count: own.length, netCents: own.reduce((n, o) => n + (o.netCents ?? 0), 0) };
}

export function weeklyDealerRefunds(
  orders: readonly WeeklyOrder[],
  /** Darbi ar atmaksas ierakstu (arī atmaksa partnera makā, ko Stripe neredz). */
  refundedJobIds: ReadonlySet<string>,
  w: WeekWindow,
): { refunded: number; total: number } {
  const dealer = orders.filter(
    (o) =>
      o.paid &&
      !o.isDemo &&
      !o.isB2bPack &&
      inWindow(o.created * 1000, w) &&
      isDealerHighlightAdminOrder({ checkoutLine: o.checkoutLine, amountTotalCents: o.amountTotal }),
  );
  return { total: dealer.length, refunded: dealer.filter((o) => o.fullyReversed || refundedJobIds.has(o.id)).length };
}

export function weeklyAuditUpsells(offers: Iterable<UpsellOfferSnapshot>, w: WeekWindow): { count: number; cents: number } {
  let count = 0;
  let cents = 0;
  for (const o of offers) {
    if (o.targetLine !== "audit" || !isSettledUpsell(o.status) || !inWindow(Date.parse(o.paidAt ?? ""), w)) continue;
    count += 1;
    cents += o.chargeCents;
  }
  return { count, cents };
}

/** Piezīmes rinda «23.12 14:05 teksts» -> ms (gads: jaunākais, kas nav nākotnē). */
function stampedNoteMs(line: string, nowMs: number): number | null {
  const m = /^(\d{2})\.(\d{2})\s+(\d{2}):(\d{2})\s/.exec(line.trim());
  if (!m) return null;
  const [d, mo, h, mi] = m.slice(1).map(Number) as [number, number, number, number];
  const year = rigaParts(nowMs).y;
  const at = (y: number) => rigaWallTimeToUtcMs(y, mo, d, h, mi);
  return at(year) <= nowMs + DAY_MS ? at(year) : at(year - 1);
}

/** Pēdējais ieraksts pasūtījuma saziņā: zvans, ziņa, piedāvājums, statuss, avanss, dokuments vai datēta piezīme. */
export function irissLastEntryMs(rec: IrissPasutijumsRecord, nowMs: number): number {
  const times = [
    ...timelineFromPasutijums(rec).map((i) => Date.parse(i.at)),
    ...(rec.offers ?? []).map((o) => Date.parse(o.updatedAt)),
    ...rec.notes.split(/\n+/).map((l) => stampedNoteMs(l, nowMs) ?? NaN),
    Date.parse(rec.createdAt),
  ].filter(Number.isFinite);
  return times.length ? Math.max(...times) : 0;
}

export function isIrissSilent(lastEntryMs: number, nowMs: number): boolean {
  return nowMs - lastEntryMs >= IRISS_SILENT_DAYS * DAY_MS;
}

/** Klients ar saņemtu avansu, kura darījums vēl nav pabeigts vai atcelts. */
export function isIrissAdvanceOpen(row: Parameters<typeof irissOrderAdvanceReceived>[0], stage: string): boolean {
  return irissOrderAdvanceReceived(row) && stage !== "sold" && stage !== "inactive";
}

/** Stāvokļa skaitļi, ko nevar aprēķināt atpakaļ - tos pirmdienās saglabā salīdzināšanai. */
export type WeeklySnapshot = { irissSilent: number | null; openPeeks: number | null; incompleteCars: number | null };
export type WeeklySnapshotDoc = { v: 1; weeks: Record<string, WeeklySnapshot> };

const SNAPSHOT_WEEKS_KEPT = 12;

export function parseWeeklySnapshotDoc(raw: unknown): WeeklySnapshotDoc {
  const weeks: Record<string, WeeklySnapshot> = {};
  const src = (raw as { weeks?: unknown } | null)?.weeks;
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  for (const [k, v] of Object.entries(src && typeof src === "object" ? src : {})) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(k) || !v || typeof v !== "object") continue;
    const o = v as Record<string, unknown>;
    weeks[k] = { irissSilent: num(o.irissSilent), openPeeks: num(o.openPeeks), incompleteCars: num(o.incompleteCars) };
  }
  return { v: 1, weeks };
}

export function withWeeklySnapshot(doc: WeeklySnapshotDoc, key: string, snap: WeeklySnapshot): WeeklySnapshotDoc {
  const weeks = { ...doc.weeks, [key]: snap };
  const keep = Object.keys(weeks).sort().slice(-SNAPSHOT_WEEKS_KEPT);
  return { v: 1, weeks: Object.fromEntries(keep.map((k) => [k, weeks[k]!])) };
}

type Pair<T> = { last: T; prev: T };

/** `null` = šo skaitli neizdevās nolasīt (rinda to pasaka, nevis rāda 0). */
export type WeeklyNumbers = {
  orders: Pair<{ count: number; netCents: number }> | null;
  dealer: Pair<{ refunded: number; total: number }> | null;
  groups: readonly DealerDataGroup[] | null;
  upsells: Pair<{ count: number; cents: number }> | null;
  iriss: { cars: MorningCheckLink[]; prev: number | null } | null;
  peeks: { open: number; prev: number | null } | null;
  cars: { incomplete: number; checked: number; prev: number | null } | null;
};

const UNREAD = "neizdevās nolasīt";
const before = (v: string | number | null) => `(iepriekš ${v ?? "nav datu"})`;

function share(r: { refunded: number; total: number }): string {
  return r.total ? `${r.refunded} no ${r.total}, ${Math.round((r.refunded / r.total) * 100)} %` : "nav pasūtījumu";
}

export function weeklyNumberLines(n: WeeklyNumbers): MorningCheckLine[] {
  const line = (label: string, ...texts: string[]): MorningCheckLine => ({ label, parts: texts.map((text) => ({ text })) });
  const top = n.groups ? topNoDataGroups(n.groups) : [];
  const groupsText = !n.groups
    ? `grupas ${UNREAD}`
    : top.length
      ? `90 dienās datu visbiežāk nav ${top.map((g) => `${dealerDataGroupLabel(g)} (${g.noData} no ${g.total})`).join(", ")}`
      : "90 dienās bez datiem nav nevienas grupas";
  const money = (o: { count: number; cents: number }) => `${o.count}, ${formatEurFromCents(o.cents)}`;
  return [
    line(
      "Pasūtījumi",
      n.orders
        ? `${n.orders.last.count}, neto pēc atmaksām ${formatEurFromCents(n.orders.last.netCents)} ${before(`${n.orders.prev.count}, ${formatEurFromCents(n.orders.prev.netCents)}`)}`
        : UNREAD,
    ),
    line("Dīlera datu atmaksas", n.dealer ? `${share(n.dealer.last)} ${before(share(n.dealer.prev))}` : UNREAD, groupsText),
    line("Auditu piepirkumi", n.upsells ? `${money(n.upsells.last)} ${before(money(n.upsells.prev))}` : UNREAD),
    {
      label: `IRISS klienti ar avansu bez ieraksta ${IRISS_SILENT_DAYS}+ dienas`,
      parts: n.iriss
        ? [{ text: `${n.iriss.cars.length} ${before(n.iriss.prev)}`, ...(n.iriss.cars.length ? { links: n.iriss.cars } : {}) }]
        : [{ text: UNREAD }],
    },
    line("Ātrie vērtējumi bez atbildes", n.peeks ? `${n.peeks.open} ${before(n.peeks.prev)}` : UNREAD),
    line("Autoparka auto ar nepilniem datiem", n.cars ? `${n.cars.incomplete} no ${n.cars.checked} ${before(n.cars.prev)}` : UNREAD),
  ];
}
