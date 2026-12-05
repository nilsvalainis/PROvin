import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildServiceOffersJsonLd } from "@/lib/seo-json-ld";
import { PUBLIC_SERVICE_OFFERS } from "@/lib/seo-offers";
import { getTp5MobileServices } from "@/lib/test-pricing-5-mobile";
import {
  CANONICAL_B2C_CHECKOUT_CENTS,
  PRICE_CONSISTENCY_SERVER_SNAPSHOT,
  formatLvEuroFromCents,
  hiddenMiniPlanCatalogCents,
  jsonLdOfferCents,
  jsonLdPriceFromCents,
  legacyAuditCheckoutRouteCents,
  parseEuroTextToCents,
  textContainsCentsPrice,
  tp5StripeProductCents,
} from "@/lib/product-price-consistency";

const REPO = process.cwd();
const LOCALES = ["lv", "en", "de", "ru"] as const;

function readMessageJson(locale: string, ns: string): unknown {
  return JSON.parse(fs.readFileSync(path.join(REPO, "messages", locale, `${ns}.json`), "utf8"));
}

function legalTermsBody(locale: string): string {
  const doc = readMessageJson(locale, "legal") as {
    Legal: { termsSections: { body: string }[] };
  };
  return (
    (doc.Legal?.termsSections ?? []).find((s) => s.body.includes("5.2.") && /MINI|mini/i.test(s.body))?.body ?? ""
  );
}

function partnerLegalBody(locale: string): string {
  const doc = readMessageJson(locale, "legal") as {
    Legal: { partnerTermsSections?: { title: string; body: string }[] };
  };
  return (
    (doc.Legal?.partnerTermsSections ?? []).find((s) => /2\.\s*Pakalpoj|2\.\s*Service|2\.\s*Leist|2\.\s*Услуг/i.test(s.title))
      ?.body ?? ""
  );
}

describe("product-price-consistency (servera avoti)", () => {
  it("TP5 Stripe `price_data` sakrīt ar order-upsell katalogu (MINI/AUDITS/dīleris)", () => {
    expect(tp5StripeProductCents("plus")).toBe(CANONICAL_B2C_CHECKOUT_CENTS.mini);
    expect(tp5StripeProductCents("premium")).toBe(CANONICAL_B2C_CHECKOUT_CENTS.audits);
    expect(tp5StripeProductCents("dealer")).toBe(CANONICAL_B2C_CHECKOUT_CENTS.dealer);
  });

  it("legacy `/api/checkout` AUDITS = 99,99 €", () => {
    expect(legacyAuditCheckoutRouteCents()).toBe(9999);
  });

  it("B2B partneru un Business saites noklusējums = 69,99 €", () => {
    expect(PRICE_CONSISTENCY_SERVER_SNAPSHOT.b2b.partnerBusinessCents).toBe(6999);
    expect(PRICE_CONSISTENCY_SERVER_SNAPSHOT.links.businessLinkCents).toBe(6999);
  });
});

describe("JSON-LD Service offers pret serveri", () => {
  it("katram publiskajam piedāvājumam `offers.price` = kanoniskie centi", () => {
    for (const offer of PUBLIC_SERVICE_OFFERS) {
      const expected = CANONICAL_B2C_CHECKOUT_CENTS[offer.id];
      expect(jsonLdOfferCents(offer), offer.id).toBe(expected);
      expect(offer.price, offer.id).toBe(jsonLdPriceFromCents(expected));
    }
  });

  it("buildServiceOffersJsonLd emitē tās pašas cenas", () => {
    const ld = buildServiceOffersJsonLd(
      "lv",
      { mini: "M", audits: "A", dealer: "D" },
      { mini: "a", audits: "b", dealer: "c" },
    );
    const prices = ld.itemListElement.map((row) => row.item.offers.price);
    const expected = PUBLIC_SERVICE_OFFERS.map((o) => jsonLdPriceFromCents(CANONICAL_B2C_CHECKOUT_CENTS[o.id]));
    expect(prices).toEqual(expected);
  });
});

describe("i18n fiksētas B2C cenas (FAQ + lietošanas noteikumi 5.2)", () => {
  it.each(LOCALES)("%s: FAQ AUDITS un dīlera dati", (locale) => {
    const faq = readMessageJson(locale, "faq") as { Faq: { items: { a: string }[] } };
    const items = faq.Faq?.items ?? [];
    const audits = items.find((i) => /PROVIN AUDITS/i.test(i.a));
    const dealer = items.find((i) => /dīler|Händler|дилер|dealer/i.test(i.a) && /24|24,99|24\.99/.test(i.a));
    expect(audits?.a && textContainsCentsPrice(audits.a, CANONICAL_B2C_CHECKOUT_CENTS.audits)).toBe(true);
    expect(dealer?.a && textContainsCentsPrice(dealer.a, CANONICAL_B2C_CHECKOUT_CENTS.dealer)).toBe(true);
  });

  it.each(LOCALES)("%s: lietošanas noteikumi 5.2 (MINI, AUDITS, dīleris)", (locale) => {
    const body = legalTermsBody(locale);
    expect(body.length).toBeGreaterThan(50);
    expect(textContainsCentsPrice(body, CANONICAL_B2C_CHECKOUT_CENTS.dealer)).toBe(true);
    expect(textContainsCentsPrice(body, CANONICAL_B2C_CHECKOUT_CENTS.mini)).toBe(true);
    expect(textContainsCentsPrice(body, CANONICAL_B2C_CHECKOUT_CENTS.audits)).toBe(true);
  });

  it.each(LOCALES)("%s: VIN dekodera atbloķēšanas CTA = AUDITS cena", (locale) => {
    const doc = readMessageJson(locale, "vinCheck") as { VinDecoder: { ctaUnlock: string } };
    const cta = doc.VinDecoder?.ctaUnlock ?? "";
    expect(textContainsCentsPrice(cta, CANONICAL_B2C_CHECKOUT_CENTS.audits)).toBe(true);
  });

  it.each(LOCALES)("%s: misc orderBarCta = AUDITS cena", (locale) => {
    const doc = readMessageJson(locale, "misc") as { Misc: { orderBarCta: string } };
    const cta = doc.Misc?.orderBarCta ?? "";
    expect(textContainsCentsPrice(cta, CANONICAL_B2C_CHECKOUT_CENTS.audits)).toBe(true);
  });
});

describe("i18n TP5 mobilās kartītes (lv) pret Stripe centiem", () => {
  it("mini / audits / dealer / koreaUsa cenu etiķetes", () => {
    const services = getTp5MobileServices("lv");
    const byId = Object.fromEntries(services.map((s) => [s.id, s]));
    expect(parseEuroTextToCents(byId.mini!.price)).toBe(CANONICAL_B2C_CHECKOUT_CENTS.mini);
    expect(parseEuroTextToCents(byId.audits!.price)).toBe(CANONICAL_B2C_CHECKOUT_CENTS.audits);
    expect(parseEuroTextToCents(byId.dealer!.price)).toBe(CANONICAL_B2C_CHECKOUT_CENTS.dealer);
    expect(parseEuroTextToCents(byId.koreaUsa!.price)).toBe(CANONICAL_B2C_CHECKOUT_CENTS.korea_usa);
  });
});

describe("zināmas neatbilstības (it.todo – labot atsevišķā PR)", () => {
  it.todo(
    "PROVIN SELECT: messages/*/provinSelect.json rāda 49,99 €, bet `/api/checkout` ar `provin_select` atgriež 404 un nav `*_CENTS` konstantes (sk. docs/atskaites/cenu-konsekvence-2026-12.md)",
  );

  it.todo(
    "test-pricing-plans planId `mini` = 19,99 € (1999) vs publiskais MINI/PLUS checkout 39,99 € (3999) – slēpts plāns, dokumentēt vai vienot (sk. atskaite)",
    () => {
      const hidden = hiddenMiniPlanCatalogCents();
      expect(hidden).toBe(1999);
      expect(hidden).not.toBe(CANONICAL_B2C_CHECKOUT_CENTS.mini);
    },
  );

  it("B2B partneru «no 14,99 €» = dealer_pro minimālā makā cena (ne publiskā 19,99 €)", () => {
    const minPro = PRICE_CONSISTENCY_SERVER_SNAPSHOT.b2b.walletDealerProMinCents;
    expect(minPro).toBe(1499);
    for (const locale of LOCALES) {
      const body = partnerLegalBody(locale);
      expect(textContainsCentsPrice(body, minPro, { allowFromPrefix: true })).toBe(true);
      const partner = readMessageJson(locale, "partner") as {
        Partner: { landingPacks?: { price: string }[] };
      };
      const dealerCard = partner.Partner?.landingPacks?.[1];
      expect(dealerCard?.price && textContainsCentsPrice(dealerCard.price, minPro, { allowFromPrefix: true })).toBe(
        true,
      );
    }
    expect(formatLvEuroFromCents(PRICE_CONSISTENCY_SERVER_SNAPSHOT.b2b.partnerDealerCents)).toBe("19,99 €");
  });
});