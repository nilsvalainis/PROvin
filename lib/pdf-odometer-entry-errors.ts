/**
 * PDF «Nobraukuma vēsture» (maketa v4 variants A, Nila «jā» 03.12): kuri rādījumi ir acīmredzamas ievades kļūdas
 * (tabulā pārsvītroti, grafika līnijā nav).
 *
 * Avoti: `detectOdometerEntryErrors` (lib/odometer-entry-errors.ts, #1467 - tas pats, ko admin dīlera tabulā) +
 * klasifikatora `typo_outlier` (vienas dienas viena avota pāris, kļūdains pirmais rādījums, neiespējams sludinājuma
 * izlēcējs), lai PDF nekad nerāda mazāk, nekā līdz šim.
 *
 * Drošības princips: rādījums, ko klasifikators sauc par nobraukuma kritumu (`rollback`), NEKAD netiek attēlots
 * kā ievades kļūda - īsta odometra korekcija paliek sarkana.
 */
import { classifyOdometerAnomalies, type ClassifiedOdometerAnomaly } from "@/lib/odometer-anomaly-classify";
import { detectOdometerEntryErrors } from "@/lib/odometer-entry-errors";
import {
  formatMileageRowDateLabel,
  isListingMileageSource,
  parseOdometerKm,
  type UnifiedMileageRow,
} from "@/lib/unified-mileage";

export type PdfOdometerEntryError = {
  /** Indekss ievades masīvā `readings`. */
  index: number;
  reason: string;
  confidence: "high" | "medium";
};

export function detectPdfOdometerEntryErrors(
  readings: readonly UnifiedMileageRow[],
  classified?: readonly ClassifiedOdometerAnomaly[],
): PdfOdometerEntryError[] {
  const all = classified ?? classifyOdometerAnomalies([...readings]);
  const rollback = new Set(all.filter((a) => a.class === "rollback").map((a) => a.sourceOrder));
  // Krituma atskaites punkts (no kura kritums mērīts) arī nav ievades kļūda - citādi brīdinājums būtu pretrunā tabulai.
  const rollbackFrom = new Set(all.filter((a) => a.class === "rollback").map((a) => `${a.fromDate}|${a.fromKm}`));
  const out = new Map<number, PdfOdometerEntryError>();
  for (const e of detectOdometerEntryErrors(
    // Mēneša precizitāte (carVertical «12.2021») kā MM.GGGG - citādi «01.12.2021» izskatās pēc precīzas dienas.
    readings.map((r) => ({ date: formatMileageRowDateLabel(r), km: r.odometer, country: r.country, source: r.sourceLabel })),
  )) {
    const r = readings[e.index]!;
    // Sludinājumi un mēneša precizitātes rindas - tikai pēc klasifikatora (moduļa kaimiņu loģika tām dod viltus atzīmes:
    // noapaļots sludinājums, divi carVertical rādījumi vienā mēnesī).
    if (rollback.has(r.sourceOrder) || isListingMileageSource(r) || r.datePrecision === "month") continue;
    if (rollbackFrom.has(`${r.date}|${parseOdometerKm(r.odometer)}`)) continue;
    out.set(e.index, { index: e.index, reason: e.reason, confidence: e.confidence });
  }
  const typo = new Set(all.filter((a) => a.class === "typo_outlier").map((a) => a.sourceOrder));
  readings.forEach((r, index) => {
    if (typo.has(r.sourceOrder) && !rollback.has(r.sourceOrder) && !out.has(index)) {
      out.set(index, { index, reason: "typo_outlier", confidence: "medium" });
    }
  });
  return [...out.values()].sort((a, b) => a.index - b.index);
}

/** Ievades kļūdu `sourceOrder` kopa (ērtībai PDF renderētājam). */
export function pdfOdometerEntryErrorSourceOrders(
  readings: readonly UnifiedMileageRow[],
  classified?: readonly ClassifiedOdometerAnomaly[],
): Set<number> {
  return new Set(detectPdfOdometerEntryErrors(readings, classified).map((e) => readings[e.index]!.sourceOrder));
}
