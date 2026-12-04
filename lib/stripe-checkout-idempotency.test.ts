import { describe, expect, it } from "vitest";
import {
  stripeLegacyAuditCheckoutIdempotencyKey,
  stripeManualOrderCheckoutIdempotencyKey,
  stripePartnerTopupCheckoutIdempotencyKey,
  stripeTestPricingCheckoutIdempotencyKey,
} from "@/lib/stripe-checkout-idempotency";

describe("stripeCheckoutSessionIdempotencyKey", () => {
  it("audit: identisks mēģinājums dod vienu atslēgu", () => {
    const base = {
      vin: "ZZ9999",
      email: "K@Example.com",
      phone: "+371 20000000",
      amountCents: 9999,
      listingUrl: "https://example.invalid/auto/1",
      notes: "piezīme",
    };
    const a = stripeLegacyAuditCheckoutIdempotencyKey(base);
    const b = stripeLegacyAuditCheckoutIdempotencyKey({ ...base, email: " k@example.com ", phone: "37120000000" });
    expect(a).toBe(b);
    expect(a.startsWith("provin-co-audit-")).toBe(true);
  });

  it("audit: cita summa vai piezīme - cita atslēga", () => {
    const a = stripeLegacyAuditCheckoutIdempotencyKey({
      vin: "ZZ9999",
      email: "a@example.com",
      phone: "20000000",
      amountCents: 9999,
      listingUrl: "",
      notes: "",
    });
    const b = stripeLegacyAuditCheckoutIdempotencyKey({
      vin: "ZZ9999",
      email: "a@example.com",
      phone: "20000000",
      amountCents: 9999,
      listingUrl: "",
      notes: "otra",
    });
    expect(a).not.toBe(b);
  });

  it("test-pricing: plāns un avota lapa iet atslēgā", () => {
    const k1 = stripeTestPricingCheckoutIdempotencyKey({
      planId: "audits",
      vin: "WVWZZZ1KZAW000001",
      email: "x@example.com",
      amountCents: 4999,
      listingUrl: "",
      sourcePage: "home",
    });
    const k2 = stripeTestPricingCheckoutIdempotencyKey({
      planId: "mini",
      vin: "WVWZZZ1KZAW000001",
      email: "x@example.com",
      amountCents: 4999,
      listingUrl: "",
      sourcePage: "home",
    });
    expect(k1).not.toBe(k2);
  });

  it("partner topup un manual order izmanto atsevišķus prefiksus", () => {
    expect(
      stripePartnerTopupCheckoutIdempotencyKey({ partnerId: "ptr_1", amountCents: 5000 }),
    ).toMatch(/^provin-co-topup-/);
    expect(
      stripeManualOrderCheckoutIdempotencyKey({
        manualOrderId: "manual_order_1",
        amountCents: 9999,
        serviceName: "PROVIN AUDITS",
      }),
    ).toMatch(/^provin-co-manual-/);
  });
});