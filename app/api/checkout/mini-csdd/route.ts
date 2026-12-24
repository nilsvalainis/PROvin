import { NextResponse } from "next/server";

import { getClientIpFromRequest } from "@/lib/client-ip";
import { CHECKOUT_CSDD_UNKNOWN, checkoutCsddFromLookup, type CheckoutCsddInfo } from "@/lib/checkout-vin-notice";
import { fetchCsddTechDataCounted } from "@/lib/csdd-tech-data-counted";
import {
  MINI_CSDD_LOOKUP_TIMEOUT_MS,
  miniCsddModalVariantFromLookup,
  type MiniCsddModalVariant,
} from "@/lib/mini-csdd-eligibility";
import { isValidVinOrPlate, normalizeVin } from "@/lib/order-field-validation";
import { checkRateLimit } from "@/lib/rate-limit";
import { csddUsage } from "@/lib/vin-check-stats-store";
import { CSDD_MONTH_DECODER_STOP } from "@/lib/vin-dekoders-plate";

export const runtime = "nodejs";
export const maxDuration = 10;

const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 40;
/** Viens CSDD pieprasījums uz VIN 6 h laikā (instances atmiņā): mazāk ārējo izsaukumu un ļaunprātības. */
const VARIANT_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const VARIANT_CACHE_MAX = 500;
type Answer = { variant: MiniCsddModalVariant; csdd: CheckoutCsddInfo };
const answerCache = new Map<string, Answer & { at: number }>();

function cachedAnswer(vin: string): Answer | null {
  const hit = answerCache.get(vin);
  if (!hit) return null;
  if (Date.now() - hit.at > VARIANT_CACHE_TTL_MS) {
    answerCache.delete(vin);
    return null;
  }
  return { variant: hit.variant, csdd: hit.csdd };
}

function rememberAnswer(vin: string, answer: Answer): void {
  if (answerCache.size >= VARIANT_CACHE_MAX) {
    const oldest = answerCache.keys().next().value;
    if (oldest !== undefined) answerCache.delete(oldest);
  }
  answerCache.set(vin, { ...answer, at: Date.now() });
}

function normal(): NextResponse {
  const body: Answer = { variant: "normal", csdd: CHECKOUT_CSDD_UNKNOWN };
  return NextResponse.json(body);
}

/**
 * MINI loga variants + CSDD apstiprinājums (marka, modelis) pasūtījuma laukam. `hint: true` - fona pieprasījums, kamēr
 * klients pilda formu: to aptur tie paši CSDD mēneša griesti, kas VIN dekoderam, lai pietiktu apmaksātiem pasūtījumiem.
 */
export async function POST(req: Request) {
  const ip = getClientIpFromRequest(req);
  const rl = await checkRateLimit(`mini-csdd:${ip}`, MAX_PER_WINDOW, WINDOW_MS);
  if (!rl.ok) return normal();

  let raw: { vin?: unknown; hint?: unknown };
  try {
    raw = (await req.json()) as { vin?: unknown; hint?: unknown };
  } catch {
    return normal();
  }

  const vin = typeof raw.vin === "string" ? normalizeVin(raw.vin) : "";
  if (!vin || !isValidVinOrPlate(vin)) return normal();

  const cached = cachedAnswer(vin);
  if (cached) return NextResponse.json(cached);

  try {
    if (raw.hint === true && (await csddUsage()).monthTotal >= CSDD_MONTH_DECODER_STOP) return normal();
    const result = await fetchCsddTechDataCounted(vin, "checkout", { timeoutMs: MINI_CSDD_LOOKUP_TIMEOUT_MS });
    const answer: Answer = { variant: miniCsddModalVariantFromLookup(result), csdd: checkoutCsddFromLookup(result) };
    // Īslaicīgu kļūdu (taimauts, CSDD nav pieejams) nekešo.
    if (answer.csdd.status !== "unknown") rememberAnswer(vin, answer);
    return NextResponse.json(answer);
  } catch {
    return normal();
  }
}
