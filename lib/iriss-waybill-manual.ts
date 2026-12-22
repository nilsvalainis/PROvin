/**
 * Ar roku tieši CSDD izrakstīta pavadzīme, kurai PDF vēl nav: numurs, zīme, auto un derīgums. Firma ir pēc zīmes.
 * Nākamais CSDD nolasījums ņem virsroku: derīgumu izlabo, un, ja CSDD tādas derīgas nav, numuru atbrīvo (csddRefutesWaybill).
 */

import { parseWaybillBrandModel, WAYBILL_VALID_MAX_HOURS } from "@/lib/iriss-waybill-create";
import type { CsddPlateEntry } from "@/lib/iriss-waybill-csdd-plates";
import { displayDealerPlate, sameWaybill, type IrissDealerPlate } from "@/lib/iriss-waybill-plates";
import type { IrissPavadzimeRecord } from "@/lib/iriss-pavadzimes-types";

export type ManualWaybill = { plate: IrissDealerPlate; number: string; brandModel: string; validUntil: string };
/** Telefona un servera pulksteņu starpība. */
const CLOCK_SLACK_MS = 5 * 60_000;

export function parseManualWaybill(raw: unknown, nowMs: number): { ok: true; value: ManualWaybill } | { ok: false; error: string } {
  const o = (raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {}) as Record<string, unknown>;
  const fail = (error: string) => ({ ok: false as const, error });
  const plate = displayDealerPlate(typeof o.plate === "string" ? o.plate : "");
  if (!plate) return fail("Izvēlies numurzīmi no saraksta.");
  const number = (typeof o.number === "string" ? o.number : "").replace(/\s+/g, "").toUpperCase();
  if (!/^P\d{5,6}$/.test(number)) return fail("Pavadzīmes numurs ir P un 5 vai 6 cipari, piem., P02976.");
  const brandModel = parseWaybillBrandModel(o.brandModel);
  if (!brandModel) return fail("Ieraksti auto marku un modeli (burti, cipari, . / - +).");
  const until = typeof o.validUntil === "string" ? Date.parse(o.validUntil) : Number.NaN;
  if (!Number.isFinite(until)) return fail("Derīguma laiks nav derīgs.");
  if (until <= nowMs) return fail("Šī pavadzīme jau ir beigusies.");
  if (until > nowMs + WAYBILL_VALID_MAX_HOURS * 3_600_000 + CLOCK_SLACK_MS) return fail(`Pavadzīme nevar būt derīga ilgāk par ${WAYBILL_VALID_MAX_HOURS} h.`);
  return { ok: true, value: { plate, number, brandModel, validUntil: new Date(until).toISOString() } };
}

/** Pēc CSDD nolasījuma: ar roku ievadītās derīguma laiks kā CSDD. null - nekas nemainās. */
export function reconcileManualWaybills(items: readonly IrissPavadzimeRecord[], entries: readonly CsddPlateEntry[], nowIso: string): IrissPavadzimeRecord[] | null {
  let changed = false;
  const next = items.map((rec) => {
    if (!rec.manual) return rec;
    const entry = entries.find((e) => e.ok && e.plate === displayDealerPlate(rec.plate));
    const hit = entry?.active.find((w) => sameWaybill(rec, { plate: entry.plate, number: w.waybillNo }));
    if (!hit?.validUntil || hit.validUntil === rec.validUntil) return rec;
    changed = true;
    return { ...rec, validUntil: hit.validUntil, updatedAt: nowIso };
  });
  return changed ? next : null;
}
