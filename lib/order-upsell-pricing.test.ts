import { describe, expect, it } from "vitest";
import {
  BF_DEALER_TO_AUDIT_CHARGE_CENTS,
  dealerToAuditPricing,
  dealerToAuditTargetCents,
  formatEurFromCents,
  isBlackFridayDealerOrder,
  isOfferExpired,
} from "@/lib/order-upsell";
import { BLACK_FRIDAY_END_EXCLUSIVE_MS, BLACK_FRIDAY_START_MS } from "@/lib/promo/black-friday";

describe("formatEurFromCents", () => {
  it("formatē ar komatu un eiro, atbalsta negatīvu", () => {
    expect(formatEurFromCents(2499)).toBe("24,99 €");
    expect(formatEurFromCents(99)).toBe("0,99 €");
    expect(formatEurFromCents(-150)).toBe("-1,50 €");
    expect(formatEurFromCents(100005)).toBe("1000,05 €");
  });
});

describe("dealerToAuditTargetCents", () => {
  it("B2B 69,99 €, B2C 99,99 €", () => {
    expect(dealerToAuditTargetCents(false)).toBe(9999);
    expect(dealerToAuditTargetCents(true)).toBe(6999);
  });
});

describe("dealerToAuditPricing", () => {
  it("noapaļo piemaksu uz X,99", () => {
    const q = dealerToAuditPricing({ priorCents: 2499, b2b: false });
    expect(q).toEqual({ priorCents: 2499, chargeCents: 7499, targetCents: 9998 });
  });

  it("null, ja jau samaksāts >= mērķis", () => {
    expect(dealerToAuditPricing({ priorCents: 9999 })).toBeNull();
  });

  it("Black Friday fiksētā piemaksa", () => {
    const created = Math.floor((BLACK_FRIDAY_START_MS + 3600_000) / 1000);
    const q = dealerToAuditPricing({
      priorCents: 1749,
      promo: "bf2026",
      createdUnix: created,
    });
    expect(q?.chargeCents).toBe(BF_DEALER_TO_AUDIT_CHARGE_CENTS);
  });
});

describe("isBlackFridayDealerOrder", () => {
  it("promo metadata vai 17,49 € akcijas logā", () => {
    const mid = Math.floor((BLACK_FRIDAY_START_MS + BLACK_FRIDAY_END_EXCLUSIVE_MS) / 2000);
    expect(isBlackFridayDealerOrder({ promo: "bf2026" })).toBe(true);
    expect(isBlackFridayDealerOrder({ amountTotalCents: 1749, createdUnix: mid })).toBe(true);
    expect(isBlackFridayDealerOrder({ amountTotalCents: 1749, createdUnix: 1 })).toBe(false);
  });
});

describe("isOfferExpired", () => {
  it("beidzies termiņš", () => {
    expect(isOfferExpired("2020-01-01T00:00:00.000Z", Date.parse("2026-01-01"))).toBe(true);
    expect(isOfferExpired("2099-01-01T00:00:00.000Z", Date.parse("2026-01-01"))).toBe(false);
    expect(isOfferExpired("nav-datums")).toBe(true);
  });
});