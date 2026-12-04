import { describe, expect, it } from "vitest";
import { DEALER_ORDER_AMOUNT_MAX_CENTS } from "@/lib/admin-customer-identity";
import { GOOGLE_MAPS_FREE_MONTHLY_UNITS } from "@/lib/admin-costs";
import { B2B_PARTNER_PRICE, B2B_PARTNER_PRICE_CENTS } from "@/lib/b2b-partner-copy";
import { B2B_WALLET_PRODUCTS } from "@/lib/b2b-wallet";
import { BUSINESS_LINK_AMOUNT_CENTS } from "@/lib/business-link";
import {
  CLIENT_LINK_DEFAULT_AMOUNT_CENTS,
  CLIENT_LINK_DEFAULT_VALIDITY_HOURS,
} from "@/lib/client-link";
import { DEALER_DATA_MAX_AMOUNT_CENTS } from "@/lib/dealer-data-job-types";
import { formatEurFromCents } from "@/lib/money-eur";
import { UPSELL_LINK_TTL_MS } from "@/lib/order-upsell";
import { LV_VAT_RATE } from "@/lib/iriss-listings-cost";
import {
  WAYBILL_VALID_MAX_HOURS,
  WAYBILL_VALID_MAX_MS,
} from "@/lib/iriss-waybill-create";
import {
  AUDIT_PRICE_CENTS,
  B2B_AUDIT_TARGET_CENTS,
  BUSINESS_CATALOG_CENTS,
  DEALER_CATALOG_CENTS,
  KOREA_USA_CATALOG_CENTS,
  MINI_CATALOG_CENTS,
} from "@/lib/product-prices";
import { TP5_STRIPE_CHECKOUT_PRODUCT } from "@/lib/test-pricing-5-inline-checkout";
import { MS_PER_DAY, MS_PER_HOUR } from "@/lib/time-units";

/**
 * Reģistrs audita parādam `docs/audits/constants.md` (CONST-001..).
 * 2. solis: īstie testi «Drošajiem» + atlikušie `it.todo` («Lēmums»).
 */
export const CONSTANTS_KNOWN_DEBT_COUNT = 20;

describe("constants audit (2. solis — drošie avoti)", () => {
  it("CONST-001 code: checkout/tp5/client-link audits cena no product-prices", () => {
    expect(CLIENT_LINK_DEFAULT_AMOUNT_CENTS).toBe(AUDIT_PRICE_CENTS);
    expect(TP5_STRIPE_CHECKOUT_PRODUCT.premium.amountCents).toBe(AUDIT_PRICE_CENTS);
    expect(formatEurFromCents(AUDIT_PRICE_CENTS)).toBe("99,99 €");
  });

  it("CONST-002 code: MINI centi tp5 un B2B nav preču modulī", () => {
    expect(TP5_STRIPE_CHECKOUT_PRODUCT.plus.amountCents).toBe(MINI_CATALOG_CENTS);
  });

  it("CONST-003 code: dīlera katalogs tp5 un promo regularCents", () => {
    expect(TP5_STRIPE_CHECKOUT_PRODUCT.dealer.amountCents).toBe(DEALER_CATALOG_CENTS);
  });

  it("CONST-004 code: business centi wallet, saite un B2B audit mērķis", () => {
    expect(B2B_WALLET_PRODUCTS.business.defaultCents).toBe(BUSINESS_CATALOG_CENTS);
    expect(BUSINESS_LINK_AMOUNT_CENTS).toBe(BUSINESS_CATALOG_CENTS);
    expect(B2B_AUDIT_TARGET_CENTS).toBe(BUSINESS_CATALOG_CENTS);
    expect(B2B_PARTNER_PRICE_CENTS.business).toBe(BUSINESS_CATALOG_CENTS);
    expect(B2B_PARTNER_PRICE.business).toBe(formatEurFromCents(BUSINESS_CATALOG_CENTS));
  });

  it("CONST-008: Koreja/ASV tp5 = KOREA_USA_CATALOG_CENTS", () => {
    expect(TP5_STRIPE_CHECKOUT_PRODUCT.koreaUsa.amountCents).toBe(KOREA_USA_CATALOG_CENTS);
  });

  it("CONST-009: admin dīlera max = dealer-data modulis", () => {
    expect(DEALER_ORDER_AMOUNT_MAX_CENTS).toBe(DEALER_DATA_MAX_AMOUNT_CENTS);
  });

  it("CONST-011: vienots EUR formāts partneriem", () => {
    expect(formatEurFromCents(6999)).toBe(B2B_PARTNER_PRICE.business);
  });

  it("CONST-012: LV_VAT_RATE viens avots (0.21)", () => {
    expect(LV_VAT_RATE).toBe(0.21);
  });

  it("CONST-015: Google Maps kvota nosaukta", () => {
    expect(GOOGLE_MAPS_FREE_MONTHLY_UNITS).toBe(10_000);
  });

  it("CONST-016: pavadzīmes 48 h ms no stundām", () => {
    expect(WAYBILL_VALID_MAX_MS).toBe(WAYBILL_VALID_MAX_HOURS * MS_PER_HOUR);
  });

  it("CONST-018: klienta saite noklusējums 48 h", () => {
    expect(CLIENT_LINK_DEFAULT_VALIDITY_HOURS).toBe(48);
  });

  it("CONST-020: piepirkuma TTL 30 dienas", () => {
    expect(UPSELL_LINK_TTL_MS).toBe(30 * MS_PER_DAY);
  });

  it("CONST-028: e-pasta paraugu formāts sakrīt ar AUDIT_PRICE_CENTS", () => {
    expect(formatEurFromCents(AUDIT_PRICE_CENTS)).toBe("99,99 €");
  });
});

describe("constants audit debt", () => {
  it.todo("CONST-001: messages/** AUDITS literāļi nav saistīti ar product-prices");
  it.todo("CONST-002: messages/** MINI literāļi");
  it.todo("CONST-003: messages/** dīlera CTA no 24,99 €");
  it.todo("CONST-004: B2B dealer 19,99 vs B2C 24,99 dokumentācija");
  it.todo("CONST-005: B2B dīlera 1999 / min / 10-pak. 1799 pret B2C 2499");
  it.todo("CONST-006: akcijas 1749 un dealer1999 1999 - black-friday modulis");
  it.todo("CONST-007: BF piepirkums 7999 un admin etiķete >= 7999 nosaukumi");
  it.todo("CONST-010: Telegram grupa 999 centi (900-1000 josla)");
  it.todo("CONST-013: Apify/mēneša un per-run USD - cost-caps, env.example, UI fallback 4.5");
  it.todo("CONST-014: Apify start un per-result USD heuristika dokumentācija");
  it.todo("CONST-017: sagatavošanas SLA 48h / dīlera 24h admin-audit-deadline un FAQ");
  it.todo("CONST-019: klienta atskaites saite CLIENT_REPORT_LINK_TTL_DAYS 30");
  it.todo("CONST-021: checkout rate limit 40 vs operator-order 20 vienā 10 min logā");
  it.todo("CONST-023: admin RAW/PDF/foto augšupielādes byte limiti vienā modulī");
  it.todo("CONST-024: dīlera job retry intervāli dokumentācija");
  it.todo("CONST-025: VIN SCAN un bg job timeout/budžeti ms prefiksi");
  it.todo("CONST-026: izmaksu brīdinājums 80/100 % admin vs IRISS limits 80/95");
  it.todo("CONST-027: Meta Pixel EUR float no checkout centiem");
  it.todo("CONST-029: roundUpsellChargeTo99 biznesa noteikums");
  it.todo("CONST-030: MINI_DEALER_ADDON_CENTS 1999 pret citiem 1999 produktiem");
});