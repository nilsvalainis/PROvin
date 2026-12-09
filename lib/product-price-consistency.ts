/**
 * Kanoniskās B2C/B2B checkout cenas (centos) – salīdzināšanai ar JSON-LD, i18n un UI.
 * Nemainīt šeit cenas; avots ir esošie servera moduļi.
 */

import { BUSINESS_LINK_AMOUNT_CENTS } from "@/lib/business-link";
import { B2B_PARTNER_PRICE_CENTS } from "@/lib/b2b-partner-copy";
import { B2B_WALLET_PRODUCTS } from "@/lib/b2b-wallet";
import { CLIENT_LINK_DEFAULT_AMOUNT_CENTS } from "@/lib/client-link";
import {
  AUDIT_PRICE_CENTS,
  BF_DEALER_TO_AUDIT_CHARGE_CENTS,
  B2B_AUDIT_TARGET_CENTS,
  DEALER_CATALOG_CENTS,
  MINI_CATALOG_CENTS,
  MINI_DEALER_ADDON_CENTS,
  formatEurFromCents,
} from "@/lib/order-upsell";
import { BLACK_FRIDAY_PRICES, DEALER_1999_PRICES } from "@/lib/promo/black-friday";
import type { PublicServiceOffer } from "@/lib/seo-offers";
import { TP5_STRIPE_CHECKOUT_PRODUCT } from "@/lib/test-pricing-5-inline-checkout";
import { getTestPricingPlan, TEST_PRICING_PLANS } from "@/lib/test-pricing-plans";

/** B2C hero/checkout produktu atslēgas (JSON-LD `id` / TP5 `plus` = publiskais MINI). */
export type CanonicalB2cProductId = "mini" | "audits" | "dealer" | "korea_usa";

export const CANONICAL_B2C_CHECKOUT_CENTS: Record<CanonicalB2cProductId, number> = {
  mini: MINI_CATALOG_CENTS,
  audits: AUDIT_PRICE_CENTS,
  dealer: DEALER_CATALOG_CENTS,
  korea_usa: TP5_STRIPE_CHECKOUT_PRODUCT.koreaUsa.amountCents,
};

/** JSON-LD `offers.price` (punkti) no centiem. */
export function jsonLdPriceFromCents(cents: number): string {
  return (Math.round(cents) / 100).toFixed(2);
}

export function jsonLdOfferCents(offer: Pick<PublicServiceOffer, "price">): number {
  const n = Number.parseFloat(offer.price);
  if (!Number.isFinite(n)) return NaN;
  return Math.round(n * 100);
}

export function formatLvEuroFromCents(cents: number): string {
  return formatEurFromCents(cents);
}

/** Atpazīst summu tekstā (`39,99 €`, `€39.99`, `99,99 €`). */
export function parseEuroTextToCents(text: string): number | null {
  const t = text.trim();
  const comma = /(\d{1,4}),(\d{2})\s*€/.exec(t);
  if (comma) return Number(comma[1]) * 100 + Number(comma[2]);
  const prefix = /€\s*(\d{1,4})\.(\d{2})/.exec(t);
  if (prefix) return Number(prefix[1]) * 100 + Number(prefix[2]);
  const suffix = /(\d{1,4})\.(\d{2})\s*€?/.exec(t);
  if (suffix && !t.includes(",")) return Number(suffix[1]) * 100 + Number(suffix[2]);
  return null;
}

/** Vai virkne satur tieši šo centu summu kā cenu (ar atļautu "no "/"from " prefiksu). */
export function textContainsCentsPrice(text: string, cents: number, opts?: { allowFromPrefix?: boolean }): boolean {
  const lv = formatLvEuroFromCents(cents);
  const enDot = `€${(cents / 100).toFixed(2)}`;
  const enComma = `${(cents / 100).toFixed(2).replace(".", ",")} €`;
  const needles = [lv, enDot, enComma];
  if (opts?.allowFromPrefix) {
    return needles.some(
      (n) =>
        text.includes(n) ||
        text.includes(`no ${n}`) ||
        text.includes(`от ${n}`) ||
        text.includes(`ab ${n}`) ||
        text.includes(`from ${n}`),
    );
  }
  return needles.some((n) => text.includes(n));
}

/** Slēptā `test-pricing-plans` rinda `mini` (19,99 €) pret publisko MINI katalogu. */
export function hiddenMiniPlanCatalogCents(): number | undefined {
  return getTestPricingPlan("mini")?.amountCents;
}

export function legacyAuditCheckoutRouteCents(): number {
  return AUDIT_PRICE_CENTS;
}

export function tp5StripeProductCents(plan: "plus" | "premium" | "dealer" | "koreaUsa"): number {
  return TP5_STRIPE_CHECKOUT_PRODUCT[plan].amountCents;
}

export const PRICE_CONSISTENCY_SERVER_SNAPSHOT = {
  b2c: CANONICAL_B2C_CHECKOUT_CENTS,
  upsell: {
    miniDealerAddonCents: MINI_DEALER_ADDON_CENTS,
    bfDealerToAuditChargeCents: BF_DEALER_TO_AUDIT_CHARGE_CENTS,
    b2bAuditTargetCents: B2B_AUDIT_TARGET_CENTS,
  },
  b2b: {
    partnerBusinessCents: B2B_PARTNER_PRICE_CENTS.business,
    partnerDealerCents: B2B_PARTNER_PRICE_CENTS.dealer,
    walletBusinessDefaultCents: B2B_WALLET_PRODUCTS.business.defaultCents,
    walletDealerRawDefaultCents: B2B_WALLET_PRODUCTS.dealer_raw.defaultCents,
    walletDealerProDefaultCents: B2B_WALLET_PRODUCTS.dealer_pro.defaultCents,
    walletDealerProMinCents: B2B_WALLET_PRODUCTS.dealer_pro.minCents,
  },
  links: {
    clientLinkDefaultCents: CLIENT_LINK_DEFAULT_AMOUNT_CENTS,
    businessLinkCents: BUSINESS_LINK_AMOUNT_CENTS,
  },
  promo: {
    blackFridayDealerPromoCents: BLACK_FRIDAY_PRICES.dealer?.promoCents,
    dealer1999PromoCents: DEALER_1999_PRICES.dealer?.promoCents,
    blackFridayDealerRegularCents: BLACK_FRIDAY_PRICES.dealer?.regularCents,
  },
  testPricingPlanAmounts: Object.fromEntries(
    TEST_PRICING_PLANS.map((p) => [p.id, p.amountCents]),
  ) as Record<string, number>,
} as const;