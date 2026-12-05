import { NextResponse } from "next/server";
import { getCheckoutSessionDetail } from "@/lib/admin-orders";
import { getClientIpFromRequest } from "@/lib/client-ip";
import { checkRateLimit } from "@/lib/rate-limit";
import { isOfferExpired, isUpsellToken } from "@/lib/order-upsell";
import { createOrderUpsellCheckoutSession } from "@/lib/order-upsell-checkout";
import { dealerDataUnavailableForVin } from "@/lib/dealer-data-availability";
import { dealerConsentStripeMetadata, isDealerConsentGiven } from "@/lib/dealer-data-consent";
import { readUpsellByToken } from "@/lib/order-upsell-store";
import { normalizeUpsellLang } from "@/lib/order-upsell-i18n";
import type { ClientReportLang } from "@/lib/client-report-i18n";
import { createMetaEventId } from "@/lib/meta-pixel";
import {
  checkoutMetaClientFields,
  notifyMetaInitiateCheckout,
  resolveInitiateCheckoutValueEur,
  stripeMetaCapiMetadataFromRequest,
} from "@/lib/meta-capi";
import { runInServerlessAfter } from "@/lib/serverless-run-after";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_PER_WINDOW = 20;
const WINDOW_MS = 10 * 60 * 1000;

async function startUpsellCheckout(
  req: Request,
  token: string,
  lang: ClientReportLang = "lv",
  dealerConsent = false,
): Promise<NextResponse> {
  if (!isUpsellToken(token)) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const found = await readUpsellByToken(token);
  if (found.state === "missing") return NextResponse.json({ error: "not_found" }, { status: 404 });
  if (found.state === "replaced") return NextResponse.json({ error: "replaced" }, { status: 410 });
  if (found.offer.status === "paid" || found.offer.status === "manual") {
    return NextResponse.json({ error: "already_paid" }, { status: 409 });
  }
  if (isOfferExpired(found.offer.expiresAt)) {
    return NextResponse.json({ error: "expired" }, { status: 410 });
  }

  const parent = await getCheckoutSessionDetail(found.parentSessionId);
  if (!parent) return NextResponse.json({ error: "not_found" }, { status: 404 });
  const email = (parent.customerEmail ?? parent.customerDetailsEmail ?? "").trim();
  if (!email) return NextResponse.json({ error: "missing_email" }, { status: 400 });
  /** Nils 02.12: dīlera datus Volvo u.c. pašlaik nepārdod. */
  if (found.offer.kind === "mini_to_dealer" && dealerDataUnavailableForVin(parent.vin)) {
    return NextResponse.json({ error: "dealer_unavailable_make" }, { status: 409 });
  }
  /** Nils 02.12 («A»): MINI -> dīlera dati tikai ar klienta piekrišanu (ķeksis lapā). */
  const dealerAddon = found.offer.kind === "mini_to_dealer";
  if (dealerAddon && !dealerConsent) {
    return NextResponse.json({ error: "dealer_consent_required" }, { status: 400 });
  }

  try {
    const created = await createOrderUpsellCheckoutSession({
      kind: found.offer.kind,
      chargeCents: found.offer.chargeCents,
      parentSessionId: found.parentSessionId,
      token,
      targetLine: found.offer.targetLine,
      vin: parent.vin,
      phone: parent.phone,
      email,
      trackingMetadata: {
        ...stripeMetaCapiMetadataFromRequest(req),
        ...(dealerAddon ? dealerConsentStripeMetadata() : {}),
      },
      lang,
    });
    const eventId = createMetaEventId();
    const value = resolveInitiateCheckoutValueEur(created.amountTotal, found.offer.chargeCents);
    runInServerlessAfter(
      () => notifyMetaInitiateCheckout({ req, eventId, value, email, phone: parent.phone }),
      "[checkout/upsell] meta initiate failed",
    );
    return NextResponse.json({ url: created.url, ...checkoutMetaClientFields(eventId, value) });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (msg.includes("STRIPE_SECRET_KEY")) {
      return NextResponse.json({ error: "stripe_config" }, { status: 500 });
    }
    console.error("[checkout/upsell]", e);
    return NextResponse.json({ error: "session_failed" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const ip = getClientIpFromRequest(req);
  const limit = await checkRateLimit(`upsell:${ip}`, MAX_PER_WINDOW, WINDOW_MS);
  if (!limit.ok) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }

  let token = "";
  let lang: ClientReportLang = "lv";
  let dealerConsent = false;
  try {
    const body = (await req.json()) as { token?: unknown; lang?: unknown; dealerConsent?: unknown };
    dealerConsent = isDealerConsentGiven(body.dealerConsent);
    token = typeof body.token === "string" ? body.token.trim() : "";
    /** Lapas valoda (/{lang}/papildinajums) - Stripe un atgriešanās lapa tajā pašā valodā. */
    lang = normalizeUpsellLang(body.lang);
  } catch {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }
  return startUpsellCheckout(req, token, lang, dealerConsent);
}
