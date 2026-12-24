/**
 * «Neder» iemesli: īsie nosaukumi un ieteikums, ja vienā pasūtījumā vairākkārt atkārtojas viens un tas pats.
 * Pašu noraidīšanu un glabāšanu veic `iriss-listings-dismiss.ts`; šeit tikai lasīšana un teksti.
 */

import { IRISS_DISMISS_REASONS, type IrissDismissReason, type IrissListingDismissedEntry } from "@/lib/iriss-listings-dismiss";
import type { IrissOrderSection } from "@/lib/iriss-order-tiles";

/** Cik vienādi iemesli vienā pasūtījumā rada ieteikumu. */
export const IRISS_NEDER_REPEAT = 3;

export const IRISS_NEDER_REASON_LV: Record<IrissDismissReason, string> = {
  price: "Cena",
  km: "Nobraukums",
  damage: "Bojājumi",
  equipment: "Aprīkojums",
  color: "Krāsa",
};

/** «3 auto neder cenas dēļ». */
const REASON_DEL: Record<IrissDismissReason, string> = {
  price: "cenas",
  km: "nobraukuma",
  damage: "bojājumu",
  equipment: "aprīkojuma",
  color: "krāsas",
};

/** Kritērijs, ko vērts pārskatīt, un tā lauks pasūtījuma sadaļā. */
const REASON_FIX: Record<IrissDismissReason, { label: string; section: IrissOrderSection; field: string }> = {
  price: { label: "budžetu", section: "budget", field: "budget" },
  km: { label: "nobraukumu", section: "auto", field: "mileage" },
  damage: { label: "stāvokli", section: "needs", field: "condition" },
  equipment: { label: "prasības", section: "needs", field: "required" },
  color: { label: "krāsas", section: "needs", field: "condition" },
};

export type IrissNederSuggestion = {
  reason: IrissDismissReason;
  count: number;
  /** «3 auto neder cenas dēļ». */
  text: string;
  /** «Labot budžetu». */
  action: string;
  section: IrissOrderSection;
  field: string;
};

/**
 * Pasūtījumā visbiežāk atkārtotais iemesls, ja tas ir vismaz `IRISS_NEDER_REPEAT` reizes.
 * Skaita tikai šī pasūtījuma ierakstus ar iemeslu; vecie ieraksti bez iemesla un atsauktie (izņemtie) neiet vērā.
 * Pie vienāda skaita uzvar pirmais `IRISS_DISMISS_REASONS` secībā (stabili).
 */
export function irissNederSuggestion(entries: readonly IrissListingDismissedEntry[], orderId: string): IrissNederSuggestion | null {
  const counts = new Map<IrissDismissReason, number>();
  for (const e of entries) {
    if (e.orderId !== orderId || !e.reason) continue;
    counts.set(e.reason, (counts.get(e.reason) ?? 0) + 1);
  }
  let best: IrissDismissReason | null = null;
  for (const reason of IRISS_DISMISS_REASONS) {
    const n = counts.get(reason) ?? 0;
    if (n >= IRISS_NEDER_REPEAT && (best == null || n > (counts.get(best) ?? 0))) best = reason;
  }
  if (!best) return null;
  const fix = REASON_FIX[best];
  const count = counts.get(best) ?? 0;
  return { reason: best, count, text: `${count} auto neder ${REASON_DEL[best]} dēļ`, action: `Labot ${fix.label}`, section: fix.section, field: fix.field };
}
