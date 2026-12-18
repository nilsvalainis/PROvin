/**
 * 09.12 (Porsche Cayenne 2026): auto noņemts no uzskaites Latvijā - reģistrācijas ilgums un pēdējais
 * īpašnieks beidzas noņemšanas datumā, nevis «šodien».
 *
 * Datuma avoti (pēc prioritātes):
 * 1) avotu laikposma notikums Latvijā «noņemts no uzskaites» / «noņemšana no uzskaites» (vai avota tiešs «eksports»;
 *    AutoDNA, carVertical) - precīzs datums. «Noņemts no uzskaites» NAV eksports (Nila likums 09.12) - teksti saka tikai
 *    «noņemts no uzskaites»;
 * 2) CSDD statuss «Noņemts no uzskaites, atļauts piedalīties ceļu satiksmē līdz DD.MM.YYYY» - augšējā robeža (aptuveni).
 * Ja CSDD saka «noņemts», bet datuma nav - `t: null` (ilgumu līdz šodienai nerēķina).
 */

import type { ClientManualVendorBlockPdf, CsddFormFields } from "@/lib/admin-source-blocks";
import { parseCsddRegistrySignals } from "@/lib/csdd-registry-signals";
import { countryLabelToIso2 } from "@/lib/country-names-lv";
import { VENDOR_DEREGISTRATION_EVENT_RE as DEREGISTRATION_EVENT_RE } from "@/lib/deregistration-text";
import { parseMileageDateForSort } from "@/lib/unified-mileage";

export type LatviaDeregistration = {
  /** Noņemšanas (vai augšējās robežas) datums, UTC dienas sākums; null - datums nav zināms. */
  t: number | null;
  /** DD.MM.YYYY vai tukšs. */
  dateDisplay: string;
  /** true - datums ir tikai augšējā robeža (CSDD «atļauts piedalīties ceļu satiksmē līdz …»). */
  approx: boolean;
};

const DEREGISTERED_STATUS_RE = /noņemts\s+no\s+uzskaites|izslēgts\s+no\s+reģistra/i;

function dayStartUtc(ms: number): number {
  const d = new Date(ms);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

function displayDate(ms: number): string {
  const d = new Date(ms);
  return `${String(d.getUTCDate()).padStart(2, "0")}.${String(d.getUTCMonth() + 1).padStart(2, "0")}.${d.getUTCFullYear()}`;
}

function csddStatusSaysDeregistered(csdd: CsddFormFields, nowMs: number): { removed: boolean; allowedUntil: string } {
  try {
    const s = parseCsddRegistrySignals(csdd, nowMs).status;
    // 18.12 (Urus): CSDD statuss «Eksports» arī nozīmē, ka auto Latvijā vairs nav uzskaitē - īpašnieka posms
    // un «Reģistrācija Latvijā» beidzas noņemšanas datumā, nevis «šodien» (bija «7 mēn. līdz šodienai»).
    return { removed: s.removedFromRegister || s.exported || DEREGISTERED_STATUS_RE.test(s.text), allowedUntil: s.allowedUntil };
  } catch {
    const removed = DEREGISTERED_STATUS_RE.test(csdd.registrationStatus ?? "") || /^\s*eksport/i.test(csdd.registrationStatus ?? "");
    return { removed, allowedUntil: "" };
  }
}

/**
 * Latvijas noņemšana no uzskaites pēc `sinceMs` (pirmā reģistrācija LV). `null` - auto nav noņemts no uzskaites
 * (vai par to nav ziņu).
 */
export function resolveLatviaDeregistration(input: {
  csddForm?: CsddFormFields | null;
  manualVendorBlocks?: readonly ClientManualVendorBlockPdf[] | null;
  sinceMs?: number;
  nowMs?: number;
}): LatviaDeregistration | null {
  const csdd = input.csddForm;
  if (!csdd) return null;
  const nowMs = input.nowMs ?? Date.now();
  const today = dayStartUtc(nowMs);
  const since = input.sinceMs ?? 0;
  const status = csddStatusSaysDeregistered(csdd, nowMs);
  if (!status.removed) return null;

  // 1) Avotu notikums Latvijā (jaunākais pēc LV reģistrācijas) - precīzs datums.
  let best: number | null = null;
  for (const b of input.manualVendorBlocks ?? []) {
    // 09.12 (īstie dati): AutoDNA rindai «Transportlīdzekļa noņemšana no uzskaites» PDF ķeksis izslēgts -
    // tā nav `vehicleHistoryTimeline`, bet ir `deregistrationHints` (visas noņemšanas rindas neatkarīgi no ķekša).
    const rows = [...(b.vehicleHistoryTimeline ?? []), ...(b.deregistrationHints ?? [])];
    for (const r of rows) {
      const text = `${r.description ?? ""} ${"details" in r ? (r.details ?? "") : ""}`;
      if (!DEREGISTRATION_EVENT_RE.test(text)) continue;
      // Valsts: tukša / Latvija / neatpazīta - der; cita atpazīta valsts (iepriekšējā reģistrācija ārzemēs) - nē.
      const iso = countryLabelToIso2((r.country ?? "").trim());
      if (iso && iso !== "LV") continue;
      const t = parseMileageDateForSort(r.date ?? "");
      if (!Number.isFinite(t) || t === Number.NEGATIVE_INFINITY) continue;
      // Tikai pilns datums (mēneša precizitāte «06.2026» nav noņemšanas diena).
      if (!/^\s*(\d{1,2}\.\d{1,2}\.\d{4}|\d{4}-\d{2}-\d{2})/.test(r.date ?? "")) continue;
      const day = dayStartUtc(t);
      if (day < since || day > today) continue;
      if (best == null || day > best) best = day;
    }
  }
  if (best != null) return { t: best, dateDisplay: displayDate(best), approx: false };

  // 2) CSDD «atļauts piedalīties ceļu satiksmē līdz …» - augšējā robeža (ne vēlāk par šodienu).
  const m = status.allowedUntil.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  if (m) {
    const until = Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
    if (Number.isFinite(until) && until >= since && until < today) {
      return { t: until, dateDisplay: displayDate(until), approx: true };
    }
  }
  return { t: null, dateDisplay: "", approx: false };
}
