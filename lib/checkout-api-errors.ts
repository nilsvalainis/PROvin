import { isAppLocale, type AppLocale } from "@/i18n/locales";
import { routing } from "@/i18n/routing";
import { getOrderCopy } from "@/lib/checkout-copy";

export function resolveCheckoutLocale(raw: unknown): AppLocale {
  const t = typeof raw === "string" ? raw.trim() : "";
  return isAppLocale(t) ? t : routing.defaultLocale;
}

/** Valoda no ceļa (piem. /en/...) pirms JSON body ir nolasīts. */
export function checkoutLocaleFromReferer(req: Request): AppLocale {
  const referer = req.headers.get("referer");
  if (!referer) return routing.defaultLocale;
  try {
    const m = /^\/(lv|en|de|ru)(\/|$)/.exec(new URL(referer).pathname);
    if (m && isAppLocale(m[1])) return m[1];
  } catch {
    /* ignore */
  }
  return routing.defaultLocale;
}

export type CheckoutApiErrors = Awaited<ReturnType<typeof getCheckoutApiErrors>>;

export async function getCheckoutApiErrors(locale: AppLocale) {
  const copy = await getOrderCopy(locale);
  return {
    withdrawalRequired: copy.errors.withdrawalRequired,
    checkoutFailed: copy.errors.checkoutFailed,
    sessionFailed: copy.errors.sessionFailed,
    noUrl: copy.errors.noUrl,
    network: copy.errors.network,
    paymentUnavailable: copy.errors.stripeConfig,
    badRequest: copy.errors.badRequest,
    rateLimited: copy.errors.rateLimited,
    productNotAvailable: copy.errors.productNotAvailable,
    invalidProduct: copy.errors.invalidProduct,
  };
}