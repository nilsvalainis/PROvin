import { isAppLocale, siteMessageLocale } from "@/i18n/locales";
import { routing } from "@/i18n/routing";

export type OrderCopy = {
  validation: {
    vin: string;
    vinLength: string;
    vinCheckDigit?: string;
    listing: string;
    email: string;
    phone: string;
    fieldEmpty: string;
    required?: string;
    url?: string;
  };
  errors: {
    withdrawalRequired: string;
    checkoutFailed: string;
    noUrl: string;
    network: string;
    stripeConfig: string;
    badRequest: string;
    sessionFailed: string;
    rateLimited: string;
    productNotAvailable: string;
    invalidProduct: string;
  };
};

export async function getOrderCopy(locale: string): Promise<OrderCopy> {
  const l = isAppLocale(locale) ? siteMessageLocale(locale) : routing.defaultLocale;
  const mod = (await import(`../messages/${l}/order.json`)).default as { Order: OrderCopy };
  return mod.Order;
}
