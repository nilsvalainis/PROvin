/**
 * AUDITS solis: atlaides / kampaņas / cenu ceļi (esošā uzvedība).
 * Produkta kods netiek mainīts - tikai regression un dokumentēti it.todo par parādiem.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { isValidB2bWalletTopupCents, resolveB2bWalletPrice } from "@/lib/b2b-wallet";
import {
  applyBlackFridayToCheckout,
  blackFridayEnabledFromEnv,
} from "@/lib/promo/black-friday-checkout";
import { getBlackFridayPlanPrice, isBlackFridayActive } from "@/lib/promo/black-friday";
import { parseManualOrderPayAmountToCents } from "@/lib/manual-order-payment";
import {
  dealerToAuditPricing,
  isOfferExpired,
  roundUpsellChargeTo99,
} from "@/lib/order-upsell";

/** Jāsinhronizē ar `describe("zināmais parāds")` it.todo skaitu (bez produkta lēmuma). */
export const PROMO_KNOWN_DEBT_COUNT = 4;

const dealerBase = {
  planId: "dealer",
  baseLineItem: {
    price_data: { currency: "eur", product_data: { name: "Dīlera dati" }, unit_amount: 2499 },
    quantity: 1,
  },
  baseAmountCents: 2499,
  productName: "Dīlera dati",
  nowMs: Date.parse("2026-12-05T10:00:00Z"),
  enabled: true,
};

describe("kampaņu cenas serverī (mock laiks, bez Stripe tīkla)", () => {
  it("dealer1999 laikā checkout metadata un 1999 centi", () => {
    const r = applyBlackFridayToCheckout(dealerBase);
    expect(r.amountCents).toBe(1999);
    expect(r.metadata).toEqual({ promo: "dealer1999", promo_regular_cents: "2499" });
  });

  it("pēc kampaņas beigām atgriež kataloga cenu bez promo", () => {
    const r = applyBlackFridayToCheckout({
      ...dealerBase,
      nowMs: Date.parse("2027-01-02T10:00:00Z"),
    });
    expect(r.amountCents).toBe(2499);
    expect(r.metadata).toEqual({});
  });

  it("BF intervālā ar enabled tikai bf2026 (pirms 02.12 Rīga)", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const now = Date.parse("2026-11-28T10:00:00Z");
    expect(isBlackFridayActive({ nowMs: now, enabled: true })).toBe(true);
    expect(getBlackFridayPlanPrice("dealer", { nowMs: now, enabled: true })?.promoId).toBe("bf2026");
    vi.useRealTimers();
  });

  it("env slēdzis PROMO_BF_ENABLED", () => {
    expect(blackFridayEnabledFromEnv({})).toBe(false);
    expect(blackFridayEnabledFromEnv({ PROMO_BF_ENABLED: "1" })).toBe(true);
  });
});

describe("upsell un centu robežas", () => {
  it("BF dīlera -> AUDITS fiksēti 79,99 € centos", () => {
    expect(
      dealerToAuditPricing({ priorCents: 1749, promo: "bf2026", createdUnix: 1_700_000_000 })?.chargeCents,
    ).toBe(7999);
  });

  it("dealer1999 promo -> piemaksa 79,99 €", () => {
    expect(dealerToAuditPricing({ priorCents: 1999, promo: "dealer1999", createdUnix: 1_700_000_000 })).toEqual({
      priorCents: 1999,
      chargeCents: 7999,
      targetCents: 9998,
    });
  });

  it("roundUpsellChargeTo99: nav negatīvu un zem 1 € nemaina", () => {
    expect(roundUpsellChargeTo99(8250)).toBe(8199);
    expect(roundUpsellChargeTo99(99)).toBe(99);
    expect(roundUpsellChargeTo99(-50)).toBe(-50);
  });

  it("piepirkuma links beidzas pēc expiresAt", () => {
    expect(isOfferExpired("2099-01-01T00:00:00.000Z", Date.parse("2026-01-01T00:00:00Z"))).toBe(false);
    expect(isOfferExpired("2020-01-01T00:00:00.000Z")).toBe(true);
  });
});

describe("B2B un manuālā cena", () => {
  it("maka individuālā cena nevar būt augstāka par katalogu (tikai atlaide)", () => {
    const r = resolveB2bWalletPrice("business", { business: 99999, dealer_raw: null, dealer_pro: null });
    expect(r.priceCents).toBe(6999);
    expect(r.discountPct).toBe(0);
  });

  it("maka topup centi: min 500, max 1M, veseli", () => {
    expect(isValidB2bWalletTopupCents(499)).toBe(false);
    expect(isValidB2bWalletTopupCents(500)).toBe(true);
    expect(isValidB2bWalletTopupCents(1_000_000)).toBe(true);
    expect(isValidB2bWalletTopupCents(1_000_001)).toBe(false);
    expect(isValidB2bWalletTopupCents(10.4)).toBe(false);
  });

  it("manuālā pasūtījuma 0 € un pārāk maza summa noraidīta", () => {
    expect(parseManualOrderPayAmountToCents("0")).toBeNull();
    expect(parseManualOrderPayAmountToCents("0,50")).toBeNull();
    expect(parseManualOrderPayAmountToCents("1,00")).toBe(100);
  });
});

const stripeState = vi.hoisted(() => ({ created: [] as Record<string, unknown>[] }));

vi.mock("@/lib/meta-capi", () => ({
  checkoutMetaClientFields: () => ({}),
  notifyMetaInitiateCheckout: async () => undefined,
  resolveInitiateCheckoutValueEur: () => 0,
  stripeMetaCapiMetadataFromRequest: () => ({}),
}));

vi.mock("@/lib/stripe", () => ({
  getStripe: () => ({
    checkout: {
      sessions: {
        create: async (params: Record<string, unknown>) => {
          stripeState.created.push(params);
          return { id: "cs_audit_mock", url: "https://checkout.stripe.test/audit", amount_total: 0 };
        },
      },
    },
  }),
}));

import { POST as testPricingPOST } from "@/app/api/checkout/test-pricing/route";

describe("checkout test-pricing (mock Stripe): klienta cena netiek ņemta vērā", () => {
  beforeEach(() => {
    stripeState.created.length = 0;
  });

  it("dealer ar unitAmount/promo body laukiem: serveris nosaka summu", async () => {
    vi.stubEnv("PROMO_BF_ENABLED", "1");
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-05T10:00:00Z"));
    try {
      const res = await testPricingPOST(
        new Request("http://localhost/api/checkout/test-pricing", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-forwarded-for": "10.8.8.8",
          },
          body: JSON.stringify({
            planId: "dealer",
            locale: "lv",
            vin: "WBAFF41030L065449",
            withdrawalConsent: true,
            sourcePage: "home-pricing",
            dealerConsent: 1,
            unitAmount: 1,
            priceEur: 0.01,
            promo: "bf2026",
          }),
        }),
      );
      expect(res.status).toBe(200);
      const params = stripeState.created[0] as {
        line_items: Array<{ price_data?: { unit_amount: number } }>;
        metadata: Record<string, string>;
      };
      expect(params.line_items[0]?.price_data?.unit_amount).toBe(1999);
      expect(params.metadata.promo).toBe("dealer1999");
    } finally {
      vi.useRealTimers();
      vi.unstubAllEnvs();
    }
  });
});

describe("zināmais parāds (PROMO_KNOWN_DEBT_COUNT)", () => {
  it(`reģistrēti ${PROMO_KNOWN_DEBT_COUNT} atvērti parādi`, () => {
    expect(PROMO_KNOWN_DEBT_COUNT).toBe(4);
  });

  it.todo("P2: order-upsell webhook salīdzina session.amount_total ar offer.chargeCents pirms settle");

  it.todo("P2: manual-order webhook noraida apmaksu, ja session.amount_total !== sagaidāmā rec.amountTotal");

  it.todo("P3: Stripe Promotion Codes - ja pievienos, tikai servera validācija un bez kombinācijas ar kampaņu price_data");

  it.todo("P2: B2B legacy kredītu expiresAt piemērot atlikumā (isLiveB2bCreditLot)");
});

describe("produkta politika", () => {
  it.todo("lēmums Claude/Nils: cenu un produktu izvēles politika (kuras akcijas, kombinācijas, nākamā sezona)");
});