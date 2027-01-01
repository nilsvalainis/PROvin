import "server-only";

/**
 * Google (precīzs VIN) zonde: viens GET uz releju (relay/provin-google-vin). Bez atkārtojumiem (katrs izsaukums var
 * iztērēt 1 no 2400 Serper meklējumiem; kešs 30 d ir relejā).
 *
 * NAV reģistrēta `runVinScan` ceļā: to palaiž TIKAI admina `/api/admin/vin-scan` (sk. `runGoogleVinSource`).
 * Publiskā VIN pārbaude, B2B, ātrie vērtējumi, canary un cron to nekad nesauc.
 */
import {
  GOOGLE_VIN_FAILED_SUMMARY,
  GOOGLE_VIN_NOT_CONFIGURED_SUMMARY,
  GOOGLE_VIN_SOURCE_ID,
  googleVinParseFromRelay,
  parseGoogleVinStatus,
  readGoogleVinRelayConfig,
  type GoogleVinStatus,
} from "@/lib/vin-scan/google-vin";
import { isValidVin, normalizeVin } from "@/lib/order-field-validation";
import { emptyVinScanPlates } from "@/lib/vin-scan/plates";
import { buildVinScanIndicator, type VinScanContext, type VinScanIndicator } from "@/lib/vin-scan/types";

const TIMEOUT_MS = 30_000;

type FetchLike = (url: string, init: { headers: Record<string, string>; signal: AbortSignal; redirect: "error"; cache: "no-store" }) => Promise<{
  ok: boolean;
  status: number;
  json: () => Promise<unknown>;
}>;

export type GoogleVinDeps = {
  env?: Record<string, string | undefined>;
  fetchImpl?: FetchLike;
};

function row(vin: string, parsed: Parameters<typeof buildVinScanIndicator>[2]): VinScanIndicator {
  return buildVinScanIndicator(GOOGLE_VIN_SOURCE_ID, vin, parsed, emptyVinScanPlates());
}

export async function probeGoogleVin(ctx: VinScanContext, deps: GoogleVinDeps = {}): Promise<VinScanIndicator> {
  const vin = normalizeVin(ctx.vin);
  if (!isValidVin(vin)) return row(ctx.vin, { status: "needs_input", summary: "vajag VIN" });
  const cfg = readGoogleVinRelayConfig(deps.env ?? process.env);
  if (!cfg) return row(vin, { status: "config_missing", summary: GOOGLE_VIN_NOT_CONFIGURED_SUMMARY });
  const doFetch = (deps.fetchImpl ?? (fetch as unknown as FetchLike));
  try {
    const res = await doFetch(`${cfg.baseUrl}/search?vin=${encodeURIComponent(vin)}`, {
      headers: { Authorization: `Bearer ${cfg.token}` },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      redirect: "error",
      cache: "no-store",
    });
    // Relejs limitu atgriež kā 200 ar ok:false; 401/5xx ir kļūda (ne limits).
    if (!res.ok) return row(vin, { status: "unknown", summary: GOOGLE_VIN_FAILED_SUMMARY });
    return row(vin, googleVinParseFromRelay(vin, await res.json().catch(() => null)));
  } catch {
    return row(vin, { status: "unknown", summary: GOOGLE_VIN_FAILED_SUMMARY });
  }
}

/** Admina maršruta ieejas punkts (viens VIN, viens izsaukums). */
export async function runGoogleVinSource(vinRaw: string, deps: GoogleVinDeps = {}): Promise<VinScanIndicator> {
  return probeGoogleVin({ vin: vinRaw, plates: emptyVinScanPlates(), listingUrl: "" }, deps);
}

/** Skaitītājs «Google: N no 2400» (tikai lasa relejā, Serper netiek saukts). null - nav pieslēgts vai kļūda. */
export async function fetchGoogleVinStatus(deps: GoogleVinDeps = {}): Promise<GoogleVinStatus | null> {
  const cfg = readGoogleVinRelayConfig(deps.env ?? process.env);
  if (!cfg) return null;
  const doFetch = (deps.fetchImpl ?? (fetch as unknown as FetchLike));
  try {
    const res = await doFetch(`${cfg.baseUrl}/status`, {
      headers: { Authorization: `Bearer ${cfg.token}` },
      signal: AbortSignal.timeout(5_000),
      redirect: "error",
      cache: "no-store",
    });
    if (!res.ok) return null;
    return parseGoogleVinStatus(await res.json().catch(() => null));
  } catch {
    return null;
  }
}

