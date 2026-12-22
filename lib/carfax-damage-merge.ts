/**
 * CARFAX bojājumu dublikāti (22.12.2026): no pasta vienā vēstulē nāk divas atskaites (Europe + ASV), un tas pats notikums
 * tajās atšķiras pēc datuma precizitātes («03.2019» / «12.03.2019»), apraksta vai tukšas valsts / summas.
 *
 * Viens notikums = datums (diena; mēnesis atbilst vienīgajai tā mēneša dienai) + tips + savietojama valsts.
 * Unikālos datus apvieno. Ja kaut kas ir pretrunā (cita summa, cita diena, cits nobraukums), rindas paliek abas.
 * Tīrs modulis; glabātos pasūtījumus nemaina - to dara tikai ielase, klienta PDF apvieno attēlojot.
 */
import { ADMIN_INCIDENT_DATA_UNAVAILABLE } from "@/lib/admin-incident-field-presets";
import type { LtabIncidentRow } from "@/lib/admin-source-blocks";
import type { CarVerticalDamageDetailRow, CarVerticalTimelineRow } from "@/lib/carvertical-pdf-parse";

type EventDate = { month: string; day: string };

function eventDate(raw: string): EventDate | null {
  const t = raw.trim();
  let m = t.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/);
  if (m) return { month: `${m[3]}-${m[2]!.padStart(2, "0")}`, day: m[1]!.padStart(2, "0") };
  m = t.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return { month: `${m[1]}-${m[2]}`, day: m[3]! };
  m = t.match(/^(\d{1,2})[./](\d{4})$/);
  if (m) return { month: `${m[2]}-${m[1]!.padStart(2, "0")}`, day: "" };
  return null;
}

const norm = (s: string | undefined) => (s ?? "").trim().toLocaleLowerCase("lv");
/** Vienādi vai viens no tiem tukšs. */
const compatible = (a: string, b: string) => !a || !b || a === b;

type Merger<T> = {
  date: (r: T) => string;
  /** Vai divas viena datuma un tipa rindas nav savstarpējā pretrunā. */
  same: (a: T, b: T) => boolean;
  merge: (kept: T, other: T) => T;
  withDate: (r: T, date: string) => T;
};

function mergeEvents<T>(rows: readonly T[], m: Merger<T>): T[] {
  // 1. solis: tieši tas pats datums.
  const out: T[] = [];
  for (const r of rows) {
    const d = eventDate(m.date(r));
    const i = d
      ? out.findIndex((x) => {
          const e = eventDate(m.date(x));
          return e != null && e.month === d.month && e.day === d.day && m.same(x, r);
        })
      : -1;
    if (i >= 0) out[i] = m.merge(out[i]!, r);
    else out.push(r);
  }
  // 2. solis: «03.2019» pieder vienīgajai šī mēneša dienai. Ja tādas ir vairākas - nevar zināt, kurai; paliek.
  for (let i = 0; i < out.length; i += 1) {
    const d = eventDate(m.date(out[i]!));
    if (!d || d.day) continue;
    const days = out.flatMap((x, j) => {
      const e = eventDate(m.date(x));
      return j !== i && e?.day && e.month === d.month && m.same(x, out[i]!) ? [j] : [];
    });
    if (days.length !== 1) continue;
    const j = days[0]!;
    // Paliek agrākā vieta sarakstā un precīzais datums.
    const [first, second] = i < j ? [i, j] : [j, i];
    out[first] = m.withDate(m.merge(out[first]!, out[second]!), m.date(out[j]!));
    out.splice(second, 1);
    i = -1;
  }
  return out;
}

const hasAmount = (s: string) => Boolean(s.trim()) && norm(s) !== norm(ADMIN_INCIDENT_DATA_UNAVAILABLE);
const amountKey = (s: string) => (hasAmount(s) ? norm(s).replace(/\s+/g, "") : "");

export function mergeCarfaxIncidentRows(rows: readonly LtabIncidentRow[]): LtabIncidentRow[] {
  return mergeEvents(rows, {
    date: (r) => r.csngDate,
    same: (a, b) => compatible(norm(a.incidentNo), norm(b.incidentNo)) && compatible(amountKey(a.lossAmount), amountKey(b.lossAmount)),
    merge: (a, b) => ({
      ...a,
      lossAmount: hasAmount(a.lossAmount) ? a.lossAmount : b.lossAmount.trim() ? b.lossAmount : a.lossAmount,
      incidentNo: a.incidentNo.trim() ? a.incidentNo : b.incidentNo,
    }),
    withDate: (r, csngDate) => ({ ...r, csngDate }),
  });
}

function unionList(a: string, b: string): string {
  const out: string[] = [];
  for (const x of [...a.split(","), ...b.split(",")].map((s) => s.trim()).filter(Boolean)) {
    if (!out.some((y) => norm(y) === norm(x))) out.push(x);
  }
  return out.join(", ");
}

export function mergeCarfaxDamageDetails(rows: readonly CarVerticalDamageDetailRow[]): CarVerticalDamageDetailRow[] {
  return mergeEvents(rows, {
    date: (r) => r.date,
    same: (a, b) => compatible(norm(a.country), norm(b.country)) && compatible(amountKey(a.lossAmount), amountKey(b.lossAmount)),
    merge: (a, b) => ({
      ...a,
      country: a.country.trim() ? a.country : b.country,
      lossAmount: hasAmount(a.lossAmount) ? a.lossAmount : b.lossAmount,
      damagedSides: unionList(a.damagedSides, b.damagedSides),
      damageGroups: unionList(a.damageGroups, b.damageGroups),
    }),
    withDate: (r, date) => ({ ...r, date }),
  });
}

type DamageKind = "total_loss" | "salvage" | "airbag" | "claim" | "damage";

/** Laikposma rindas tips pēc apraksta (rindā tipa lauka nav). `null` - nav bojājuma notikums. */
function damageKind(description: string): DamageKind | null {
  if (/bojāej|total\s*loss|pilnīg\p{L}*\s+zaudējum/iu.test(description)) return "total_loss";
  if (/salvage|junk|rebuilt/iu.test(description)) return "salvage";
  // Nobraukuma / tehniskās apskates bojājumi nav negadījums.
  if (/^(?:apkope|apskate|tehniskā)/iu.test(description.trim())) return null;
  if (/ziņots\s+par\s+bojājum|negadījum|avārij|accident|damage\s+reported/iu.test(description)) return "damage";
  if (/drošības\s+spilven|airbag/iu.test(description)) return "airbag";
  if (/apdrošināšanas\s+atlīdzīb/iu.test(description)) return "claim";
  return null;
}

/** «Ziņots par bojājumu» bez detaļām - otras atskaites apraksts to pilnībā aizstāj. */
const GENERIC_DAMAGE_RE = /^ziņots\s+par\s+(?:bojājumu|negadījumu)\.?$/iu;

function joinDescriptions(a: string, b: string): string {
  const x = a.trim();
  const y = b.trim();
  if (!x || norm(y).includes(norm(x))) return y;
  if (!y || norm(x).includes(norm(y))) return x;
  if (GENERIC_DAMAGE_RE.test(x)) return y;
  if (GENERIC_DAMAGE_RE.test(y)) return x;
  return `${x}; ${y}`;
}

const kmOf = (r: CarVerticalTimelineRow) => (r.odometer ?? "").replace(/\D/g, "");
/** Tas pats rādījums, arī pārrēķināts no jūdzēm (kā `carfaxSameOdometerReading`). */
function sameKm(a: string, b: string): boolean {
  if (!a || !b) return true;
  return Math.abs(Number(a) - Number(b)) <= Math.max(200, Math.max(Number(a), Number(b)) * 0.01);
}

/** Tikai bojājumu notikumi; pārējās laikposma rindas un to secība paliek. */
export function mergeCarfaxDamageTimeline(rows: readonly CarVerticalTimelineRow[]): CarVerticalTimelineRow[] {
  const damageRows = rows.filter((r) => damageKind(r.description));
  if (damageRows.length < 2) return [...rows];
  const at = new Map<CarVerticalTimelineRow, number>(rows.map((r, i) => [r, i]));
  type Item = { row: CarVerticalTimelineRow; index: number };
  const merged = mergeEvents<Item>(
    damageRows.map((row) => ({ row, index: at.get(row)! })),
    {
      date: (x) => x.row.date,
      same: (a, b) =>
        damageKind(a.row.description) === damageKind(b.row.description) &&
        compatible(norm(a.row.country), norm(b.row.country)) &&
        sameKm(kmOf(a.row), kmOf(b.row)) &&
        // No PDF izņemtu rindu ar redzamo nejauc - citādi izņemtais teksts nonāktu klienta PDF.
        (a.row.includeInPdf !== false) === (b.row.includeInPdf !== false),
      merge: (a, b) => {
        const details = joinDescriptions(a.row.details ?? "", b.row.details ?? "");
        const odometer = a.row.odometer?.trim() ? a.row.odometer : b.row.odometer;
        return {
          index: a.index,
          row: {
            ...b.row,
            ...a.row,
            country: a.row.country.trim() ? a.row.country : b.row.country,
            description: joinDescriptions(a.row.description, b.row.description),
            ...(details ? { details } : {}),
            ...(odometer ? { odometer } : {}),
          },
        };
      },
      withDate: (x, date) => ({ ...x, row: { ...x.row, date } }),
    },
  );
  const byIndex = new Map(merged.map((x) => [x.index, x.row]));
  return rows.flatMap((r, i) => (damageKind(r.description) ? (byIndex.has(i) ? [byIndex.get(i)!] : []) : [r]));
}
