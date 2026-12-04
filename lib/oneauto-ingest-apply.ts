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
  oneautoResultTone,
  type OneautoDisplaySections,
  type OneautoResultLike,
  type OneautoProductId,
} from "@/lib/oneauto-catalog";
import {
  applyOneautoToAutoRecords,
  emptyOneautoIngest,
  mergeOneautoProductResults,
  type AutoRecordsOneautoIngest,
  type AutoRecordsOneautoTarget,
} from "@/lib/oneauto-to-auto-records";
import type { AutoRecordsBlockState } from "@/lib/admin-source-blocks";
import type { OutvinVehicleInfo } from "@/lib/outvin-dealer-types";
import {
  oneautoDecoderConflictText,
  oneautoDecoderModelConflict,
  type DecoderModelConflict,
  type RegistryModelCandidate,
} from "@/lib/oneauto-decoder-trust";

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

/**
 * Svaiga ielāde -> `auto_records` lauki (transporta informācija, komplektācija, servisa vizītes, nobraukums).
 * VIENĪGĀ vieta: to sauc gan pārlūks (`onFetched`), gan fona darbs serverī - abi ceļi nekad neatšķiras.
 * Admina/citu avotu vērtības nepārraksta (Nila lēmums B, 03.12).
 */
export function applyOneautoFetchedToAutoRecords<T extends AutoRecordsOneautoTarget>(
  block: T,
  ingest: AutoRecordsOneautoIngest,
  display: OneautoDisplaySections,
  /** Reģistru modeļi (CSDD, mnt.ee u.c.) - VIN Decoder modelis tos nepārraksta. */
  registry: readonly RegistryModelCandidate[] = [],
): T {
  const conflict = oneautoDecoderModelConflict(ingest, registry);
  // 03.12 (Nila lēmums B): tikai tukšie lauki vai iepriekšējā OneAuto vērtība; komplektāciju papildina.
  const next = applyOneautoToAutoRecords(block, {
    display,
    ingest: { ...ingest, decoderModelConflict: conflict ? oneautoDecoderConflictText(conflict) : "" },
    fillEmptyOnly: true,
    ...(conflict ? { skipVehicleKeys: ["model", "modelSeries"] as const } : {}),
  });
  return conflict ? withoutDecoderModel(next, conflict) : next;
}

/** Konfliktā agrāk no VIN Decoder ierakstītais modelis (tieši tā vērtība) tiek noņemts; admina vērtības paliek. */
function withoutDecoderModel<T extends AutoRecordsOneautoTarget>(block: T, conflict: DecoderModelConflict): T {
  const keys = ["model", "modelSeries"] as const;
  const strip = (vi: OutvinVehicleInfo | undefined): OutvinVehicleInfo | undefined => {
    if (!vi) return vi;
    let out = vi;
    for (const k of keys) {
      const bad = conflict.values[k].trim();
      if (bad && vi[k].trim() === bad) out = { ...out, [k]: "" };
    }
    return out;
  };
  const fp = { ...(block.oneautoIngest?.vehicleFingerprint ?? {}) };
  for (const k of keys) if (fp[k] && fp[k] === conflict.values[k].trim()) delete fp[k];
  return {
    ...block,
    ...(block.outvinReport ? { outvinReport: { ...block.outvinReport, vehicleInfo: strip(block.outvinReport.vehicleInfo)! } } : {}),
    ...(block.outvin ? { outvin: { ...block.outvin, vehicleInfo: strip(block.outvin.vehicleInfo)! } } : {}),
    ...(block.oneautoIngest ? { oneautoIngest: { ...block.oneautoIngest, vehicleFingerprint: fp } } : {}),
  };
}

/** Serveris: ielādes rezultāts -> `auto_records` bloks (tas pats, ko dara `onFetched` pārlūkā). */
export function applyOneautoOutcomeToBlock(
  block: AutoRecordsBlockState,
  outcome: OneautoIngestOutcome,
  registry: readonly RegistryModelCandidate[] = [],
): AutoRecordsBlockState | null {
  if (!outcome.apply) return null;
  return applyOneautoFetchedToAutoRecords(block, outcome.ingest, outcome.display, registry);
}

/** Saglabāto (jau samaksāto) OneAuto rezultātu tehniskie dati - bez servisa vēstures (tā jau ir blokā, tulkota). */
function savedOneautoSpecDisplay(ingest: AutoRecordsOneautoIngest | null | undefined): OneautoDisplaySections | null {
  if (!ingest) return null;
  const payloads: Partial<Record<OneautoProductId, unknown>> = {};
  for (const [id, r] of Object.entries(ingest.results ?? {}) as [OneautoProductId, OneautoResultLike | undefined][]) {
    if (r && oneautoResultTone(r) === "ok" && r.payload != null) payloads[id] = r.payload;
  }
  if (Object.keys(payloads).length === 0) return null;
  const display = buildOneautoDisplay(payloads);
  return { ...display, serviceTimeline: [] };
}

/**
 * 03.12 «Aizpildīt no ielādētā»: transporta informāciju un komplektāciju aizpilda no melnrakstā jau saglabātajiem
 * OneAuto rezultātiem - bez jauna (maksas) pieprasījuma. Tikai tukšie lauki; `null`, ja nav ko aizpildīt.
 */
export function fillAutoRecordsFromSavedOneauto<T extends AutoRecordsOneautoTarget>(
  block: T,
  registry: readonly RegistryModelCandidate[] = [],
): T | null {
  const ingest = block.oneautoIngest;
  const display = savedOneautoSpecDisplay(ingest);
  if (!ingest || !display) return null;
  const next = applyOneautoFetchedToAutoRecords(block, { ...ingest, serviceTimelineOriginal: [] }, display, registry);
  const before = JSON.stringify({ r: block.outvinReport ?? null, a: block.aiContextRaw ?? "" });
  const after = JSON.stringify({ r: next.outvinReport ?? null, a: next.aiContextRaw ?? "" });
  return before === after ? null : next;
}

/** Vai saglabātie OneAuto rezultāti var aizpildīt kādu tukšu transporta lauku vai komplektāciju. */
export function canFillAutoRecordsFromSavedOneauto<T extends AutoRecordsOneautoTarget>(
  block: T,
  registry: readonly RegistryModelCandidate[] = [],
): boolean {
  const next = fillAutoRecordsFromSavedOneauto(block, registry);
  if (!next) return false;
  return JSON.stringify(next.outvinReport ?? null) !== JSON.stringify(block.outvinReport ?? null);
}
