/**
 * ASV (VIN Audit caur One Auto) manuālā ielāde (kodols): to pašu izsauc admin maršruts un fona darbs
 * `asv_ingest`. Atgriež HTTP statusu + ķermeni tieši tādu kā līdz šim maršruts.
 */
import "server-only";

import { fetchAsvProducts } from "@/lib/asv-oneauto-api";
import type { AsvProductId } from "@/lib/asv-catalog";
import type { AsvBlockState } from "@/lib/asv-report";
import { getOneautoApiConfig } from "@/lib/oneauto-api";
import { oneautoBlockedCountryForSession } from "@/lib/oneauto-region-server";
import { ONEAUTO_REGION_BLOCKED_ERROR } from "@/lib/oneauto-region";

export async function runAsvManualIngest(args: {
  vin: string;
  products: AsvProductId[];
  sessionId?: string;
  reportId?: string;
  prev: AsvBlockState;
}): Promise<{ status: number; body: Record<string, unknown> }> {
  const { vin, products, sessionId, prev } = args;
  if (!getOneautoApiConfig()) return { status: 503, body: { error: "missing_oneauto_credentials" } };
  // OneAuto licences 9. p.: RU/BY klientiem OneAuto netiek izsaukts (Nils 02.12.2026).
  const blockedCountry = await oneautoBlockedCountryForSession(sessionId);
  if (blockedCountry) return { status: 451, body: { error: ONEAUTO_REGION_BLOCKED_ERROR, country: blockedCountry } };

  try {
    const fetched = await fetchAsvProducts({ vin, products, sessionId, reportId: args.reportId || undefined, prev });
    const allFailed = products.every((id) => fetched.results[id]?.ok === false && fetched.results[id]?.error !== "no_data");
    const failCodes = products.map((id) => fetched.results[id]?.error ?? "upstream_error");
    const allPending = failCodes.every((c) => c === "pending");
    const balanceFail = failCodes.includes("insufficient_balance");
    if (allFailed && balanceFail) return { status: 402, body: { error: "insufficient_balance", ...fetched } };
    if (allFailed && allPending) return { status: 202, body: { error: "pending", ...fetched } };
    if (allFailed && failCodes.every((c) => c === "service_not_enabled")) return { status: 403, body: { error: "service_not_enabled", ...fetched } };
    if (allFailed && failCodes.every((c) => c === "api_unavailable")) return { status: 502, body: { error: "api_unavailable", ...fetched } };
    if (allFailed) return { status: 502, body: { error: "upstream_error", ...fetched } };
    return { status: 200, body: { ok: true, ...fetched } };
  } catch (e) {
    const msg = e instanceof Error ? e.message : "unknown";
    if (msg === "missing_oneauto_credentials") return { status: 503, body: { error: "missing_oneauto_credentials" } };
    console.error("[admin/sources/asv]", msg);
    return { status: 502, body: { error: "upstream_error", detail: msg } };
  }
}
