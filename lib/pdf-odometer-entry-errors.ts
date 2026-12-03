/**
 * PDF «Nobraukuma vēsture» (maketa v4 variants A, Nila «jā» 03.12): kuri rādījumi ir acīmredzamas ievades kļūdas
 * (tabulā pārsvītroti, grafika līnijā nav).
 *
 * Plāns adapteris: tā pati saskarne kā `detectOdometerEntryErrors(readings) -> {index, reason, confidence}[]`
 * (lib/odometer-entry-errors.ts, zars feat/admin-dileris-kompakts). Kamēr tas nav main, izmanto esošo klasifikatoru
 * (`classifyOdometerAnomalies` klase `typo_outlier` = izolēts kritums ar atgūšanos, kļūdains pirmais rādījums,
 * viena avota vienas dienas pāris, viena cipara izlēcējs). Kad modulis būs main, jāaizvieto tikai
 * `detectPdfOdometerEntryErrors` ķermenis.
 *
 * Drošības princips: rādījums, ko klasifikators sauc par nobraukuma kritumu (`rollback`), NEKAD netiek attēlots
 * kā ievades kļūda - īsta odometra korekcija paliek sarkana.
 */
import { classifyOdometerAnomalies, type ClassifiedOdometerAnomaly } from "@/lib/odometer-anomaly-classify";
import type { UnifiedMileageRow } from "@/lib/unified-mileage";

export type PdfOdometerEntryError = {
  /** Indekss ievades masīvā `readings`. */
  index: number;
  reason: string;
  /** 0..1 */
  confidence: number;
};

export function detectPdfOdometerEntryErrors(
  readings: readonly UnifiedMileageRow[],
  classified?: readonly ClassifiedOdometerAnomaly[],
): PdfOdometerEntryError[] {
  const all = classified ?? classifyOdometerAnomalies([...readings]);
  const rollback = new Set(all.filter((a) => a.class === "rollback").map((a) => a.sourceOrder));
  const typo = new Set(
    all.filter((a) => a.class === "typo_outlier" && !rollback.has(a.sourceOrder)).map((a) => a.sourceOrder),
  );
  const out: PdfOdometerEntryError[] = [];
  readings.forEach((r, index) => {
    if (typo.has(r.sourceOrder)) out.push({ index, reason: "typo_outlier", confidence: 0.8 });
  });
  return out;
}

/** Ievades kļūdu `sourceOrder` kopa (ērtībai PDF renderētājam). */
export function pdfOdometerEntryErrorSourceOrders(
  readings: readonly UnifiedMileageRow[],
  classified?: readonly ClassifiedOdometerAnomaly[],
): Set<number> {
  return new Set(detectPdfOdometerEntryErrors(readings, classified).map((e) => readings[e.index]!.sourceOrder));
}
