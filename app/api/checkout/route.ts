import { NextResponse } from "next/server";
import { getStripe } from "@/lib/stripe";
import { getOrderCopy } from "@/lib/checkout-copy";
import { homePath } from "@/lib/paths";
import { routing } from "@/i18n/routing";
import {
  canonicalizeListingUrl,
  clipOrderEmail,
  clipOrderListingUrl,
  clipOrderPhone,
  getOrderContactFieldErrors,
  isPlausibleListingUrl,
  normalizeVin,
  vinOrPlateErrorMessage,
} from "@/lib/order-field-validation";
import { publicJsonObject, readPublicJsonBody } from "@/lib/public-api-input";
import { getClientIpFromRequest } from "@/lib/client-ip";
import { checkRateLimit } from "@/lib/rate-limit";
import { getPublicSiteOrigin } from "@/lib/site-url";
import { ORDER_SECTION_ID } from "@/lib/order-section";
import { invoiceBuyerMetadataFromUnknown } from "@/lib/invoice-buyer";
import { stripeAttributionMetadataFromRequest } from "@/lib/ad-attribution";
import { ATTR_COOKIE_NAME } from "@/lib/cookie-consent";
import { checkoutIpCountryMetadata } from "@/lib/client-lang-detect";
import { mergeStripeCheckoutMetadata } from "@/lib/stripe-checkout-metadata";
import { createMetaEventId } from "@/lib/meta-pixel";
import {
  checkoutMetaClientFields,
  notifyMetaInitiateCheckout,
  resolveInitiateCheckoutValueEur,
  stripeMetaCapiMetadataFromRequest,
} from "@/lib/meta-capi";
import {
  getCheckoutIntakeCustomFields,
  getCheckoutTaxIdCollection,
  stripeCheckoutLocale,
} from "@/lib/stripe-session";

export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json(
    { error: "Izmanto POST ar JSON (pasūtījuma lauki)." },
    { status: 405, headers: { Allow: "POST" } },
  );
}

const CHECKOUT_MAX_PER_WINDOW = 40;
const CHECKOUT_WINDOW_MS = 10 * 60 * 1000;

const NOTES_MAX = 500;
const NAME_MAX = 120;

/** Legacy `/api/checkout` — PROVIN AUDITS (99,99 €). MINI/AUDITS homepage checkout: `/api/checkout/test-pricing`. */
const AUDIT_UNIT_AMOUNT_CENTS = 9999;

type CheckoutBody = {
  vin?: unknown;
  listingUrl?: unknown;
  email?: unknown;
  phone?: unknown;
  name?: unknown;
  notes?: unknown;
  locale?: unknown;
  /** Legacy: only `audit` is accepted. `consultation` / `provin_select` return 404. */
  checkoutLine?: unknown;
  /** Obligāta klienta piekrišana PTN atteikšanās tiesību zaudēšanai (digitāls saturs, tūlītēja izpilde). */
  withdrawalConsent?: unknown;
  companyName?: unknown;
  companyReg?: unknown;
  companyAddress?: unknown;
  companyVat?: unknown;
};

export async function POST(req: Request) {
  const ip = getClientIpFromRequest(req);
  const checkoutRl = await checkRateLimit(`checkout:${ip}`, CHECKOUT_MAX_PER_WINDOW, CHECKOUT_WINDOW_MS);
  if (!checkoutRl.ok) {
    const copy = await getOrderCopy(routing.defaultLocale);
    return NextResponse.json(
      { error: copy.errors.rateLimited },
      { status: 429, headers: { "Retry-After": String(checkoutRl.retryAfterSec) } },
    );
  }

  let stripe;
  try {
    stripe = getStripe();
  } catch {
    const copy = await getOrderCopy(routing.defaultLocale);
    return NextResponse.json({ error: copy.errors.stripeConfig }, { status: 500 });
  }

  const parsed = await readPublicJsonBody(req);
  if (!parsed.ok) {
    const copy = await getOrderCopy(routing.defaultLocale);
    return NextResponse.json({ error: copy.errors.badRequest }, { status: 400 });
  }
  const body = publicJsonObject(parsed.value);
  if (!body) {
    const copy = await getOrderCopy(routing.defaultLocale);
    return NextResponse.json({ error: copy.errors.badRequest }, { status: 400 });
  }
  const raw = body as CheckoutBody;

  const localeRaw = typeof raw.locale === "string" ? raw.locale : routing.defaultLocale;
  const locale = routing.locales.includes(localeRaw as (typeof routing.locales)[number])
    ? localeRaw
    : routing.defaultLocale;
  const copy = await getOrderCopy(locale);

  const rawCheckoutLine = typeof raw.checkoutLine === "string" ? raw.checkoutLine.trim() : "";
  if (rawCheckoutLine === "provin_select" || rawCheckoutLine === "consultation") {
    return NextResponse.json({ error: copy.errors.badRequest }, { status: 404 });
  }

  const vin = typeof raw.vin === "string" ? normalizeVin(raw.vin) : "";
  const listingUrl =
    typeof raw.listingUrl === "string" ? canonicalizeListingUrl(clipOrderListingUrl(raw.listingUrl)) : "";
  const email = typeof raw.email === "string" ? clipOrderEmail(raw.email) : "";
  const phone = typeof raw.phone === "string" ? clipOrderPhone(raw.phone) : "";
  const name = typeof raw.name === "string" ? raw.name.trim().slice(0, NAME_MAX) : "";
  const notesRaw = typeof raw.notes === "string" ? raw.notes.trim() : "";
  const notes = notesRaw.slice(0, NOTES_MAX);
  const withdrawalConsent = raw.withdrawalConsent === true;

  const errors: string[] = [];

  if (!withdrawalConsent) {
    errors.push(copy.errors.withdrawalRequired);
  }
  const vinError = vinOrPlateErrorMessage(vin, {
    vin: copy.validation.vin,
    vinLength: copy.validation.vinLength,
    empty: copy.validation.fieldEmpty,
  });
  if (vinError) {
    errors.push(vinError);
  }
  if (listingUrl && !isPlausibleListingUrl(listingUrl)) {
    errors.push(copy.validation.listing);
  }
  const contact = getOrderContactFieldErrors(email, phone);
  if (contact.email) errors.push(copy.validation.email);
  if (contact.phone) errors.push(copy.validation.phone);

  if (errors.length > 0) {
    return NextResponse.json({ error: errors[0], errors }, { status: 400 });
  }

  const origin = (process.env.NEXT_PUBLIC_SITE_URL ?? "").trim()
    ? getPublicSiteOrigin()
    : process.env.VERCEL_URL
      ? `https://${process.env.VERCEL_URL}`
      : "http://localhost:3000";

  const home = homePath(locale);
  const thanksPath = `${home}/paldies`;
  const cancelPath = `${home}?atcelts=1#${ORDER_SECTION_ID}`;

  const misc = (await import(`../../../messages/${locale}/misc.json`)).default as {
    Misc: {
      checkoutProductName: string;
      checkoutProductDesc: string;
    };
  };

  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    customer_email: email,
    line_items: [
      {
        price_data: {
          currency: "eur",
          product_data: {
            name: misc.Misc.checkoutProductName,
            description: misc.Misc.checkoutProductDesc,
          },
          unit_amount: AUDIT_UNIT_AMOUNT_CENTS,
        },
        quantity: 1,
      },
    ],
    success_url: `${origin}${thanksPath}?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}${cancelPath}`,
    phone_number_collection: { enabled: false },
    /** Kā test-pricing: Stripe klients, lai „Pērku kā uzņēmums” (PVN nr.) saglabājas droši. */
    customer_creation: "always",
    /** Neobligāti: uzņēmuma nosaukums + PVN nr. rēķinam. */
    tax_id_collection: getCheckoutTaxIdCollection(),
    /** Stripe lapā - avots + komentārs + uzņēmuma reģ. nr. (nav obligāti). */
    custom_fields: getCheckoutIntakeCustomFields(locale),
    metadata: mergeStripeCheckoutMetadata(
      {
        ...stripeAttributionMetadataFromRequest(req.headers.get("cookie"), ATTR_COOKIE_NAME),
        ...stripeMetaCapiMetadataFromRequest(req),
        ...invoiceBuyerMetadataFromUnknown(raw),
      },
      {
        checkout_line: "audit",
        vin,
        listing_url: listingUrl || "",
        report_delivery: "email",
        phone,
        /** Klienta apzināta atteikšanās no PTN atteikuma tiesībām (digitāls saturs, tūlītēja izpilde). */
        withdrawal_waiver_ack: "true",
        /** Pilnvarojums + noteikumi/privātums - saskaņā ar pasūtījuma formas apstiprinājumu. */
        authorization_ack: "true",
        ...(name ? { customer_name: name } : {}),
        ...(notes ? { notes } : {}),
        ...checkoutIpCountryMetadata(req.headers),
      },
    ),
    locale: stripeCheckoutLocale(locale),
  });

  if (!session.url) {
    return NextResponse.json({ error: copy.errors.sessionFailed }, { status: 500 });
  }

  const eventId = createMetaEventId();
  const value = resolveInitiateCheckoutValueEur(session.amount_total, AUDIT_UNIT_AMOUNT_CENTS);
  void notifyMetaInitiateCheckout({ req, eventId, value, email, phone });

  return NextResponse.json({ url: session.url, ...checkoutMetaClientFields(eventId, value) });
}
