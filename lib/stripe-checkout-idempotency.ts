import { createHash } from "node:crypto";

/** Īss logs dubultklikšķa aizsardzībai bez 24 h Stripe idempotency „iesaldējuma”. */
export const STRIPE_CHECKOUT_IDEMPOTENCY_BUCKET_MS = 10 * 60 * 1000;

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

/** Klienta nonce no JSON (ja kadreiz forma sūta); citādi 10 min intervāls. */
export function parseCheckoutClientNonce(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const t = raw.trim().slice(0, 80);
  return /^[a-zA-Z0-9_-]{8,80}$/.test(t) ? t : "";
}

export function stripeCheckoutAttemptScope(args: {
  orderOrDraftId?: string | null;
  clientNonce?: string | null;
  nowMs?: number;
}): string {
  const order = (args.orderOrDraftId ?? "").trim();
  if (order) return `order:${order.slice(0, 120)}`;
  const nonce = (args.clientNonce ?? "").trim();
  if (nonce) return `nonce:${nonce}`;
  const now = typeof args.nowMs === "number" && Number.isFinite(args.nowMs) ? args.nowMs : Date.now();
  const bucket = Math.floor(now / STRIPE_CHECKOUT_IDEMPOTENCY_BUCKET_MS);
  return `bucket:${bucket}`;
}

type CheckoutScopeArgs = {
  orderOrDraftId?: string | null;
  clientNonce?: string | null;
  nowMs?: number;
};

/** Publiskais `/api/checkout` (PROVIN AUDITS). */
export function stripeLegacyAuditCheckoutIdempotencyKey(
  args: {
    vin: string;
    email: string;
    phone: string;
    amountCents: number;
    listingUrl: string;
  } & CheckoutScopeArgs,
): string {
  return checkoutKey("audit", {
    scope: stripeCheckoutAttemptScope(args),
    vin: args.vin.trim().toUpperCase(),
    email: args.email.trim().toLowerCase(),
    phone: args.phone.replace(/\D/g, ""),
    amount: String(args.amountCents),
    listing: args.listingUrl.trim(),
  });
}

/** `/api/checkout/test-pricing` (homepage / MINI / AUDITS plāni). */
export function stripeTestPricingCheckoutIdempotencyKey(
  args: {
    planId: string;
    vin: string;
    email: string;
    amountCents: number;
    listingUrl: string;
    sourcePage: string;
  } & CheckoutScopeArgs,
): string {
  return checkoutKey("tp", {
    scope: stripeCheckoutAttemptScope(args),
    plan: args.planId.trim(),
    vin: args.vin.trim().toUpperCase(),
    email: args.email.trim().toLowerCase(),
    amount: String(args.amountCents),
    listing: args.listingUrl.trim(),
    page: args.sourcePage.trim(),
  });
}

/** B2B maka papildināšana. */
export function stripePartnerTopupCheckoutIdempotencyKey(
  args: { partnerId: string; amountCents: number } & CheckoutScopeArgs,
): string {
  return checkoutKey("topup", {
    scope: stripeCheckoutAttemptScope(args),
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
    scope: stripeCheckoutAttemptScope({ orderOrDraftId: args.manualOrderId }),
    order: args.manualOrderId.trim(),
    amount: String(args.amountCents),
    service: args.serviceName.trim().replace(/\s+/g, " ").slice(0, 120),
  });
}