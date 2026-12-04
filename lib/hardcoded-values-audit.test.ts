/**
 * Audits (1. solis): salīdzina cietkodētas vērtības ar kanonisko `lib/order-upsell`, `lib/b2b-wallet`, u.c.
 * Neizlabo produktu kodu - tikai fiksē parādu ar `it.todo` un `HARDCODE_KNOWN_DEBT_COUNT`.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { BUSINESS_LINK_AMOUNT_CENTS, BUSINESS_LINK_PRODUCT_NAME } from "@/lib/business-link";
import {
  CLIENT_LINK_DEFAULT_AMOUNT_CENTS,
  CLIENT_LINK_DEFAULT_PRODUCT,
} from "@/lib/client-link";
import { contactEmail, CONTACT_PHONE_DISPLAY, CONTACT_PHONE_TEL } from "@/lib/contact";
import { getCompanyPublicBrand } from "@/lib/company";
import { DEALER_DATA_MAX_AMOUNT_CENTS, DEALER_DATA_MIN_AMOUNT_CENTS } from "@/lib/dealer-data-job-types";
import { DEALER_SEND_AUDITS_URL } from "@/lib/dealer-send-message";
import {
  formatMarketplaceUsd,
  MARKETPLACE_APIFY_AUTOSCOUT24_USD_PER_RESULT,
  MARKETPLACE_APIFY_MOBILEDE_USD_PER_RESULT,
  MARKETPLACE_APIFY_START_USD,
  MARKETPLACE_DEFAULT_PER_RUN_USD_CAP,
} from "@/lib/marketplace/cost-caps";
import {
  LOGISTICS_MAPS_DAILY_CAP,
  LOGISTICS_MAPS_MONTHLY_CAP,
} from "@/lib/iriss-logistics-maps-quota";
import { DEALER_NO_DATA_AUDIT_CTA_URL } from "@/lib/messages/shared-blocks";
import { B2B_WALLET_PRODUCTS } from "@/lib/b2b-wallet";
import {
  AUDIT_PRICE_CENTS,
  B2B_AUDIT_TARGET_CENTS,
  DEALER_CATALOG_CENTS,
  formatEurFromCents,
  MINI_CATALOG_CENTS,
} from "@/lib/order-upsell";
import { buildPublicOrderPasutitUrl } from "@/lib/public-order-vin-prefill";
import { PUBLIC_SERVICE_OFFERS } from "@/lib/seo-offers";
import { TEST_PRICING_PLANS } from "@/lib/test-pricing-plans";

/** `it.todo` sarakstā zemāk - jāatjauno, kad kāds parāds novērsts. */
export const HARDCODE_KNOWN_DEBT_COUNT = 6;

const REPO = join(__dirname, "..");

function readRepo(rel: string): string {
  return readFileSync(join(REPO, rel), "utf8");
}

function readJson<T>(rel: string): T {
  return JSON.parse(readRepo(rel)) as T;
}

function centsToSchemaDot(cents: number): string {
  return (cents / 100).toFixed(2);
}

function legalLv52Body(): string {
  const legal = readJson<{ Legal: { termsSections: { body: string }[] } }>("messages/lv/legal.json");
  return legal.Legal.termsSections.find((s) => s.body.includes("5.2."))?.body ?? "";
}

describe("hardcoded values audit (saskaņotas vietas)", () => {
  it("B2C kataloga centi sakrīt ar LV lietošanas noteikumu 5.2 tekstu", () => {
    const body = legalLv52Body();
    expect(body).toContain(formatEurFromCents(DEALER_CATALOG_CENTS));
    expect(body).toContain(formatEurFromCents(MINI_CATALOG_CENTS));
    expect(body).toContain(formatEurFromCents(AUDIT_PRICE_CENTS));
  });

  it("B2B minimālās cenas sakrīt ar partnera legal 2.3 un wallet minCents", () => {
    const partnerLegal = readJson<{ Legal: { partnerTermsSections: { body: string }[] } }>(
      "messages/lv/legal.json",
    );
    const body = partnerLegal.Legal.partnerTermsSections.find((s) => s.body.includes("2.3."))?.body ?? "";
    expect(body).toContain(formatEurFromCents(B2B_WALLET_PRODUCTS.business.minCents));
    expect(body).toContain(formatEurFromCents(B2B_WALLET_PRODUCTS.dealer_pro.minCents));
    expect(BUSINESS_LINK_AMOUNT_CENTS).toBe(B2B_WALLET_PRODUCTS.business.minCents);
    expect(B2B_AUDIT_TARGET_CENTS).toBe(B2B_WALLET_PRODUCTS.business.minCents);
  });

  it("FAQ lv/de/ru izmanto LV komatu formātu «X,XX €»", () => {
    const prices = [
      formatEurFromCents(AUDIT_PRICE_CENTS),
      formatEurFromCents(DEALER_CATALOG_CENTS),
    ];
    for (const locale of ["lv", "de", "ru"] as const) {
      const raw = readRepo(`messages/${locale}/faq.json`);
      for (const p of prices) {
        expect(raw).toContain(p);
      }
    }
  });

  it("test-pricing dealer un premium centi sakrīt ar order-upsell", () => {
    const dealer = TEST_PRICING_PLANS.find((p) => p.id === "dealer");
    const premium = TEST_PRICING_PLANS.find((p) => p.id === "premium");
    expect(dealer?.amountCents).toBe(DEALER_CATALOG_CENTS);
    expect(premium?.amountCents).toBe(AUDIT_PRICE_CENTS);
  });

  it("seo-offers JSON-LD cenas (punkta formāts) atbilst order-upsell centiem", () => {
    const byId = Object.fromEntries(PUBLIC_SERVICE_OFFERS.map((o) => [o.id, o]));
    expect(byId.audits?.price).toBe(centsToSchemaDot(AUDIT_PRICE_CENTS));
    expect(byId.dealer?.price).toBe(centsToSchemaDot(DEALER_CATALOG_CENTS));
  });

  it("klienta saite un produkta noklusējums = AUDITS katalogs", () => {
    expect(CLIENT_LINK_DEFAULT_AMOUNT_CENTS).toBe(AUDIT_PRICE_CENTS);
    expect(CLIENT_LINK_DEFAULT_PRODUCT).toBe("PROVIN AUDITS");
    expect(BUSINESS_LINK_PRODUCT_NAME).toBe("PROVIN BUSINESS");
  });

  it("dīlera cenu josla atbilst DEALER_DATA_MIN/MAX centiem", () => {
    expect(DEALER_DATA_MIN_AMOUNT_CENTS).toBe(1100);
    expect(DEALER_DATA_MAX_AMOUNT_CENTS).toBe(3000);
    expect(DEALER_CATALOG_CENTS).toBeGreaterThanOrEqual(DEALER_DATA_MIN_AMOUNT_CENTS);
    expect(DEALER_CATALOG_CENTS).toBeLessThanOrEqual(DEALER_DATA_MAX_AMOUNT_CENTS);
  });

  it("publiskā pasūtījuma saite izmanto www.provin.lv izcelsmi", () => {
    expect(buildPublicOrderPasutitUrl("ZZ999999999ZZZZZZ", "lv", "https://www.provin.lv")).toBe(
      "https://www.provin.lv/lv/pasutit?vin=ZZ999999999ZZZZZZ",
    );
  });

  it("zīmols un kontakti - viens avots contact.ts / company.ts", () => {
    expect(getCompanyPublicBrand()).toBe("PROVIN.LV");
    expect(contactEmail()).toBe("info@provin.lv");
    expect(CONTACT_PHONE_TEL).toBe("+37129502039");
    expect(CONTACT_PHONE_DISPLAY).toBe("+371 29 502 039");
  });

  it("IRISS Maps un Apify izmaksu konstantes - viens modulis cost-caps / maps-quota", () => {
    expect(LOGISTICS_MAPS_MONTHLY_CAP).toBe(10_000);
    expect(LOGISTICS_MAPS_DAILY_CAP).toBe(320);
    expect(MARKETPLACE_APIFY_START_USD).toBe(0.005);
    expect(MARKETPLACE_APIFY_MOBILEDE_USD_PER_RESULT).toBe(0.00059);
    expect(MARKETPLACE_APIFY_AUTOSCOUT24_USD_PER_RESULT).toBe(0.00049);
    expect(MARKETPLACE_DEFAULT_PER_RUN_USD_CAP).toBe(0.5);
    expect(formatMarketplaceUsd(4.5)).toBe("4,50 $");
    expect(formatMarketplaceUsd(0.25)).toBe("0,25 $");
  });

  it("legacy `/api/checkout` izmanto AUDIT_PRICE_CENTS, ne lokālu 9999", () => {
    const route = readRepo("app/api/checkout/route.ts");
    expect(route).toContain("AUDIT_PRICE_CENTS");
    expect(route).not.toMatch(/AUDIT_UNIT_AMOUNT_CENTS\s*=\s*9999/);
    expect(route).not.toMatch(/unit_amount:\s*9999/);
  });

  it("dealer-data-client-email noklusējuma summa = DEALER_CATALOG_CENTS", () => {
    const src = readRepo("lib/dealer-data-client-email.ts");
    expect(src).toContain("formatEurFromCents(DEALER_CATALOG_CENTS)");
    expect(src).not.toMatch(/return a \|\| "24,99 €"/);
  });

  it("ClientReportLinkView kontakti no contact.ts", () => {
    const view = readRepo("components/client-report-link/ClientReportLinkView.tsx");
    expect(view).toContain("contactEmail");
    expect(view).toContain("CONTACT_PHONE_DISPLAY");
    expect(view).toContain("contactTelHref");
    expect(view).not.toMatch(/href="mailto:info@provin\.lv"/);
  });

  it("messages/ nav garo domuzīmju (klientu teksts)", () => {
    for (const locale of ["lv", "en", "de", "ru"] as const) {
      const dir = join(REPO, "messages", locale);
      const files = ["faq.json", "legal.json", "pricing.json", "hero.json", "order.json"] as const;
      for (const f of files) {
        const text = readFileSync(join(dir, f), "utf8");
        expect(text, `${locale}/${f}`).not.toMatch(/[—–]/);
      }
    }
  });
});

describe("hardcoded values audit (zināms parāds, 2. solis)", () => {
  it("HARDCODE_KNOWN_DEBT_COUNT atbilst it.todo skaitam šajā failā", () => {
    const src = readRepo("lib/hardcoded-values-audit.test.ts");
    const todos = (src.match(/\bit\.todo\(/g) ?? []).length;
    expect(todos).toBe(HARDCODE_KNOWN_DEBT_COUNT);
  });

  it.todo(
    "P2: dīlera «nav datu» CTA URL sakrist ar admin Sūtīt audits saiti (shared-blocks vs dealer-send-message)",
    () => {
      expect(DEALER_NO_DATA_AUDIT_CTA_URL).toBe(DEALER_SEND_AUDITS_URL);
    },
  );

  it.todo(
    "P2: seo-offers dīlera SKU nosaukums sakrist ar juridisko produkta nosaukumu (lēmums Claude/Nils)",
    () => {
      const dealer = PUBLIC_SERVICE_OFFERS.find((o) => o.id === "dealer");
      expect(dealer?.sku).toContain("Oficiāl");
    },
  );

  it.todo(
    "P3: pricing/hero «no 24,99 €» uz AUDITS kartītēm - vai apzināts «no» zemākā produkta (lēmums Claude/Nils)",
    () => {
      const pricing = readJson<{ Pricing: { comparisonAuditCta: string } }>("messages/lv/pricing.json");
      expect(pricing.Pricing.comparisonAuditCta).toContain(formatEurFromCents(AUDIT_PRICE_CENTS));
    },
  );

  it.todo(
    "P1: test-pricing MINI 19,99 € vs kataloga MINI_CATALOG 39,99 € - vienot cenu avotu (lēmums Claude/Nils)",
    () => {
      const mini = TEST_PRICING_PLANS.find((p) => p.id === "mini");
      expect(mini?.amountCents).toBe(MINI_CATALOG_CENTS);
    },
  );

  it.todo(
    "P2: production obligāti NEXT_PUBLIC_COMPANY_* (fallback paliek tikai dev; lēmums Claude/Nils)",
    () => {
      expect(readRepo("lib/company.ts")).toContain("isComplete");
    },
  );

  it.todo(
    "P3: messages/en FAQ cenu formāts «€99.99» sakrist ar LV «99,99 €» (lēmums Claude/Nils)",
    () => {
      const en = readRepo("messages/en/faq.json");
      expect(en).toContain(formatEurFromCents(AUDIT_PRICE_CENTS));
    },
  );
});