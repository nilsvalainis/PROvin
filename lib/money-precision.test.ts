/**
 * Naudas aprēķinu precizitāte (lib/): centi, noapaļošana, formāts, robežas.
 * Moduļi: format-money, order-upsell, b2b-wallet, admin-costs, currency-eur-convert,
 * iriss-price-format, promo/black-friday-checkout, oneauto-daily-spend.
 * PDF netiek testēts.
 */
import { describe, expect, it } from "vitest";
import {
  collectCostAlerts,
  costAlertLevel,
  costUsagePercent,
  formatAdminCostPercent,
  formatAdminCostUsd,
  roundCostUsd,
  type CostSourceView,
} from "@/lib/admin-costs";
import {
  applyB2bWalletAdjust,
  applyB2bWalletBulkPurchase,
  applyB2bWalletPurchase,
  applyB2bWalletTopup,
  B2B_WALLET_TOPUP_PRESETS_CENTS,
  B2B_WALLET_PRODUCTS,
  emptyB2bWallet,
  formatB2bWalletEuro,
  parseB2bEuroInput,
  parseB2bWallet,
  resolveB2bWalletPrice,
} from "@/lib/b2b-wallet";
import { convertAmountTextToEur, USD_TO_EUR_RATE } from "@/lib/currency-eur-convert";
import { formatMoneyEur } from "@/lib/format-money";
import { formatIrissEurCents, formatIrissEurWhole, parsePriceLike } from "@/lib/iriss-price-format";
import {
  addOneautoDailySpend,
  emptyOneautoDailySpendDoc,
  formatEurCents as formatOneautoEurCents,
} from "@/lib/oneauto-daily-spend";
import {
  AUDIT_PRICE_CENTS,
  buildOrderUpsellCheckoutSessionParams,
  buildUpsellDraft,
  dealerToAuditPricing,
  formatEurFromCents,
  MINI_CATALOG_CENTS,
  MINI_DEALER_ADDON_CENTS,
  quoteOrderUpsell,
  type OrderUpsellKind,
} from "@/lib/order-upsell";
import { applyBlackFridayToCheckout } from "@/lib/promo/black-friday-checkout";
import { BLACK_FRIDAY_PRICES } from "@/lib/promo/black-friday";

function normalizeMoneyDisplay(s: string): string {
  return s.replace(/\u00a0/g, " ").trim();
}

function assertIntegerCents(cents: number, label: string): void {
  expect(Number.isInteger(cents), `${label}: centiem jābūt veselam skaitlim, dabūts ${cents}`).toBe(true);
}

const CATALOG_CENTS = [
  AUDIT_PRICE_CENTS,
  MINI_CATALOG_CENTS,
  MINI_DEALER_ADDON_CENTS,
  ...Object.values(B2B_WALLET_PRODUCTS).flatMap((p) => [p.defaultCents, p.minCents]),
  ...B2B_WALLET_TOPUP_PRESETS_CENTS,
  BLACK_FRIDAY_PRICES.dealer?.regularCents ?? 0,
  BLACK_FRIDAY_PRICES.dealer?.promoCents ?? 0,
].filter((n) => n > 0);

describe("naudas centi kā veseli skaitļi", () => {
  it.each(CATALOG_CENTS.map((c) => [c] as const))("kataloga %i centi", (cents) => {
    assertIntegerCents(cents, "katalogs");
  });

  it("izvairās no peldošā punkta, reizinot eiro ar 100", () => {
    const unit = 19.99;
    const qty = 3;
    const centsViaFloat = unit * qty * 100;
    const centsViaInt = Math.round(unit * 100) * qty;
    expect(centsViaInt).toBe(5997);
    assertIntegerCents(centsViaInt, "reizināšana caur centiem");
    if (!Number.isInteger(centsViaFloat)) {
      expect(centsViaFloat).not.toBe(centsViaInt);
    }
    expect(parseB2bEuroInput("19,99")).toBe(1999);
  });

  it("0,1 + 0,2 eiro parse un summā dod 30 centus", () => {
    expect(0.1 + 0.2).not.toBe(0.3);
    const a = parseB2bEuroInput("0,10");
    const b = parseB2bEuroInput("0,20");
    expect(a).toBe(10);
    expect(b).toBe(20);
    expect((a as number) + (b as number)).toBe(30);
  });

  it("piepirkuma formula: prior + charge = target (veseli centi)", () => {
    for (const prior of [1749, 1999, 2499, 3999]) {
      const p = dealerToAuditPricing({ priorCents: prior });
      expect(p).not.toBeNull();
      if (!p) continue;
      assertIntegerCents(p.priorCents, "prior");
      assertIntegerCents(p.chargeCents, "charge");
      assertIntegerCents(p.targetCents, "target");
      expect(p.priorCents + p.chargeCents).toBe(p.targetCents);
    }
  });
});

describe("EUR formāts (komats, 2 zīmes, € / $)", () => {
  it.each([
    [450, "4,50 €"],
    [1999, "19,99 €"],
    [7999, "79,99 €"],
    [0, "0,00 €"],
    [-1999, "-19,99 €"],
  ] as const)("formatEurFromCents(%i)", (cents, expected) => {
    expect(formatEurFromCents(cents)).toBe(expected);
  });

  it("formatB2bWalletEuro un formatEurFromCents sakrīt PROVIN UI/e-pastā", () => {
    for (const cents of [0, 1, 50, 450, 1999, 6999, 99_999]) {
      expect(formatB2bWalletEuro(cents)).toBe(formatEurFromCents(cents));
    }
  });

  it("admin USD formāts: 4,50 $", () => {
    expect(formatAdminCostUsd(4.5)).toBe("4,50 $");
    expect(formatAdminCostUsd(19.99)).toBe("19,99 $");
    expect(formatAdminCostUsd(0)).toBe("0,00 $");
  });

  it("IRISS: veseli un centi", () => {
    expect(normalizeMoneyDisplay(formatIrissEurWhole(5500))).toBe("5 500 €");
    expect(normalizeMoneyDisplay(formatIrissEurCents(5500.25))).toBe("5 500,25 €");
    expect(formatIrissEurWhole(null)).toBe("-");
  });

  it("OneAuto brīdinājuma teksts lieto komatu", () => {
    expect(formatOneautoEurCents(3001)).toBe("30,01 €");
  });

  it("formatAdminCostPercent", () => {
    expect(formatAdminCostPercent(80.4)).toBe("80 %");
    expect(formatAdminCostPercent(0)).toBe("0 %");
  });

  it("formatMoneyEur pēc normalizācijas sakrīt ar formatEurFromCents", () => {
    for (const cents of [450, 1999, 7999]) {
      expect(normalizeMoneyDisplay(formatMoneyEur(cents, "EUR"))).toBe(formatEurFromCents(cents));
    }
  });
});

// Trūkums: bez labojuma atstarpju atšķirība paliek (skat. kopsavilkumu).
it.todo(
  "P2 lib/format-money.ts: formatMoneyEur (Intl lv-LV) pirms € lieto U+00A0, bet formatEurFromCents un e-pasti lieto parasto atstarpi - vizuāla neatbilstība bez normalizācijas",
);

describe("Stripe / UI / e-pasts: viena un tā paša summa", () => {
  it("piepirkuma Stripe unit_amount = quote chargeCents (vesels)", () => {
    const q = quoteOrderUpsell("dealer_to_audit", { checkoutLine: "dealer", amountTotalCents: 2499 });
    expect(q).not.toBeNull();
    if (!q) return;
    assertIntegerCents(q.chargeCents, "charge");
    const params = buildOrderUpsellCheckoutSessionParams({
      kind: q.kind,
      chargeCents: q.chargeCents,
      parentSessionId: "pi_parent",
      token: "a".repeat(32),
      targetLine: q.targetLine,
      email: "test@example.com",
      origin: "https://provin.lv",
    });
    const unit = params.line_items[0]?.price_data.unit_amount;
    expect(unit).toBe(q.chargeCents);
    assertIntegerCents(unit!, "stripe unit_amount");
  });

  it("e-pasta melnrakstā tās pašas summas kā formatEurFromCents", () => {
    const q = quoteOrderUpsell("dealer_to_audit", { checkoutLine: "dealer", amountTotalCents: 1999 });
    expect(q).not.toBeNull();
    if (!q) return;
    const draft = buildUpsellDraft({
      kind: q.kind as OrderUpsellKind,
      vin: "ZZ999ZZZZZZZZZZZ9",
      url: "https://provin.lv/lv/papildinajums/testtoken00000000000000000001",
      priorCents: q.priorCents,
      chargeCents: q.chargeCents,
      targetCents: q.targetCents,
      lang: "lv",
    });
    expect(draft.emailText).toContain(formatEurFromCents(q.chargeCents));
    expect(draft.emailText).toContain(formatEurFromCents(q.priorCents));
  });

  it("Black Friday checkout: amountCents = unit_amount (vesels)", () => {
    const base = {
      planId: "dealer",
      baseAmountCents: 2499,
      baseLineItem: { price: "price_test", quantity: 1 as const },
      productName: "Dīlera dati",
      nowMs: Date.parse("2026-11-28T12:00:00Z"),
      enabled: true,
    };
    const r = applyBlackFridayToCheckout(base);
    const unit = "price_data" in r.lineItem ? r.lineItem.price_data.unit_amount : null;
    expect(unit).toBe(r.amountCents);
    assertIntegerCents(r.amountCents, "bf amountCents");
    expect(unit).toBe(BLACK_FRIDAY_PRICES.dealer?.promoCents);
  });
});

describe("USD -> EUR un admin USD noapaļošana", () => {
  it("fiksētais USD kurss dod veselus eiro display", () => {
    expect(USD_TO_EUR_RATE).toBe(0.92);
    const conv = convertAmountTextToEur("100 USD");
    expect(conv?.display).toBe("92 €");
    expect(conv?.converted).toBe(true);
  });

  it("roundCostUsd novērš 0,1+0,2 USD kļūdu kopsummās", () => {
    expect(0.1 + 0.2).not.toBe(0.3);
    expect(roundCostUsd(0.1 + 0.2)).toBe(0.3);
    expect(roundCostUsd(18.4 + 3.1 + 12)).toBe(33.5);
  });
});

describe("izmaksu limiti 80 % un 100 %", () => {
  it("costAlertLevel pie robežām", () => {
    expect(costAlertLevel(null)).toBeNull();
    expect(costAlertLevel(79.9)).toBeNull();
    expect(costAlertLevel(80)).toBe(80);
    expect(costAlertLevel(80 - 1e-10)).toBe(80);
    expect(costAlertLevel(99.9)).toBe(80);
    expect(costAlertLevel(100)).toBe(100);
    expect(costAlertLevel(100 - 1e-10)).toBe(100);
    expect(costAlertLevel(120)).toBe(100);
  });

  it("Apify piemērs: 3,60 / 4,50 $ = 80 %", () => {
    const pct = costUsagePercent(3.6, 4.5);
    expect(pct).not.toBeNull();
    expect(pct).toBeCloseTo(80, 5);
    expect(costAlertLevel(pct)).toBe(80);
  });

  it("100 % izmantošana", () => {
    expect(costAlertLevel(costUsagePercent(4.5, 4.5))).toBe(100);
  });

  it("collectCostAlerts ieslēdz avotu pie 80 %+", () => {
    const row = {
      id: "apify",
      group: "api",
      label: "Apify",
      subtitle: "",
      usd: 3.6,
      units: 10,
      percent: 80,
      limitUsd: 4.5,
      limitUnits: null,
      remainingUsd: 0.9,
      remainingUnits: null,
      hard: true,
      sourceOfLimit: "budget",
      freshness: "live",
      badge: "live",
      updatedAt: null,
      googleQuota: false,
      perRunUsd: 0.25,
      editable: false,
      liveApi: "apify",
    } satisfies CostSourceView;
    const alerts = collectCostAlerts([row]);
    expect(alerts).toHaveLength(1);
    expect(alerts[0]?.level).toBe(80);
  });

  it("OneAuto dienas slieksnis: tieši uz limita vēl bez alert, pāri - alert", () => {
    const day = "2026-12-04";
    const threshold = 30;
    const atLimit = addOneautoDailySpend(emptyOneautoDailySpendDoc(), {
      costCents: 3000,
      manual: false,
      day,
      nowIso: "2026-12-04T10:00:00Z",
      thresholdEur: threshold,
    });
    expect(atLimit.alert).toBe(false);
    const over = addOneautoDailySpend(atLimit.next, {
      costCents: 1,
      manual: false,
      day,
      nowIso: "2026-12-04T10:01:00Z",
      thresholdEur: threshold,
    });
    expect(over.alert).toBe(true);
    expect(over.next.cents).toBe(3001);
  });
});

describe("B2B makas atlikums nekad negatīvs", () => {
  function funded(cents: number) {
    return applyB2bWalletTopup(emptyB2bWallet(), { amountCents: cents, sessionId: `cs_${cents}` }).wallet;
  }

  it("pirkums atsakās, ja naudas nepietiek; atlikums nemainās", () => {
    const wallet = funded(1000);
    const r = applyB2bWalletPurchase(wallet, {
      product: "dealer_raw",
      priceCents: 1001,
      idempotencyKey: "k1",
      vin: "ZZ999ZZZZZZZZZZZ9",
    });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.reason).toBe("insufficient");
    expect(r.balanceCents).toBe(1000);
    expect(wallet.balanceCents).toBe(1000);
  });

  it("admin korekcija neļauj negatīvu bilanci", () => {
    const wallet = funded(500);
    expect(applyB2bWalletAdjust(wallet, { amountCents: -501, note: "test", key: "adj1" })).toMatchObject({
      ok: false,
      reason: "negative_balance",
    });
  });

  it("bulk pirkums: vai nu visi, vai neviens; atlikums >= 0", () => {
    const wallet = funded(3000);
    const price = resolveB2bWalletPrice("dealer_raw", null).priceCents;
    const fail = applyB2bWalletBulkPurchase(wallet, {
      product: "dealer_raw",
      priceCents: price,
      bulkKey: "bulk1",
      items: [
        { vin: "ZZ999ZZZZZZZZZZZ1" },
        { vin: "ZZ999ZZZZZZZZZZZ2" },
        { vin: "ZZ999ZZZZZZZZZZZ3" },
      ],
    });
    expect(fail.ok).toBe(false);
    if (fail.ok) return;
    expect(fail.balanceCents).toBe(3000);
    expect(parseB2bWallet(wallet).balanceCents).toBe(3000);
  });

  it("parseB2bWallet neļauj negatīvu balanceCents laukā", () => {
    expect(parseB2bWallet({ balanceCents: -500, txns: [] }).balanceCents).toBe(0);
  });
});

describe("robežgadījumi: nulle, negatīvs attēlojums, lielas summas", () => {
  it("parseB2bEuroInput atmeta nulli un negatīvo", () => {
    expect(parseB2bEuroInput("")).toBeNull();
    expect(parseB2bEuroInput("0")).toBe("invalid");
    expect(parseB2bEuroInput("-5")).toBe("invalid");
  });

  it("formatEurFromCents lielas summas", () => {
    const cents = 9_999_999;
    assertIntegerCents(cents, "large");
    expect(formatEurFromCents(cents)).toBe("99 999,99 €".replace(" ", "")); // floor grouping in formatEur - no thousands sep
    expect(formatEurFromCents(cents)).toBe("99999,99 €");
  });

  it("formatMoneyEur nederīgiem datiem atgriež '-'", () => {
    expect(formatMoneyEur(NaN, "EUR")).toBe("-");
    expect(formatMoneyEur(null, "EUR")).toBe("-");
  });

  it("IRISS parsePriceLike neizdod NaN", () => {
    expect(Number.isFinite(parsePriceLike("15.000,50"))).toBe(true);
    expect(parsePriceLike("nav")).toBe(0);
  });
});