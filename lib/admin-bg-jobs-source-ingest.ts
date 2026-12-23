/**
 * Fona darbu veidi «avota ielāde» (Nils 02.12): OneAuto, ASV (VIN Audit), Speckr.
 * Serveris pats nopērk/ielasa un ieraksta rezultātu pasūtījuma melnrakstā - admins drīkst pārslēgt lapu.
 *
 * MAKSAS DROŠĪBA:
 * - maksas izsaukums ir tikai neatgriezeniskajā daļā (`commit`) - NEKAD netiek atkārtots automātiski;
 * - viens aktīvs darbs katram veidam pasūtījumā (otrs klikšķis / cita cilne -> tas pats darbs);
 * - tas pats VIN + produkti nesen jau ielasīts (24 h) -> vajag apstiprinājumu (`allowRepeat`);
 * - serveris pārtrūka maksas laikā / neparedzēta kļūda -> «nav zināms, vai nopirkts» - atkārtot tikai ar apstiprinājumu;
 * - rezultāti bez maksas (OEM vēl apstrādā, nav datu, nav atlikuma) neskaitās dublikāts (`repeatFree`).
 *
 * Tīrs fails (bez servera atkarībām) - lieto arī pārlūks.
 */

import { parseAsvProductIds, type AsvProductId } from "@/lib/asv-catalog";
import { parseOneautoProductIds, type OneautoProductId } from "@/lib/oneauto-products";
import { isValidVin, normalizeVin } from "@/lib/order-field-validation";

export const ONEAUTO_INGEST_JOB_TYPE = "oneauto_ingest";
export const ASV_INGEST_JOB_TYPE = "asv_ingest";
export const SPECKR_INGEST_JOB_TYPE = "speckr_ingest";

export const SOURCE_INGEST_JOB_TYPES = [ONEAUTO_INGEST_JOB_TYPE, ASV_INGEST_JOB_TYPE, SPECKR_INGEST_JOB_TYPE] as const;
export type SourceIngestJobType = (typeof SOURCE_INGEST_JOB_TYPES)[number];

export function isSourceIngestJobType(t: string): t is SourceIngestJobType {
  return (SOURCE_INGEST_JOB_TYPES as readonly string[]).includes(t);
}

/** Avota nosaukums paziņojumā («OneAuto: dati ielasīti»). */
export const SOURCE_INGEST_LABEL: Record<SourceIngestJobType, string> = {
  oneauto_ingest: "OneAuto",
  asv_ingest: "ASV (VIN Audit)",
  speckr_ingest: "Speckr",
};

/** Maksas ielādei dublikāta logs garāks nekā e-pastam: tas pats VIN + produkti 24 h laikā - tikai ar apstiprinājumu. */
export const SOURCE_INGEST_DUPLICATE_WINDOW_MS = 24 * 60 * 60_000;

export type OneautoIngestJobInput = { vin: string; products: OneautoProductId[]; vinOverride: string };
export type AsvIngestJobInput = { vin: string; products: AsvProductId[]; reportId: string };
export type SpeckrIngestJobInput = { vin: string };

export type SourceIngestJobInput = OneautoIngestJobInput | AsvIngestJobInput | SpeckrIngestJobInput;

/** Darba rezultāts (paziņojumam un joslai pasūtījumā). */
export type SourceIngestJobResult = {
  title: string;
  detail?: string;
  /** Avota kļūdas kods (josla to pārtulko kā līdz šim), `null` - viss kārtībā. */
  errorCode: string | null;
  /** Melnrakstā ierakstīts - atvērtā lapa ielādē servera versiju. */
  draftUpdated: boolean;
  /** Kuri bloki ierakstīti (atvērtajā lapā tie ņemti no servera). */
  draftBlocks?: string[];
  /** Dati saņemti, bet melnrakstā neieraksta (ļoti reti) - nekas nav pazudis avota kešā/žurnālā. */
  draftError?: string;
  /** Nekas nav iekasēts - atkārtošana nav dublikāts. */
  repeatFree?: boolean;
};

function str(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

export function parseSourceIngestJobInput(
  type: SourceIngestJobType,
  raw: unknown,
): { ok: true; input: SourceIngestJobInput } | { ok: false; error: string } {
  if (!raw || typeof raw !== "object") return { ok: false, error: "invalid_input" };
  const r = raw as Record<string, unknown>;
  const vin = normalizeVin(str(r.vin));
  if (!isValidVin(vin)) return { ok: false, error: "invalid_vin" };
  if (type === ONEAUTO_INGEST_JOB_TYPE) {
    const products = parseOneautoProductIds(r.products);
    if (products.length === 0) return { ok: false, error: "no_products_selected" };
    return { ok: true, input: { vin, products, vinOverride: normalizeVin(str(r.vinOverride)).slice(0, 17) } };
  }
  if (type === ASV_INGEST_JOB_TYPE) {
    const products = parseAsvProductIds(r.products);
    if (products.length === 0) return { ok: false, error: "no_products_selected" };
    return { ok: true, input: { vin, products, reportId: str(r.reportId).slice(0, 80) } };
  }
  return { ok: true, input: { vin } };
}

/** Idempotences atslēga: veids + VIN + produkti (secība nav svarīga). */
export function sourceIngestContentKey(type: SourceIngestJobType, input: SourceIngestJobInput): string {
  const products = "products" in input ? [...input.products].sort().join(",") : "";
  return `${type}|${input.vin}|${products}`.slice(0, 200);
}

export function sourceIngestDoneTitle(type: SourceIngestJobType, errorCode: string | null, applied: boolean): string {
  const src = SOURCE_INGEST_LABEL[type];
  if (!errorCode) return applied ? `${src}: dati ielasīti` : `${src}: nav datu`;
  switch (errorCode) {
    case "pending":
      return `${src}: vēl apstrādā - mēģini vēlāk`;
    case "no_data":
      return `${src}: nav datu`;
    case "insufficient_balance":
    case "insufficient_credits":
      return `${src}: nepietiek atlikuma`;
    default:
      return applied ? `${src}: ielasīts daļēji` : `${src}: nav ielasīts`;
  }
}
