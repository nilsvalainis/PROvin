/**
 * OneAuto manuālās ielādes atbildes pārvēršana bloka stāvoklī - tīra, kopīga pārlūkam (vecais ceļš)
 * un serverim (fona darbs `oneauto_ingest`), lai abos ceļos dati melnrakstā ir vienādi.
 */

import {
  buildOneautoDisplay,
  filledOneautoServiceEvents,
  formatOneautoCostEur,
  oneautoChargedCostCents,
  oneautoDisplayHasRows,
  oneautoResultIsNoData,
  oneautoResultIsUnavailable,
  type OneautoDisplaySections,
  type OneautoProductId,
} from "@/lib/oneauto-catalog";
import {
  applyOneautoToAutoRecords,
  emptyOneautoIngest,
  mergeOneautoProductResults,
  type AutoRecordsOneautoIngest,
} from "@/lib/oneauto-to-auto-records";
import type { AutoRecordsBlockState } from "@/lib/admin-source-blocks";

export type OneautoIngestResponseBody = {
  error?: string;
  vin?: string;
  costEur?: string;
  results?: AutoRecordsOneautoIngest["results"];
  display?: OneautoDisplaySections;
  displayOriginal?: OneautoDisplaySections;
};

export type OneautoIngestOutcome =
  /** Nekas nav ielasīts (rezultātu nav) - bloku nemaina. */
  | { apply: false; errorCode: string }
  | { apply: true; errorCode: string | null; ingest: AutoRecordsOneautoIngest; display: OneautoDisplaySections };

/** Tā pati loģika kā līdz šim `AdminOneautoIngestBar.fetchData`. */
export function oneautoIngestOutcome(args: {
  value: AutoRecordsOneautoIngest;
  status: number;
  body: OneautoIngestResponseBody;
  effectiveVin: string;
  nowIso: string;
}): OneautoIngestOutcome {
  const { value, status, body, effectiveVin } = args;
  const resOk = status >= 200 && status < 300;
  if (!resOk && !body.results) return { apply: false, errorCode: body.error ?? "upstream_error" };
  const resultRows = Object.values(body.results ?? {});
  const onlyNoData = resultRows.length > 0 && resultRows.every((r) => r && oneautoResultIsNoData(r));
  const onlyUnavailable =
    resultRows.length > 0 &&
    resultRows.every((r) => r && (oneautoResultIsUnavailable(r) || oneautoResultIsNoData(r))) &&
    resultRows.some((r) => r && oneautoResultIsUnavailable(r));
  let errorCode: string | null = null;
  if (body.error && status === 402) errorCode = "insufficient_balance";
  else if (body.error === "pending" || status === 202) errorCode = "pending";
  else if (onlyNoData) errorCode = null;
  else if (onlyUnavailable) errorCode = "api_unavailable";
  else if (!resOk) errorCode = body.error ?? "upstream_error";

  // Rezultātus apvieno, lai tukšs/no_data nevar izdzēst iepriekšējo servisa vēsturi.
  const nextResults = mergeOneautoProductResults(value.results, body.results ?? {});
  const payloads: Partial<Record<OneautoProductId, unknown>> = {};
  for (const id of Object.keys(nextResults) as OneautoProductId[]) payloads[id] = nextResults[id]?.payload;
  const rebuiltOriginal = buildOneautoDisplay(payloads);
  const originalFromApi = oneautoDisplayHasRows(body.displayOriginal) ? body.displayOriginal! : rebuiltOriginal;
  const freshOriginalTimeline = filledOneautoServiceEvents(originalFromApi.serviceTimeline);
  const serviceTimelineOriginal =
    freshOriginalTimeline.length > 0 ? freshOriginalTimeline : filledOneautoServiceEvents(value.serviceTimelineOriginal);
  const display: OneautoDisplaySections = oneautoDisplayHasRows(body.display) ? body.display! : rebuiltOriginal;
  const ingest: AutoRecordsOneautoIngest = {
    ...value,
    lastFetchedVin: body.vin ?? effectiveVin,
    fetchedAt: args.nowIso,
    lastCostEur: formatOneautoCostEur(oneautoChargedCostCents(value.selectedProducts, nextResults)),
    results: nextResults,
    serviceTimelineOriginal,
  };
  return { apply: true, errorCode, ingest, display };
}

/** Servera puse: bloka `oneautoIngest` ar atlasītajiem produktiem (tas, ko admins redz joslā). */
export function oneautoIngestValueForProducts(
  block: Pick<AutoRecordsBlockState, "oneautoIngest">,
  products: OneautoProductId[],
  vinOverride: string,
): AutoRecordsOneautoIngest {
  const cur = block.oneautoIngest ?? emptyOneautoIngest();
  const value = cur.lastFetchedVin || cur.selectedProducts.length ? cur : emptyOneautoIngest();
  return { ...value, selectedProducts: [...products], vinOverride };
}

/** Serveris: ielādes rezultāts -> `auto_records` bloks (tas pats, ko dara `onFetched` pārlūkā). */
export function applyOneautoOutcomeToBlock(block: AutoRecordsBlockState, outcome: OneautoIngestOutcome): AutoRecordsBlockState | null {
  if (!outcome.apply) return null;
  return applyOneautoToAutoRecords(block, { display: outcome.display, ingest: outcome.ingest, vehicleOverride: true });
}
