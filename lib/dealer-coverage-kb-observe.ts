/**
 * Pasūtījuma melnraksts -> anonīms dīlera datu novērojums zināšanu bāzei (lib/dealer-coverage-kb.ts).
 * Ņem: OneAuto OE servisa vēsturi (oneautoIngest) un pasūtījuma gala dīlera rindas (serviceWorks / Outvin
 * žurnāls / serviceHistory) - tur nonāk arī manuāli ievadītie CheckThisReg, auto-records, BMW/Mercedes PDF.
 * Novērojumā nav VIN (tikai sha256 pirmās 12 hex), nav personas datu.
 *
 * Tikai serverim / skriptiem (crypto).
 */
import { createHash } from "crypto";

import {
  dealerForecastMakeFromText,
  dealerForecastMakeFromVin,
  dealerForecastYearFrom,
  dealerForecastYearFromVin,
} from "@/lib/dealer-coverage-forecast";
import { isDealerInfoOnlyWorks, isUnspecifiedServiceWorks } from "@/lib/service-term-meanings";
import {
  dealerKbResultOf,
  dealerKbTypesOfText,
  mergeDealerKbObservations,
  type DealerKbObservation,
  type DealerKbRecord,
  type DealerKbType,
} from "@/lib/dealer-coverage-kb";

type Obj = Record<string, unknown>;
const obj = (x: unknown): Obj => (x && typeof x === "object" && !Array.isArray(x) ? (x as Obj) : {});
const arr = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);
const str = (x: unknown): string => (typeof x === "string" ? x : typeof x === "number" ? String(x) : "");

export function dealerKbVinKey(vin: string): string {
  return createHash("sha256").update(vin.trim().toUpperCase()).digest("hex").slice(0, 12);
}

/** «2019-05-02» / «02.05.2019» / «05/2019» / «2019» -> gads (1990..šodien) vai null. */
export function dealerKbRecordYear(s: string, now = new Date()): number | null {
  const t = s.trim();
  let y: number | null = null;
  let m = /^(\d{4})-\d{2}-\d{2}/.exec(t);
  if (m) y = Number(m[1]);
  else if ((m = /^\d{1,2}\.\d{1,2}\.(\d{4})/.exec(t))) y = Number(m[1]);
  else if ((m = /^\d{1,2}[./](\d{4})/.exec(t))) y = Number(m[1]);
  else if ((m = /\b(19[89]\d|20[0-3]\d)\b/.exec(t))) y = Number(m[1]);
  return y != null && y >= 1990 && y <= now.getUTCFullYear() ? y : null;
}

/** Tiešs APKOPES ieraksts (Nils 03.12): apkopes/eļļas darbs vai «Serviss/Apkope» bez saraksta; ne PDI, ne informatīvs. */
function isServiceRecord(types: readonly DealerKbType[], works: string): boolean {
  if (types.includes("delivery") || isDealerInfoOnlyWorks(works)) return false;
  return types.includes("maintenance") || isUnspecifiedServiceWorks(works);
}

function oneautoRecords(r: unknown): { recs: DealerKbRecord[]; noData: boolean } | null {
  const o = obj(r);
  if (!Object.keys(o).length) return null;
  if (o.ok === true) {
    const events = arr(obj(obj(o.payload).result).service_events);
    const recs = events.map((e) => {
      const ev = obj(e);
      const acts = arr(ev.service_actions).map(str).join(" | ");
      const types = new Set<DealerKbType>(dealerKbTypesOfText(acts));
      if (str(ev.service_type) === "delivery") types.add("delivery");
      if (!types.size) types.add("mileage");
      return {
        date: str(ev.date_of_service_event),
        types: [...types],
        hasActions: acts.trim().length > 0,
        service: isServiceRecord([...types], acts),
      };
    });
    return { recs, noData: recs.length === 0 };
  }
  const err = `${str(o.error)}${str(o.message)}`.toLowerCase();
  return err.includes("no_data") || err.includes("http_206") || err.includes("no data") ? { recs: [], noData: true } : null;
}

function toObservation(
  vin: string,
  make: string | null,
  year: number | null,
  recs: DealerKbRecord[],
  d: string,
  now: Date,
): DealerKbObservation {
  const res = dealerKbResultOf(recs);
  const years = recs.map((r) => dealerKbRecordYear(r.date, now)).filter((y): y is number => y != null);
  return {
    k: dealerKbVinKey(vin),
    svc: res !== "none" && recs.some((r) => r.service === true),
    make: make ?? "?",
    year,
    res,
    n: recs.length,
    first: years.length && res !== "none" ? Math.min(...years) : null,
    types: res === "none" ? [] : [...new Set(recs.flatMap((r) => r.types))].sort(),
    d,
  };
}

/**
 * Viens pasūtījuma melnraksts (JSON objekts) -> 0..2 novērojumi (pasūtījuma VIN un OneAuto ielases VIN,
 * ja atšķiras). Novērojums tikai tad, ja ir dīlera datu iznākums (ieraksti vai OneAuto «datu nav»).
 */
export function dealerKbObservationsFromDraft(draft: unknown, now = new Date()): DealerKbObservation[] {
  const o = obj(draft);
  const sb = obj(obj(o.workspace).sourceBlocks);
  const cs = obj(sb.csdd);
  const ar = obj(sb.auto_records);
  const oi = obj(ar.oneautoIngest);
  const results = obj(oi.results);
  const vin = (str(obj(o.orderEdits).vin) || str(cs.vin)).trim().toUpperCase();
  const fv = str(oi.lastFetchedVin).trim().toUpperCase();
  const d = (str(o.updatedAt) || str(oi.fetchedAt)).slice(0, 7);

  const oem = obj(obj(obj(results.oe_vin_lookup).payload).result);
  const bs = obj(obj(obj(results.oe_build_sheet).payload).result);
  const makeOf = (v: string) =>
    dealerForecastMakeFromText(str(oem.manufacturer_desc)) ??
    dealerForecastMakeFromText(str(cs.makeModel)) ??
    dealerForecastMakeFromVin(v);
  const yearOf = (v: string, make: string | null) =>
    dealerForecastYearFrom(str(cs.firstRegistration) || null) ??
    dealerForecastYearFrom(str(bs.manufactured_date) || str(oem.manufactured_year) || null) ??
    dealerForecastYearFrom(str(cs.modelYear) || null) ??
    (make === "Ford" ? null : dealerForecastYearFromVin(v, make, now));

  const out = new Map<string, DealerKbObservation>();
  const push = (ob: DealerKbObservation) => {
    const cur = out.get(ob.k);
    out.set(ob.k, cur ? mergeDealerKbObservations(cur, ob) : ob);
  };

  if (fv.length === 17) {
    const r = oneautoRecords(results.oe_service_history);
    if (r) {
      const mk = makeOf(fv);
      push(toObservation(fv, mk, yearOf(fv, mk), r.recs, d, now));
    }
  }
  if (vin.length === 17) {
    const ov = obj(ar.outvin);
    let rows = [
      ...arr(ar.serviceWorks).map((x) => ({ date: str(obj(x).date), works: str(obj(x).works) })),
      ...arr(ov.dealerServiceLog).map((x) => ({ date: str(obj(x).date), works: str(obj(x).serviceNotes) })),
    ].filter((r) => r.date.trim());
    if (!rows.length) rows = arr(ar.serviceHistory).map((x) => ({ date: str(obj(x).date), works: "" })).filter((r) => r.date.trim());
    if (rows.length) {
      const recs: DealerKbRecord[] = rows.map((r) => {
        const t = dealerKbTypesOfText(r.works);
        return {
          date: r.date,
          types: t.length ? t : ["mileage"],
          hasActions: r.works.trim().length > 0,
          service: isServiceRecord(t, r.works),
        };
      });
      const mk = makeOf(vin);
      push(toObservation(vin, mk, yearOf(vin, mk), recs, d, now));
    }
  }
  return [...out.values()];
}
