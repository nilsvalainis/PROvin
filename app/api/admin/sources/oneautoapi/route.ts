/**
 * OneAutoAPI avota ielāde (admin).
 * Servera env: `ONEAUTO_API_KEY` (obligāts), `ONEAUTO_API_BASE_URL`
 * (noklusējums `https://api.oneautoapi.com`). Atslēga paliek tikai serverī.
 */
import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { translateOneautoWorksOnIngest } from "@/lib/admin-ai-oneauto-translate";
import { fetchOneautoProducts, getOneautoApiConfig } from "@/lib/oneauto-api";
import { parseOneautoProductIds } from "@/lib/oneauto-catalog";
import { recordManualOneautoPurchase } from "@/lib/oneauto-manual-purchase";
import { isValidVin, normalizeVin } from "@/lib/order-field-validation";
import { oneautoBlockedCountryForSession } from "@/lib/oneauto-region-server";
import { ONEAUTO_REGION_BLOCKED_ERROR } from "@/lib/oneauto-region";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 120;

export async function POST(req: Request) {
  if (!(await getAdminSession())) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (!getOneautoApiConfig()) {
    return NextResponse.json({ error: "missing_oneauto_credentials" }, { status: 503 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  const o = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const vin = normalizeVin(String(o.vin ?? ""));
  if (!isValidVin(vin)) {
    return NextResponse.json({ error: "invalid_vin" }, { status: 400 });
  }
  const products = parseOneautoProductIds(o.products);
  if (products.length === 0) {
    return NextResponse.json({ error: "no_products_selected" }, { status: 400 });
  }

  // Nila lēmums 20.11: manuālā poga vienmēr ielasa uzreiz no OneAuto (atkārtota tā paša VIN
  // OE vēsture netiek iekasēta). Pirkums tiek saglabāts serverī uzreiz un sapludināts ar
  // automātikas rezultātiem (ne pārrakstīts).
  const sessionId = typeof o.sessionId === "string" ? o.sessionId.trim() : "";
  const toFetch = products;
  // OneAuto licences 9. p.: RU/BY klientiem OneAuto netiek izsaukts (Nils 02.12.2026).
  const blockedCountry = await oneautoBlockedCountryForSession(sessionId);
  if (blockedCountry) {
    return NextResponse.json({ error: ONEAUTO_REGION_BLOCKED_ERROR, country: blockedCountry }, { status: 451 });
  }

  try {
    const fetched = await fetchOneautoProducts({
      vin,
      products: toFetch,
      manual: true,
      // Uzreiz serverī (pirms izmaksu ieraksta): dati nepazūd, ja lapu aizver pirms melnraksta saglabāšanas.
      onResults: sessionId
        ? (results) => recordManualOneautoPurchase({ sessionId, vin, results })
        : undefined,
    });
    const allFailed = toFetch.every(
      (id) => fetched.results[id]?.ok === false && fetched.results[id]?.error !== "no_data",
    );
    const allPending = toFetch.every((id) => fetched.results[id]?.error === "pending");
    const balanceFail = Object.values(fetched.results).some((r) => r?.error === "insufficient_balance");
    if (allFailed && balanceFail) {
      return NextResponse.json({ error: "insufficient_balance", ...fetched }, { status: 402 });
    }
    if (allFailed && allPending) {
      return NextResponse.json({ error: "pending", ...fetched }, { status: 202 });
    }
    if (allFailed) {
      return NextResponse.json({ error: "upstream_error", ...fetched }, { status: 502 });
    }
    const display = await translateOneautoWorksOnIngest(fetched.display);
    return NextResponse.json({
      ok: true,
      ...fetched,
      display,
      displayOriginal: fetched.display,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "unknown";
    if (msg === "missing_oneauto_credentials") {
      return NextResponse.json({ error: "missing_oneauto_credentials" }, { status: 503 });
    }
    console.error("[admin/sources/oneautoapi]", msg);
    return NextResponse.json({ error: "upstream_error", detail: msg }, { status: 502 });
  }
}
