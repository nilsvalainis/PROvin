import { createHash } from "node:crypto";

function stableHash(parts: Record<string, string>): string {
  const ordered = Object.keys(parts)
    .sort()
    .map((k) => `${k}=${parts[k]}`)
    .join("\n");
  return createHash("sha256").update(ordered).digest("hex").slice(0, 32);
}

function checkoutKey(scope: string, parts: Record<string, string>): string {
  const digest = stableHash(parts);
  return `provin-co-${scope}-${digest}`.slice(0, 255);
}

/** Publiskais `/api/checkout` (PROVIN AUDITS). */
export function stripeLegacyAuditCheckoutIdempotencyKey(args: {
  vin: string;
  email: string;
  phone: string;
  amountCents: number;
  listingUrl: string;
  notes: string;
}): string {
  return checkoutKey("audit", {
    vin: args.vin.trim().toUpperCase(),
    email: args.email.trim().toLowerCase(),
    phone: args.phone.replace(/\D/g, ""),
    amount: String(args.amountCents),
    listing: args.listingUrl.trim(),
    notes: args.notes.trim().replace(/\s+/g, " ").slice(0, 500),
  });
}

/** `/api/checkout/test-pricing` (homepage / MINI / AUDITS plāni). */
export function stripeTestPricingCheckoutIdempotencyKey(args: {
  planId: string;
  vin: string;
  email: string;
  amountCents: number;
  listingUrl: string;
  sourcePage: string;
}): string {
  return checkoutKey("tp", {
    plan: args.planId.trim(),
    vin: args.vin.trim().toUpperCase(),
    email: args.email.trim().toLowerCase(),
    amount: String(args.amountCents),
    listing: args.listingUrl.trim(),
    page: args.sourcePage.trim(),
  });
}

/** B2B maka papildināšana. */
export function stripePartnerTopupCheckoutIdempotencyKey(args: { partnerId: string; amountCents: number }): string {
  return checkoutKey("topup", {
    partner: args.partnerId.trim(),
    amount: String(args.amountCents),
  });
}

/** Manuālais pasūtījuma Stripe links (`manual_order_*`). */
export function stripeManualOrderCheckoutIdempotencyKey(args: {
  manualOrderId: string;
  amountCents: number;
  serviceName: string;
}): string {
  return checkoutKey("manual", {
    order: args.manualOrderId.trim(),
    amount: String(args.amountCents),
    service: args.serviceName.trim().replace(/\s+/g, " ").slice(0, 120),
  });
}