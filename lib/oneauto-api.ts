import "server-only";

import {
  ONEAUTO_PRODUCTS,
  ONEAUTO_SOURCE_TAG,
  buildOneautoDisplay,
  formatOneautoCostEur,
  oneautoChargedCostCents,
  oneautoPayloadIsPending,
  oneautoResultIsNoData,
  type OneautoProductId,
} from "@/lib/oneauto-catalog";
import { oneautoChargedCostEventDrafts } from "@/lib/oneauto-cost-events";
import type { OneautoProductResult } from "@/lib/oneauto-block";
import {
  buildOneautoProductResult,
  oneautoResponseLogSummary,
} from "@/lib/oneauto-product-result";
import {
  mergeVinDecodeFallbackPowertrain,
  oneautoPowertrainFromLocalVin,
  oneautoPowertrainFromVinScanParse,
} from "@/lib/oneauto-vin-fallback";
import { decodeVinLocal, mergeVinDecodeWithVpic } from "@/lib/vin-scan/vin-decode";
import { parseNhtsaDecode } from "@/lib/vin-scan/parse";
import { decodeDealerResponseBytes } from "@/lib/dealer-text-repair";
import { oneautoServiceSchedulePayloadIsEmpty } from "@/lib/oneauto-service-schedule";

const DEFAULT_BASE_URL = "https://api.oneautoapi.com";
const ONEAUTO_QUERY_FETCH_TIMEOUT_MS = 60_000;

function isFetchAbortError(e: unknown): boolean {
  return e instanceof Error && (e.name === "AbortError" || e.name === "TimeoutError");
}

function oneautoQueryFetchSignal(caller?: AbortSignal | null, timeoutMs = ONEAUTO_QUERY_FETCH_TIMEOUT_MS): AbortSignal {
  const timeout = AbortSignal.timeout(timeoutMs);
  if (!caller) return timeout;
  return AbortSignal.any([caller, timeout]);
}

const VIN_DECODER_PRODUCT_IDS: readonly OneautoProductId[] = ["vin_decoder", "oe_vin_lookup"];

export type OneautoApiConfig = {
  apiKey: string;
  baseUrl: string;
};

export function getOneautoApiConfig(): OneautoApiConfig | null {
  const apiKey = process.env.ONEAUTO_API_KEY?.trim() ?? "";
  if (!apiKey) return null;
  const baseUrl = (process.env.ONEAUTO_API_BASE_URL?.trim() || DEFAULT_BASE_URL).replace(/\/$/, "");
  return { apiKey, baseUrl };
}

function logOneautoProduct(vin: string, product: string, status: number, payload: unknown): void {
  console.info("[oneauto]", vin, product, status, oneautoResponseLogSummary(payload));
}

async function fetchVinDecoderFallbackRows(vin: string) {
  const local = decodeVinLocal(vin);
  try {
    const res = await fetch(
      `https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValues/${encodeURIComponent(vin)}?format=json`,
      {
        headers: { accept: "application/json" },
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
      },
    );
    const text = await res.text();
    const vpic = parseNhtsaDecode(res.status, text);
    return oneautoPowertrainFromVinScanParse(mergeVinDecodeWithVpic(local, vpic));
  } catch {
    return oneautoPowertrainFromLocalVin(vin);
  }
}

async function readJson(res: Response): Promise<unknown> {
  const text = decodeDealerResponseBytes(await res.arrayBuffer(), res.headers.get("content-type"));
  if (!text.trim()) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return { raw: text.slice(0, 2000) };
  }
}

const REQUEST_ID_KEYS = ["request_id", "requestId", "job_id", "jobId", "report_id", "reportId", "id"] as const;

export function requestIdFrom(payload: unknown): string {
  const pick = (node: unknown): string => {
    if (!node || typeof node !== "object") return "";
    const o = node as Record<string, unknown>;
    for (const key of REQUEST_ID_KEYS) {
      const v = o[key];
      if (typeof v !== "string") continue;
      const t = v.trim();
      if (!t || /^[A-HJ-NPR-Z0-9]{17}$/i.test(t)) continue;
      return t;
    }
    return "";
  };
  const o = payload && typeof payload === "object" ? (payload as Record<string, unknown>) : null;
  if (!o) return "";
  return (
    pick(o) ||
    pick(o.result) ||
    pick(o.result && typeof o.result === "object" ? (o.result as Record<string, unknown>).vehicle_data : null)
  );
}

function payloadLooksPending(httpStatus: number, payload: unknown): boolean {
  return oneautoPayloadIsPending(httpStatus, payload);
}

async function fetchOneautoQuery(
  config: OneautoApiConfig,
  path: string,
  query: Record<string, string>,
  opts?: { signal?: AbortSignal; timeoutMs?: number },
): Promise<{ ok: boolean; status: number; payload: unknown }> {
  const url = new URL(path.startsWith("http") ? path : `${config.baseUrl}${path}`);
  for (const [k, v] of Object.entries(query)) {
    if (v) url.searchParams.set(k, v);
  }
  try {
    const res = await fetch(url.toString(), {
      method: "GET",
      headers: {
        "x-api-key": config.apiKey,
        Accept: "application/json",
      },
      cache: "no-store",
      signal: oneautoQueryFetchSignal(opts?.signal, opts?.timeoutMs),
    });
    const payload = await readJson(res);
    return { ok: res.ok, status: res.status, payload };
  } catch (e) {
    if (isFetchAbortError(e)) {
      return { ok: false, status: 0, payload: "timeout" };
    }
    throw e;
  }
}

async function fetchOneautoPath(
  config: OneautoApiConfig,
  path: string,
  vin: string,
  opts?: { signal?: AbortSignal; timeoutMs?: number },
): Promise<{ ok: boolean; status: number; payload: unknown }> {
  const basePath = path.split("?")[0] ?? path;
  const query: Record<string, string> = {
    vehicle_identification_number: vin,
  };
  if (path.includes("?")) {
    const existing = new URL(`https://x.invalid${path.startsWith("/") ? path : `/${path}`}`);
    for (const [k, v] of existing.searchParams.entries()) {
      if (k !== "vehicle_identification_number") query[k] = v;
    }
  }
  return fetchOneautoQuery(config, basePath, query, opts);
}

function pollPathFor(path: string, requestId: string): string {
  const clean = path.split("?")[0] ?? path;
  return requestId
    ? `${clean}?request_id=${encodeURIComponent(requestId)}&report_id=${encodeURIComponent(requestId)}`
    : clean;
}

async function fetchWithPoll(
  config: OneautoApiConfig,
  path: string,
  vin: string,
  existingRequestId = "",
  opts?: { signal?: AbortSignal; timeoutMs?: number },
): Promise<{ ok: boolean; status: number; payload: unknown; requestId: string }> {
  // 202 atkārtojums: aptaujā jau esošo pieprasījumu, nevis sūta jaunu bāzes pieprasījumu.
  let last = await fetchOneautoPath(
    config,
    existingRequestId ? pollPathFor(path, existingRequestId) : path,
    vin,
    opts,
  );
  if (!payloadLooksPending(last.status, last.payload)) return { ...last, requestId: existingRequestId };
  const requestId = requestIdFrom(last.payload) || existingRequestId;
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 2000));
    const clean = path.split("?")[0] ?? path;
    const pollPath = requestId
      ? `${clean}?request_id=${encodeURIComponent(requestId)}&report_id=${encodeURIComponent(requestId)}`
      : clean;
    last = await fetchOneautoPath(config, pollPath, vin, opts);
    if (!payloadLooksPending(last.status, last.payload)) return { ...last, requestId };
  }
  return { ...last, requestId };
}

export async function fetchOneautoProducts(opts: {
  vin: string;
  products: readonly OneautoProductId[];
  /** 202 atkārtojumam: iepriekšējā pieprasījuma id pa produktiem. */
  requestIds?: Partial<Record<OneautoProductId, string>>;
  /**
   * Izsauc UZREIZ pēc OneAuto atbildes, pirms izmaksu ieraksta - lai samaksātais rezultāts tiktu
   * saglabāts, pat ja funkcija pēc tam tiek apturēta.
   */
  onResults?: (results: Partial<Record<OneautoProductId, OneautoProductResult>>) => Promise<void>;
  /** Admina manuāls pirkums (dienas brīdinājumam: > 15 manuālu pirkumu dienā). */
  manual?: boolean;
  signal?: AbortSignal;
  timeoutMs?: number;
}): Promise<{
  source: typeof ONEAUTO_SOURCE_TAG;
  vin: string;
  costEur: string;
  costCents: number;
  results: Partial<Record<OneautoProductId, OneautoProductResult>>;
  display: ReturnType<typeof buildOneautoDisplay>;
  /** Pieprasījumu id produktiem, kas palika 202 «apstrādē». */
  pendingRequestIds: Partial<Record<OneautoProductId, string>>;
}> {
  const config = getOneautoApiConfig();
  if (!config) throw new Error("missing_oneauto_credentials");

  const results: Partial<Record<OneautoProductId, OneautoProductResult>> = {};
  const pendingRequestIds: Partial<Record<OneautoProductId, string>> = {};
  const rawForDisplay: Partial<Record<OneautoProductId, unknown>> = {};

  for (const id of opts.products) {
    const product = ONEAUTO_PRODUCTS.find((p) => p.id === id);
    if (!product) continue;
    try {
      const fetchOpts = { signal: opts.signal, timeoutMs: opts.timeoutMs };
      const fetched = await fetchWithPoll(config, product.path, opts.vin, opts.requestIds?.[id] ?? "", fetchOpts);
      logOneautoProduct(opts.vin, id, fetched.status, fetched.payload);
      let classified = buildOneautoProductResult(fetched);
      // «Per Result»: grafiks bez neviena servisa nav rezultāts - nav iekasēts, rāda «nav datu».
      if (id === "oe_service_schedule" && classified.ok && oneautoServiceSchedulePayloadIsEmpty(fetched.payload)) {
        classified = { ...classified, ok: false, error: "no_data" };
      }
      results[id] = classified;
      if (classified.error === "pending" && fetched.requestId) pendingRequestIds[id] = fetched.requestId;
      if (classified.ok) rawForDisplay[id] = fetched.payload;
    } catch (e) {
      logOneautoProduct(opts.vin, id, 0, e instanceof Error ? e.message : "network_error");
      results[id] = {
        ok: false,
        error: e instanceof Error ? e.message.slice(0, 240) : "network_error",
        payload: null,
      };
    }
  }

  let display = buildOneautoDisplay(rawForDisplay);
  const decoderIds = VIN_DECODER_PRODUCT_IDS.filter((id) => results[id] != null);
  const noDataDecoders = decoderIds.filter((id) => oneautoResultIsNoData(results[id]!));
  const anyDecoderOk = decoderIds.some((id) => results[id]?.ok === true);
  if (noDataDecoders.length > 0 && !anyDecoderOk) {
    const fallbackRows = await fetchVinDecoderFallbackRows(opts.vin);
    if (fallbackRows.length > 0) {
      for (const id of noDataDecoders) results[id] = { ...results[id]!, fallback: "vin_scan" };
      display = {
        ...display,
        powertrain: mergeVinDecodeFallbackPowertrain(display.powertrain, fallbackRows),
      };
    }
  }

  const costCents = oneautoChargedCostCents(opts.products, results);
  if (opts.onResults) {
    // Samaksātais rezultāts vispirms (darba ierakstā), izmaksu uzskaite pēc tam.
    try {
      await opts.onResults(results);
    } catch (err) {
      console.error("[oneauto] onResults failed", err);
    }
  }
  await persistOneautoChargedCosts(opts.vin, opts.products, results);
  await recordOneautoSpendSafe(costCents, Boolean(opts.manual));
  return {
    source: ONEAUTO_SOURCE_TAG,
    vin: opts.vin,
    costEur: formatOneautoCostEur(costCents),
    costCents,
    results,
    display,
    pendingRequestIds,
  };
}

/** Dienas tēriņa uzraudzība - tikai brīdinājums, kļūda neko neaptur. */
async function recordOneautoSpendSafe(costCents: number, manual: boolean): Promise<void> {
  if (!(costCents > 0)) return;
  try {
    const { recordOneautoDailySpend } = await import("@/lib/oneauto-daily-spend-store");
    await recordOneautoDailySpend({ costCents, manual });
  } catch (err) {
    console.error("[oneauto] daily spend record failed", err instanceof Error ? err.message : "unknown");
  }
}

async function persistOneautoChargedCosts(
  vin: string,
  products: readonly OneautoProductId[],
  results: Partial<Record<OneautoProductId, OneautoProductResult>>,
): Promise<void> {
  try {
    const { persistPaidSourceCostAsync } = await import("@/lib/admin-costs-persist");
    const { adminCostsEurToUsd } = await import("@/lib/admin-costs-live");
    // Pa vienam (ne paralēli), lai viena mēneša Blob dokumentā nerastos CAS konflikti.
    for (const row of oneautoChargedCostEventDrafts({
      vin,
      products,
      results,
      eurToUsd: adminCostsEurToUsd(),
    })) {
      await persistPaidSourceCostAsync({
        source: "oneauto",
        sku: row.sku,
        units: row.units,
        usd: row.usd,
        ref: row.ref,
      });
    }
  } catch (err) {
    console.error("[oneauto] cost persist failed", err);
  }
}

export async function fetchOneautoVinPath(
  path: string,
  vin: string,
  opts?: { signal?: AbortSignal; timeoutMs?: number },
): Promise<{ ok: boolean; status: number; payload: unknown }> {
  const config = getOneautoApiConfig();
  if (!config) throw new Error("missing_oneauto_credentials");
  const polled = await fetchWithPoll(config, path, vin, "", opts);
  return { ok: polled.ok, status: polled.status, payload: polled.payload };
}
