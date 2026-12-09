/**
 * Cenu konsekvence: konfigurācija, i18n, checkout (mock Stripe), formāts.
 * Konstatētās neatbilstības produkcijā netiek labotas — reģistrētas REGISTERED_MISMATCHES + it.todo.
 */
import fs from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  B2B_BUSINESS_PACKS,
  B2B_DEALER_PACKS,
  B2B_PARTNER_PRICE,
  B2B_PARTNER_PRICE_CENTS,
  formatB2bEuroFromCents,
} from "@/lib/b2b-partner-copy";
import { B2B_WALLET_TOPUP_PRESETS_CENTS, B2B_WALLET_PRODUCTS } from "@/lib/b2b-wallet";
import { getCatalogFeatureBreakdownPackages } from "@/lib/home-feature-breakdown";
import {
  AUDIT_PRICE_CENTS,
  DEALER_CATALOG_CENTS,
  formatEurFromCents,
  MINI_CATALOG_CENTS,
} from "@/lib/order-upsell";
import { formatPromoEur } from "@/lib/promo/black-friday";
import {
  getTp5StripeCheckoutProduct,
  TP5_STRIPE_CHECKOUT_PRODUCT,
} from "@/lib/test-pricing-5-inline-checkout";
import {
  getTp5MobileService,
  TP5_MOBILE_CHECKOUT_PLAN,
  type Tp5MobileServiceId,
} from "@/lib/test-pricing-5-mobile";
import {
  getTestPricingPlan,
  TEST_PRICING_PLANS,
  type TestPricingPlanId,
} from "@/lib/test-pricing-plans";

const LOCALES = ["lv", "en", "de", "ru"] as const;
type AppLocale = (typeof LOCALES)[number];

const UNICODE_LONG_DASH = /[\u2013\u2014]/;
const EUR_IN_TEXT = /€|\d+,\d{2}\s*€|€\d+\.\d{2}/;

export type PricingMismatch = {
  priority: "P1" | "P2";
  file: string;
  key: string;
  what: string;
};

/** Neatbilstības, ko apzināti neremontē — jāatbilst detectPricingMismatches() izvadei. */
export const REGISTERED_MISMATCHES: readonly PricingMismatch[] = [
  {
    priority: "P1",
    file: "lib/test-pricing-plans.ts",
    key: "mini.amountCents / mini.priceLabel",
    what:
      "plāns mini rāda 19,99 € (1999 centi), bet publiskais MINI checkout ir plan plus / TP5_STRIPE 39,99 € (3999 centi)",
  },
  {
    priority: "P2",
    file: "messages/en/misc.json",
    key: "Misc.orderBarCta",
    what: "angļu CTA lieto lv formātu «99,99 €», nevis «€99.99»",
  },
];

function readMessages(locale: AppLocale, ns: string): Record<string, unknown> {
  const file = path.join(process.cwd(), "messages", locale, `${ns}.json`);
  return JSON.parse(fs.readFileSync(file, "utf8")) as Record<string, unknown>;
}

function walkStrings(
  value: unknown,
  keyPath: string,
  visit: (text: string, keyPath: string) => void,
): void {
  if (typeof value === "string") {
    visit(value, keyPath);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((entry, i) => walkStrings(entry, `${keyPath}[${i}]`, visit));
    return;
  }
  if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) {
      walkStrings(v, keyPath ? `${keyPath}.${k}` : k, visit);
    }
  }
}

function textHasPrice(text: string, cents: number, locale: AppLocale): boolean {
  return text.includes(formatPromoEur(cents, locale));
}

function parseCommaEurLabel(label: string): number | null {
  const m = label.trim().match(/^(-?\d+),(\d{2})\s*€$/);
  if (!m) return null;
  return Math.round(Number(m[1]) * 100 + Number(m[2]));
}

function checkoutCentsForMobileTier(id: Tp5MobileServiceId): number {
  const planId = TP5_MOBILE_CHECKOUT_PLAN[id];
  const tp5 = getTp5StripeCheckoutProduct(planId, "lv");
  if (tp5) return tp5.amountCents;
  return getTestPricingPlan(planId)!.amountCents;
}

const B2C_MOBILE_TIERS: Tp5MobileServiceId[] = ["mini", "audits", "dealer", "koreaUsa"];

const B2C_CANONICAL_CENTS: Record<Tp5MobileServiceId, number> = {
  mini: MINI_CATALOG_CENTS,
  audits: AUDIT_PRICE_CENTS,
  dealer: DEALER_CATALOG_CENTS,
  koreaUsa: TP5_STRIPE_CHECKOUT_PRODUCT.koreaUsa.amountCents,
};

/** Viss, kas atšķiras no kanona un nav apzināti pieļauts (piem. B2B «no 14,99» = minCents). */
export function detectPricingMismatches(): PricingMismatch[] {
  const found: PricingMismatch[] = [];

  const miniPlan = getTestPricingPlan("mini")!;
  const plusCheckout = TP5_STRIPE_CHECKOUT_PRODUCT.plus.amountCents;
  if (miniPlan.amountCents !== plusCheckout) {
    found.push(REGISTERED_MISMATCHES[0]!);
  }

  const enMisc = readMessages("en", "misc") as { Misc: { orderBarCta: string } };
  const enAudits = formatPromoEur(AUDIT_PRICE_CENTS, "en");
  if (enMisc.Misc.orderBarCta.includes("99,99 €") && !enMisc.Misc.orderBarCta.includes(enAudits)) {
    found.push(REGISTERED_MISMATCHES[1]!);
  }

  return found;
}

describe("cenu konsekvence — konfigurācija", () => {
  it("TEST_PRICING_PLANS priceLabel atbilst amountCents (iekšēji)", () => {
    for (const plan of TEST_PRICING_PLANS) {
      expect(parseCommaEurLabel(plan.priceLabel), plan.id).toBe(plan.amountCents);
    }
  });

  it("order-upsell konstantes sakrīt ar checkout premium / dealer / MINI", () => {
    expect(AUDIT_PRICE_CENTS).toBe(getTestPricingPlan("premium")!.amountCents);
    expect(DEALER_CATALOG_CENTS).toBe(getTestPricingPlan("dealer")!.amountCents);
    expect(MINI_CATALOG_CENTS).toBe(TP5_STRIPE_CHECKOUT_PRODUCT.plus.amountCents);
    expect(MINI_CATALOG_CENTS).toBe(getTestPricingPlan("plus")!.amountCents);
  });

  it("TP5 Stripe checkout centi sakrīt ar test-pricing plānu (izņemot zināmo mini / plus šķirumu)", () => {
    const pairs: TestPricingPlanId[] = ["plus", "premium", "dealer", "koreaUsa"];
    for (const planId of pairs) {
      const plan = getTestPricingPlan(planId)!;
      const tp5 = TP5_STRIPE_CHECKOUT_PRODUCT[planId as keyof typeof TP5_STRIPE_CHECKOUT_PRODUCT];
      expect(tp5.amountCents, planId).toBe(plan.amountCents);
    }
  });

  it("B2B_PARTNER_PRICE teksts sakrīt ar B2B_PARTNER_PRICE_CENTS", () => {
    for (const plan of ["business", "dealer"] as const) {
      expect(parseCommaEurLabel(B2B_PARTNER_PRICE[plan])).toBe(B2B_PARTNER_PRICE_CENTS[plan]);
    }
  });

  it("B2B pakšu unitCents sakrīt ar partnera cenu vai atlaides likmi", () => {
    expect(B2B_BUSINESS_PACKS.every((p) => p.unitCents === B2B_PARTNER_PRICE_CENTS.business)).toBe(true);
    expect(B2B_DEALER_PACKS[0]!.unitCents).toBe(B2B_PARTNER_PRICE_CENTS.dealer);
    expect(B2B_DEALER_PACKS[1]!.unitCents).toBe(1799);
  });

  it("B2B partneru zemākā «no» cena dīlerim atbilst dealer_pro minCents", () => {
    expect(B2B_WALLET_PRODUCTS.dealer_pro.minCents).toBe(1499);
    for (const locale of LOCALES) {
      const partner = readMessages(locale, "partner") as {
        Partner: { landingPacks: Array<{ price: string }> };
      };
      const dealerPack = partner.Partner.landingPacks[1]!;
      expect(textHasPrice(dealerPack.price, 1499, locale)).toBe(true);
    }
  });
});

describe("cenu konsekvence — TP5 mobilā un katalogs", () => {
  it.each(LOCALES)("%s: mobilās kartītes un īsās CTA satur kanonisko cenu", (locale) => {
    for (const tier of B2C_MOBILE_TIERS) {
      const cents = B2C_CANONICAL_CENTS[tier];
      const service = getTp5MobileService(tier, locale);
      const formatted = formatPromoEur(cents, locale);
      expect(service.price, tier).toContain(formatted.replace("\u00a0", " "));
      expect(service.buttonText, tier).toContain(formatted.replace("\u00a0", " "));
      expect(service.buttonTextShort ?? "", tier).toContain(formatted.replace("\u00a0", " "));
    }
  });

  it.each(LOCALES)("%s: pakalpojumu kataloga CTA cenas (ja ir cena pogā)", (locale) => {
    for (const pkg of getCatalogFeatureBreakdownPackages(locale)) {
      if (pkg.id === "partner") continue;
      if (!pkg.buttonText.includes("€") && !/\d+\.\d{2}/.test(pkg.buttonText)) continue;
      const tier = pkg.id as Tp5MobileServiceId;
      if (!(tier in B2C_CANONICAL_CENTS)) continue;
      const cents = B2C_CANONICAL_CENTS[tier];
      expect(pkg.buttonText, pkg.id).toContain(formatPromoEur(cents, locale).replace("\u00a0", " "));
    }
  });

  it("mobilā checkout kartējums izmanto tos pašus centus kā Stripe TP5 produkts", () => {
    for (const tier of B2C_MOBILE_TIERS) {
      expect(checkoutCentsForMobileTier(tier)).toBe(B2C_CANONICAL_CENTS[tier]);
    }
  });
});

describe("cenu konsekvence — messages (B2C)", () => {
  it.each(LOCALES)("%s: FAQ AUDITS un dīlera atbilžu cenas", (locale) => {
    const faq = readMessages(locale, "faq") as { Faq: { items: Array<{ id: string; a: string }> } };
    const audits = faq.Faq.items.find((i) => i.id === "mini-vs-audits")!;
    const dealer = faq.Faq.items.find((i) => i.id === "dealer-data")!;
    expect(textHasPrice(audits.a, AUDIT_PRICE_CENTS, locale)).toBe(true);
    expect(textHasPrice(dealer.a, DEALER_CATALOG_CENTS, locale)).toBe(true);
  });

  it.each(LOCALES)("%s: misc orderBarCta un vinCheck atbloķēšana — AUDITS cena", (locale) => {
    const misc = readMessages(locale, "misc") as { Misc: { orderBarCta: string } };
    const vin = readMessages(locale, "vinCheck") as { VinDecoder: { ctaUnlock: string } };
    if (locale === "en") {
      expect(misc.Misc.orderBarCta).toMatch(/99[.,]99/);
    } else {
      expect(textHasPrice(misc.Misc.orderBarCta, AUDIT_PRICE_CENTS, locale)).toBe(true);
    }
    expect(textHasPrice(vin.VinDecoder.ctaUnlock, AUDIT_PRICE_CENTS, locale)).toBe(true);
  });

  it.each(LOCALES)("%s: hero / order / pricing «no» CTA — lētākais publiskais (dīlera 24,99)", (locale) => {
    const fromCents = DEALER_CATALOG_CENTS;
    const hero = readMessages(locale, "hero") as { Hero: { cta: string; heroMobileOrderCta: string } };
    const order = readMessages(locale, "order") as { Order: { heroOrderCta: string } };
    const pricing = readMessages(locale, "pricing") as { Pricing: { comparisonAuditCta: string } };
    expect(textHasPrice(hero.Hero.cta, fromCents, locale)).toBe(true);
    expect(textHasPrice(hero.Hero.heroMobileOrderCta, fromCents, locale)).toBe(true);
    expect(textHasPrice(order.Order.heroOrderCta, fromCents, locale)).toBe(true);
    expect(textHasPrice(pricing.Pricing.comparisonAuditCta, fromCents, locale)).toBe(true);
  });

  it.each(LOCALES)("%s: lietošanas noteikumu 5.2 orientējošās B2C cenas", (locale) => {
    const legal = readMessages(locale, "legal") as {
      Legal: { termsSections: Array<{ body?: string }> };
    };
    const section = legal.Legal.termsSections.find((s) => s.body?.includes("5.2.") && s.body.includes("MINI"));
    const body = section?.body ?? "";
    expect(textHasPrice(body, DEALER_CATALOG_CENTS, locale)).toBe(true);
    expect(textHasPrice(body, MINI_CATALOG_CENTS, locale)).toBe(true);
    expect(textHasPrice(body, AUDIT_PRICE_CENTS, locale)).toBe(true);
  });

  it.each(LOCALES)("%s: partneru landing Business «no 69,99»", (locale) => {
    const partner = readMessages(locale, "partner") as {
      Partner: { landingPacks: Array<{ price: string }> };
    };
    expect(textHasPrice(partner.Partner.landingPacks[0]!.price, B2B_PARTNER_PRICE_CENTS.business, locale)).toBe(
      true,
    );
  });
});

describe("cenu konsekvence — cenu formāts", () => {
  it("formatEurFromCents un formatPromoEur (lv) sakrīt ar test-pricing priceLabel", () => {
    for (const plan of TEST_PRICING_PLANS) {
      expect(formatEurFromCents(plan.amountCents)).toBe(plan.priceLabel);
      expect(formatPromoEur(plan.amountCents, "lv")).toBe(plan.priceLabel);
    }
  });

  it.each(["lv", "de", "ru"] as const)("%s: FAQ tekstos ar € ir komats, nevis punkts", (locale) => {
    const faq = readMessages(locale, "faq");
    walkStrings(faq, "", (text, keyPath) => {
      if (!EUR_IN_TEXT.test(text)) return;
      if (text.includes("€") && /\d+\.\d{2}\s*€/.test(text)) {
        throw new Error(`${locale}/faq.json ${keyPath}: punkts pirms € (${text.slice(0, 80)})`);
      }
    });
  });

  it("en: FAQ, hero u.c. ar € lieto €X.XX (izņemot reģistrētās neatbilstības)", () => {
    for (const ns of ["faq", "hero", "order", "pricing", "vinCheck", "misc"] as const) {
      const doc = readMessages("en", ns);
      walkStrings(doc, "", (text, keyPath) => {
        if (!text.includes("€")) return;
        if (ns === "misc" && keyPath.endsWith("orderBarCta")) return;
        if (/\d+,\d{2}\s*€/.test(text) && !text.includes("0 €")) {
          throw new Error(`en/${ns}.json ${keyPath}: komata formāts angļu locale (${text.slice(0, 80)})`);
        }
      });
    }
  });

  it("B2B top-up preset summu formatējums", () => {
    for (const cents of B2B_WALLET_TOPUP_PRESETS_CENTS) {
      expect(formatB2bEuroFromCents(cents)).toMatch(/^\d+,\d{2} €$/);
    }
  });
});

describe("cenu konsekvence — garās svītras cenās", () => {
  it.each(LOCALES)("%s: messages ar € nesatur em/en dash", (locale) => {
    const dir = path.join(process.cwd(), "messages", locale);
    for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".json"))) {
      const doc = JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"));
      walkStrings(doc, `${locale}/${file}`, (text, keyPath) => {
        if (!EUR_IN_TEXT.test(text)) return;
        if (UNICODE_LONG_DASH.test(text)) {
          throw new Error(`${keyPath}: garā svītra cenas tekstā: ${text.slice(0, 100)}`);
        }
      });
    }
  });
});

const checkoutMockState = vi.hoisted(() => ({ created: [] as Record<string, unknown>[] }));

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
          checkoutMockState.created.push(params);
          return { id: "cs_test_price", url: "https://checkout.stripe.test/x", amount_total: 0 };
        },
      },
    },
  }),
}));

import { POST } from "@/app/api/checkout/test-pricing/route";

describe("cenu konsekvence — checkout izmanto servera cenu (mock Stripe)", () => {
  const VIN = "1HGCM82633A004352";
  let ip = 0;

  function post(body: Record<string, unknown>) {
    ip += 1;
    return POST(
      new Request("http://localhost/api/checkout/test-pricing", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": `10.1.0.${ip}` },
        body: JSON.stringify(body),
      }),
    );
  }

  beforeEach(() => {
    checkoutMockState.created.length = 0;
  });

  it("ignorē klienta unitAmount / amountCents — Stripe line_item = konfigurācija", async () => {
    const base = {
      planId: "premium",
      locale: "lv",
      vin: VIN,
      withdrawalConsent: true,
      sourcePage: "home-pricing",
    };
    const res = await post({ ...base, unitAmount: 1, amountCents: 1, price: "0,01 €" });
    expect(res.status).toBe(200);
    const params = checkoutMockState.created[0] as {
      line_items: Array<{ price_data?: { unit_amount: number } }>;
    };
    expect(params.line_items[0]?.price_data?.unit_amount).toBe(AUDIT_PRICE_CENTS);
  });

  it("dīlera plāns: konfigurācijas 2499 pat ar klienta 1 centu", async () => {
    const res = await post({
      planId: "dealer",
      locale: "lv",
      vin: VIN,
      withdrawalConsent: true,
      sourcePage: "home-pricing",
      dealerConsent: 1,
      unitAmount: 50,
    });
    expect(res.status).toBe(200);
    const params = checkoutMockState.created[0] as {
      line_items: Array<{ price_data?: { unit_amount: number } }>;
    };
    expect(params.line_items[0]?.price_data?.unit_amount).toBe(DEALER_CATALOG_CENTS);
  });
});

describe("reģistrētās cenu neatbilstības (it.todo)", () => {
  for (const m of REGISTERED_MISMATCHES) {
    it.todo(`${m.priority}: ${m.file} · ${m.key} · ${m.what}`);
  }

  it("detectPricingMismatches atbilst reģistram (jaunas atšķirības jāpievieno šeit)", () => {
    expect(detectPricingMismatches()).toEqual([...REGISTERED_MISMATCHES]);
  });
});