/**
 * OneAutoAPI manuālā ielāde (kodols): to pašu izsauc admin maršruts un fona darbs `oneauto_ingest`.
 * Atgriež HTTP statusu + ķermeni tieši tādu kā līdz šim maršruts.
 */
import "server-only";

import { translateOneautoWorksOnIngest } from "@/lib/admin-ai-oneauto-translate";
import { fetchOneautoProducts, getOneautoApiConfig } from "@/lib/oneauto-api";
import type { OneautoProductId } from "@/lib/oneauto-catalog";
import { recordManualOneautoPurchase } from "@/lib/oneauto-manual-purchase";
import { oneautoBlockedCountryForSession } from "@/lib/oneauto-region-server";
import { ONEAUTO_REGION_BLOCKED_ERROR } from "@/lib/oneauto-region";

export type OneautoManualIngestOutcome = { status: number; body: Record<string, unknown> };

export async function runOneautoManualIngest(args: {
  vin: string;
  products: OneautoProductId[];
  sessionId: string;
}): Promise<OneautoManualIngestOutcome> {
  const { vin, products, sessionId } = args;
  if (!getOneautoApiConfig()) return { status: 503, body: { error: "missing_oneauto_credentials" } };
  // OneAuto licences 9. p.: RU/BY klientiem OneAuto netiek izsaukts (Nils 02.12.2026).
  const blockedCountry = await oneautoBlockedCountryForSession(sessionId);
  if (blockedCountry) return { status: 451, body: { error: ONEAUTO_REGION_BLOCKED_ERROR, country: blockedCountry } };

  try {
    const fetched = await fetchOneautoProducts({
      vin,
      products,
      manual: true,
      // Uzreiz serverī (pirms izmaksu ieraksta): dati nepazūd, ja lapu aizver pirms melnraksta saglabāšanas.
      onResults: sessionId ? (results) => recordManualOneautoPurchase({ sessionId, vin, results }) : undefined,
    });
    const allFailed = products.every(
      (id) => fetched.results[id]?.ok === false && fetched.results[id]?.error !== "no_data",
    );
    const allPending = products.every((id) => fetched.results[id]?.error === "pending");
    const balanceFail = Object.values(fetched.results).some((r) => r?.error === "insufficient_balance");
    if (allFailed && balanceFail) return { status: 402, body: { error: "insufficient_balance", ...fetched } };
    if (allFailed && allPending) return { status: 202, body: { error: "pending", ...fetched } };
    if (allFailed) return { status: 502, body: { error: "upstream_error", ...fetched } };
    const display = await translateOneautoWorksOnIngest(fetched.display);
    return { status: 200, body: { ok: true, ...fetched, display, displayOriginal: fetched.display } };
  } catch (e) {
    const msg = e instanceof Error ? e.message : "unknown";
    if (msg === "missing_oneauto_credentials") return { status: 503, body: { error: "missing_oneauto_credentials" } };
    console.error("[admin/sources/oneautoapi]", msg);
    return { status: 502, body: { error: "upstream_error", detail: msg } };
  }
}
