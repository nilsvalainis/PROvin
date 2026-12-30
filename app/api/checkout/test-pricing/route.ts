import { NextResponse } from "next/server";
import { getStripe } from "@/lib/stripe";
import { getPublicSiteOrigin } from "@/lib/site-url";
import { getClientIpFromRequest } from "@/lib/client-ip";
import { checkRateLimit } from "@/lib/rate-limit";
import { normalizeVin } from "@/lib/order-field-validation";
import { invoiceBuyerMetadataFromUnknown } from "@/lib/invoice-buyer";
import {
  getCheckoutIntakeCustomFields,
  getCheckoutTaxIdCollection,
  stripeCheckoutLocale,
} from "@/lib/stripe-session";
import { stripeAttributionMetadataFromRequest } from "@/lib/ad-attribution";
import { ATTR_COOKIE_NAME } from "@/lib/cookie-consent";
import { createMetaEventId } from "@/lib/meta-pixel";
import {
  checkoutMetaClientFields,
  notifyMetaInitiateCheckout,
  resolveInitiateCheckoutValueEur,
  stripeMetaCapiMetadataFromRequest,
} from "@/lib/meta-capi";
import { checkoutIpCountryMetadata } from "@/lib/client-lang-detect";
import { mergeStripeCheckoutMetadata, stripeCheckoutProductMetadata } from "@/lib/stripe-checkout-metadata";
import { getTestPricingPlan, TEST_PRICING_STEP2_MESSAGES } from "@/lib/test-pricing-plans";
import { testPricingCancelPath } from "@/lib/test-pricing-checkout-pages";
import { guardTestPricingCheckout } from "@/lib/test-pricing-checkout-guard";
import {
  getTp5CheckoutSubmitMessage,
  getTp5StripeCheckoutProduct,
  validateTp5InlineFields,
} from "@/lib/test-pricing-5-inline-checkout";
import { parseOptionalCheckoutEmail, stripeCheckoutEmailFields } from "@/lib/test-pricing-checkout-email";
import { routing } from "@/i18n/routing";
import { applyBlackFridayToCheckout, blackFridayEnabledFromEnv } from "@/lib/promo/black-friday-checkout";
import { dealerDataUnavailableForVin, dealerUnavailableClientText } from "@/lib/dealer-data-availability";
import {
  dealerConsentRequiredText,
  dealerConsentStripeMetadata,
  isDealerConsentGiven,
} from "@/lib/dealer-data-consent";
import { getUrgentAvailability } from "@/lib/urgent-availability";
import {
  acceptShownUrgentQuote,
  urgentCheckoutExpiresAt,
  urgentProductForPlanId,
  urgentStripeMetadata,
  type UrgentQuote,
} from "@/lib/urgent-order";
import { getUrgentCopy, urgentStripeLineName, urgentWhen } from "@/lib/urgent-order-copy";

export const runtime = "nodejs";

const CHECKOUT_MAX_PER_WINDOW = 40;
const CHECKOUT_WINDOW_MS = 10 * 60 * 1000;

function resolveStripePriceId(envKey: string): string | null {
  const id = (process.env[envKey] ?? "").trim();
  return id.startsWith("price_") ? id : null;
}

export async function POST(req: Request) {
  const ip = getClientIpFromRequest(req);
  const checkoutRl = await checkRateLimit(`checkout-test-pricing:${ip}`, CHECKOUT_MAX_PER_WINDOW, CHECKOUT_WINDOW_MS);
  if (!checkoutRl.ok) {
    return NextResponse.json(
      { error: "Pārāk daudz pieprasījumu. Uzgaidi un mēģini vēlreiz." },
      { status: 429, headers: { "Retry-After": String(checkoutRl.retryAfterSec) } },
    );
  }

  let stripe;
  try {
    stripe = getStripe();
  } catch {
    return NextResponse.json({ error: "Maksājumu sistēma nav konfigurēta." }, { status: 500 });
  }

  let raw: {
    planId?: unknown;
    locale?: unknown;
    listingUrl?: unknown;
    vin?: unknown;
    customerEmail?: unknown;
    withdrawalConsent?: unknown;
    dealerConsent?: unknown;
    /** «Steidzami» piepirkums (tikai AUDITS un dīlera dati). Pieejamību un cenu nosaka serveris. */
    urgent?: unknown;
    /** Termiņš (ISO), ko klients redzēja kartītē - ja tas vairs nav spēkā, rāda jauno un lūdz apstiprināt vēlreiz. */
    urgentDeadline?: unknown;
    sourcePage?: unknown;
    companyName?: unknown;
    companyReg?: unknown;
    companyAddress?: unknown;
    companyVat?: unknown;
  };
  try {
    raw = (await req.json()) as typeof raw;
  } catch {
    return NextResponse.json({ error: "Nederīgs pieprasījums." }, { status: 400 });
  }

  const localeRaw = typeof raw.locale === "string" ? raw.locale : routing.defaultLocale;
  const locale = routing.locales.includes(localeRaw as (typeof routing.locales)[number])
    ? localeRaw
    : routing.defaultLocale;

  /** Tikai publiskie plāni, zināma avota lapa un piekrišana (VIN pārbaude zemāk vienmēr). */
  const guard = guardTestPricingCheckout(raw);
  if (!guard.ok) {
    if (guard.reason === "consent_required") {
      const loc = locale === "en" || locale === "de" || locale === "ru" ? locale : "lv";
      return NextResponse.json({ error: TEST_PRICING_STEP2_MESSAGES[loc].consent }, { status: 400 });
    }
    if (guard.reason === "plan_not_public") {
      return NextResponse.json({ error: "Šis produkts pagaidām nav pieejams." }, { status: 404 });
    }
    return NextResponse.json({ error: "Nederīgs pieprasījums." }, { status: 400 });
  }
  const plan = getTestPricingPlan(guard.planId);
  if (!plan) {
    return NextResponse.json({ error: "Nederīgs produkts." }, { status: 400 });
  }
  const sourcePage = guard.sourcePage;
  const listingUrl = typeof raw.listingUrl === "string" ? raw.listingUrl.trim().slice(0, 500) : "";
  const vinInput = typeof raw.vin === "string" ? raw.vin : "";
  const vin = normalizeVin(vinInput);
  const parsedEmail = parseOptionalCheckoutEmail(raw.customerEmail);
  if (!parsedEmail.ok) {
    return NextResponse.json({ error: parsedEmail.error }, { status: 400 });
  }
  const checkoutEmail = stripeCheckoutEmailFields(parsedEmail.email);
  /** VIN (vai numurzīme) vienmēr obligāts un pārbaudīts; saite - ja ievadīta. */
  {
    const validation = validateTp5InlineFields(listingUrl, vinInput, locale);
    if (!validation.ok) {
      const errors = validation.errors;
      const first =
        errors.listingUrl ??
        errors.vin ??
        (locale === "en"
          ? "Please fill in the required fields."
          : locale === "de"
            ? "Bitte füllen Sie die Pflichtfelder aus."
            : locale === "ru"
              ? "Заполните обязательные поля."
              : "Aizpildi obligātos laukus.");
      return NextResponse.json({ error: first, errors: Object.values(errors) }, { status: 400 });
    }
  }
  /** Nils 02.12: markas bez dīlera datiem (Volvo) - dīlera produktu nepārdod (numurzīmi nebloķē). */
  if (plan.id === "dealer") {
    const unavailable = dealerDataUnavailableForVin(vin);
    if (unavailable) {
      return NextResponse.json(
        { error: dealerUnavailableClientText(unavailable.make, locale), code: "dealer_unavailable_make" },
        { status: 409 },
      );
    }
    /** Nils 02.12 («A»): bez klienta piekrišanas (ķeksis kartītē) dīlera datus nepārdod. */
    if (!isDealerConsentGiven(raw.dealerConsent)) {
      return NextResponse.json(
        { error: dealerConsentRequiredText(locale), code: "dealer_consent_required" },
        { status: 400 },
      );
    }
  }
  /**
   * «Steidzami» (Nils 05.12): serveris pārbauda slēdzi, dienas limitu un diennakts laiku checkout brīdī -
   * klients to nevar apiet. Termiņš fiksēts metadata (`urgentDeadlineIso`) un ir tas pats, ko klients redzēja.
   */
  let urgent: UrgentQuote | null = null;
  const orderedAtMs = Date.now();
  if (raw.urgent === true) {
    const product = urgentProductForPlanId(plan.id);
    if (!product) {
      return NextResponse.json({ error: getUrgentCopy(locale).unavailable, code: "urgent_unavailable" }, { status: 409 });
    }
    let quote: UrgentQuote | null = null;
    try {
      quote = (await getUrgentAvailability({ fresh: true, nowMs: orderedAtMs })).quotes[product];
    } catch {
      quote = null;
    }
    if (!quote) {
      return NextResponse.json({ error: getUrgentCopy(locale).unavailable, code: "urgent_unavailable" }, { status: 409 });
    }
    urgent = acceptShownUrgentQuote(quote, raw.urgentDeadline);
    if (!urgent) {
      const when = urgentWhen(quote.deadlineIso, orderedAtMs, locale);
      return NextResponse.json({ error: getUrgentCopy(locale).changed(when), code: "urgent_changed" }, { status: 409 });
    }
  }
  const urgentLineItems = urgent
    ? [
        {
          price_data: {
            currency: "eur",
            product_data: { name: urgentStripeLineName(urgent.deadlineIso, orderedAtMs, locale) },
            unit_amount: urgent.priceCents,
          },
          quantity: 1,
        },
      ]
    : [];

  /** Pierādījums strīdam: piekrišanas versija + laiks Stripe sesijas metadata. */
  const dealerConsentMeta = plan.id === "dealer" ? dealerConsentStripeMetadata() : {};

  const origin = (process.env.NEXT_PUBLIC_SITE_URL ?? "").trim()
    ? getPublicSiteOrigin()
    : process.env.VERCEL_URL
      ? `https://${process.env.VERCEL_URL}`
      : "http://localhost:3000";

  const thanksPath = `/${locale}/paldies`;
  const cancelPath = testPricingCancelPath(sourcePage, locale);

  const tp5Product = getTp5StripeCheckoutProduct(plan.id, locale);

  const baseLineItem = tp5Product
    ? {
        price_data: {
          currency: "eur",
          product_data: {
            name: tp5Product.productName,
            ...(tp5Product.productDesc ? { description: tp5Product.productDesc } : {}),
          },
          unit_amount: tp5Product.amountCents,
        },
        quantity: 1,
      }
    : (() => {
        const priceId = resolveStripePriceId(plan.stripePriceEnvKey);
        return priceId
          ? { price: priceId, quantity: 1 }
          : {
              price_data: {
                currency: "eur",
                product_data: {
                  name: plan.productName,
                  description: plan.productDesc,
                },
                unit_amount: plan.amountCents,
              },
              quantity: 1,
            };
      })();

  /** Black Friday: laiku un cenu nosaka serveris (env slēdzis + Rīgas laika intervāls). */
  const bf = applyBlackFridayToCheckout({
    planId: plan.id,
    baseLineItem,
    baseAmountCents: tp5Product?.amountCents ?? plan.amountCents,
    productName: tp5Product?.productName ?? plan.productName,
    productDesc: tp5Product ? tp5Product.productDesc : plan.productDesc,
    nowMs: Date.now(),
    enabled: blackFridayEnabledFromEnv(),
  });
  const lineItem = bf.lineItem;

  const submitNote = getTp5CheckoutSubmitMessage(plan.id, locale);

  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    line_items: [lineItem, ...urgentLineItems],
    success_url: `${origin}${thanksPath}?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}${cancelPath}`,
    // Solītais termiņš nedrīkst novecot atvērtā Stripe lapā.
    ...(urgent ? { expires_at: urgentCheckoutExpiresAt(Date.now()) } : {}),
    customer_creation: "always",
    phone_number_collection: { enabled: true },
    billing_address_collection: "auto",
    ...(checkoutEmail.customer_email ? { customer_email: checkoutEmail.customer_email } : {}),
    /** Neobligāti: „Pērku kā uzņēmums” - uzņēmuma nosaukums + PVN nr. rēķinam. */
    tax_id_collection: getCheckoutTaxIdCollection(),
    /** VIN/saite jau savākti un pārbaudīti formā - Stripe lapā avots + komentārs + uzņēmuma reģ. nr. */
    custom_fields: getCheckoutIntakeCustomFields(locale),
    metadata: mergeStripeCheckoutMetadata(
      {
        ...stripeAttributionMetadataFromRequest(req.headers.get("cookie"), ATTR_COOKIE_NAME),
        ...stripeMetaCapiMetadataFromRequest(req),
        ...invoiceBuyerMetadataFromUnknown(raw),
        ...checkoutEmail.metadata,
      },
      {
        ...stripeCheckoutProductMetadata(plan.id),
        listing_url: listingUrl,
        vin: vin || "",
        report_delivery: "email",
        source_page: sourcePage,
        withdrawal_waiver_ack: "true",
        authorization_ack: "true",
        inline_checkout: "true",
        ...bf.metadata,
        ...dealerConsentMeta,
        ...(urgent ? urgentStripeMetadata(urgent) : {}),
        ...checkoutIpCountryMetadata(req.headers),
      },
    ),
    locale: stripeCheckoutLocale(locale),
    ...(submitNote
      ? {
          custom_text: {
            submit: { message: submitNote },
          },
        }
      : {}),
  });

  if (!session.url) {
    return NextResponse.json({ error: "Neizdevās izveidot maksājuma sesiju." }, { status: 500 });
  }

  const eventId = createMetaEventId();
  const value = resolveInitiateCheckoutValueEur(session.amount_total, bf.amountCents + (urgent?.priceCents ?? 0));
  void notifyMetaInitiateCheckout({ req, eventId, value, email: parsedEmail.email, phone: null });

  return NextResponse.json({ url: session.url, ...checkoutMetaClientFields(eventId, value) });
}
