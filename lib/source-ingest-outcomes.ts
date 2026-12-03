/**
 * ASV un Speckr ielādes atbilde -> «ko ierakstīt blokā» - tīra, kopīga pārlūkam (vecais ceļš) un serverim
 * (fona darbi), lai abos ceļos melnrakstā nonāk tas pats, kas līdz šim.
 */

import type { AsvProductId } from "@/lib/asv-catalog";
import type { AsvBlockState } from "@/lib/asv-report";
import type { SpeckrOrderSnapshot } from "@/lib/speckr-order";

export type AsvIngestResponseBody = {
  error?: string;
  block?: AsvBlockState;
  costUsd?: string;
  results?: Partial<Record<AsvProductId, { ok?: boolean; error?: string }>>;
};

/** Tā pati loģika kā līdz šim `AdminAsvIngestBar.fetchData`. */
export function asvIngestOutcome(args: {
  status: number;
  body: AsvIngestResponseBody;
  products: AsvProductId[];
}): { apply: false; errorCode: string } | { apply: true; errorCode: null; block: AsvBlockState } {
  const { status, body, products } = args;
  const results = body.results;
  if (status < 200 || status >= 300) {
    const allNoData = Boolean(results) && products.length > 0 && products.every((id) => results?.[id]?.error === "no_data");
    return { apply: false, errorCode: allNoData ? "no_data" : body.error ?? "upstream_error" };
  }
  if (body.error === "pending" || status === 202) return { apply: false, errorCode: "pending" };
  const allNoData =
    Boolean(results) && products.length > 0 && products.every((id) => results?.[id]?.ok === false && results?.[id]?.error === "no_data");
  if (allNoData) return { apply: false, errorCode: "no_data" };
  if (!body.block) return { apply: false, errorCode: "upstream_error" };
  return { apply: true, errorCode: null, block: body.block };
}

/** ASV bloks pēc ielādes: jaunie dati, admina komentāri paliek (kā `onFetched` pārlūkā). */
export function asvBlockAfterIngest(current: AsvBlockState, fetched: AsvBlockState): AsvBlockState {
  return { ...fetched, comments: current.comments };
}

export type SpeckrIngestResponseBody = {
  ok?: boolean;
  error?: string;
  fetchedAt?: string;
  result?: SpeckrOrderSnapshot["result"];
};

/** Tā pati loģika kā līdz šim `AdminSpeckrCompactBar.load`. */
export function speckrIngestOutcome(args: {
  status: number;
  body: SpeckrIngestResponseBody;
  vin: string;
}): { errorCode: string | null; snapshot: SpeckrOrderSnapshot | null } {
  const { status, body, vin } = args;
  const snap = body.result && body.fetchedAt ? { vin, fetchedAt: body.fetchedAt, result: body.result } : null;
  if (status < 200 || status >= 300) return { errorCode: body.error ?? "upstream_error", snapshot: snap };
  if (!snap) return { errorCode: "upstream_error", snapshot: null };
  return { errorCode: null, snapshot: snap };
}
