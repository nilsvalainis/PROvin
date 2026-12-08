/**
 * Black Friday 2026 - viena konfigurācija (laiks, cenas, slēdzis).
 *
 * Akcija ir aktīva tikai tad, ja:
 *   1) Vercel env `PROMO_BF_ENABLED` ir ieslēgts ("1" / "true" / "yes" / "on"), UN
 *   2) pašreizējais laiks ir intervālā [sākums; beigas] pēc Rīgas laika (beigas 01.12.2026 23:59).
 *
 * Atlaide tikai dīlera datiem (Nila lēmums 26.11.2026). PROVIN AUDITS un MINI nemainās.
 * Akcijas cena 17,49 € (-30 % no 24,99 €) - Nils apstiprināja 26.11.2026.
 *
 * Fails ir tīrs (bez `process.env` lasīšanas modulī), lai to var lietot gan serverī, gan klientā.
 */

import { DEALER_CATALOG_CENTS } from "@/lib/product-prices";
import type { TestPricingPlanId } from "@/lib/test-pricing-plans";

export const BLACK_FRIDAY_PROMO_ID = "bf2026" as const;

/**
 * Rīgas vietējais laiks (Europe/Riga). Beigas ieskaitot visu minūti 23:59.
 * Sākums apzināti jau pagājis (Nila lēmums 26.11): akcija ieslēdzas uzreiz, kad ieslēdz
 * `PROMO_BF_ENABLED` (pēc dizaina pabeigšanas). Galvenais ieslēgšanas mehānisms ir slēdzis.
 */
export const BLACK_FRIDAY_START_RIGA = "2026-11-26T00:00:00";
export const BLACK_FRIDAY_END_RIGA = "2026-12-01T23:59:59";

/** Akcijas izskats: `black-friday` = BF zīmols (josla, kapsula, logs, lente, taimeris); `plain` = tikai cena. */
export type PromoBrand = "black-friday" | "plain";
/** Omnibus rindas teksts: `previous` = «Iepriekšējā cena:» (BF), `lowest30d` = «Zemākā cena pēdējās 30 dienās:». */
/** "hidden" - Omnibus rindu nerāda (Nila lēmums 02.12.2026 decembra akcijai, viņa risks). */
export type PromoOmnibusKind = "previous" | "lowest30d" | "hidden";

export type BlackFridayPriceConfig = {
  /** Parastā (pārsvītrotā) cena centos. */
  regularCents: number;
  /** Akcijas cena centos. */
  promoCents: number;
  /** ES Omnibus: zemākā cena pēdējās 30 dienās pirms akcijas (pārbaudīts Stripe 26.11.2026). */
  lowest30dCents: number;
  /** Atlaides teksts, piem. «-30 %». */
  discountLabel: string;
};

/** Tikai šie plāni saņem akcijas cenu. Citi plāni (premium, plus, business, B2B) nemainās. */
export const BLACK_FRIDAY_PRICES: Partial<Record<TestPricingPlanId, BlackFridayPriceConfig>> = {
  dealer: {
    regularCents: DEALER_CATALOG_CENTS,
    promoCents: 1749,
    lowest30dCents: DEALER_CATALOG_CENTS,
    discountLabel: "-30 %",
  },
};

const RIGA_TZ = "Europe/Riga";

function rigaOffsetMs(utcMs: number): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: RIGA_TZ,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(utcMs));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? "0");
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return asUtc - Math.floor(utcMs / 1000) * 1000;
}

/** "YYYY-MM-DDTHH:mm:ss" Rīgas laikā -> UTC milisekundes (ņem vērā ziemas/vasaras laiku). */
export function rigaLocalToUtcMs(local: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})$/.exec(local);
  if (!m) throw new Error(`Nederīgs Rīgas laiks: ${local}`);
  const guess = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6]));
  let utc = guess - rigaOffsetMs(guess);
  utc = guess - rigaOffsetMs(utc);
  return utc;
}

export const BLACK_FRIDAY_START_MS = rigaLocalToUtcMs(BLACK_FRIDAY_START_RIGA);
/** Ekskluzīvas beigas: pirmā sekunde pēc 23:59:59. */
export const BLACK_FRIDAY_END_EXCLUSIVE_MS = rigaLocalToUtcMs(BLACK_FRIDAY_END_RIGA) + 1000;

/** Vai env slēdzis ir ieslēgts. Noklusēti izslēgts. */
export function isBlackFridaySwitchOn(raw: string | null | undefined): boolean {
  const v = (raw ?? "").trim().toLowerCase();
  return v === "1" || v === "true" || v === "yes" || v === "on";
}

/** Vai laiks ir akcijas intervālā (neatkarīgi no slēdža). */
export function isWithinBlackFridayWindow(nowMs: number): boolean {
  return nowMs >= BLACK_FRIDAY_START_MS && nowMs < BLACK_FRIDAY_END_EXCLUSIVE_MS;
}

export function isBlackFridayActive(args: { nowMs: number; enabled: boolean }): boolean {
  return args.enabled && isWithinBlackFridayWindow(args.nowMs);
}

/* ------------------------------ Visas akcijas (viena vieta) ------------------------------ */

/**
 * Dīlera datu akcija 19,99 € (Nila rīkojums 02.12.2026 00:45): bez Black Friday zīmola,
 * tikai pārsvītrots 24,99 € + 19,99 €.
 *
 * KĀ MAINĪT: pagarināt - nomaini `DEALER_1999_END_RIGA`; izslēgt uzreiz - beigas uz pagātni
 * (vai visas akcijas kopā - Vercel `PROMO_BF_ENABLED` izslēgt); cenu - `DEALER_1999_PRICES`.
 */
export const DEALER_1999_PROMO_ID = "dealer1999" as const;
export const DEALER_1999_START_RIGA = "2026-12-02T00:00:00";
export const DEALER_1999_END_RIGA = "2026-12-31T23:59:59";
export const DEALER_1999_PRICES: Partial<Record<TestPricingPlanId, BlackFridayPriceConfig>> = {
  /** ES Omnibus: zemākā cena 30 dienās pirms akcijas = BF 17,49 € (26.11-01.12). */
  dealer: {
    regularCents: DEALER_CATALOG_CENTS,
    promoCents: 1999,
    lowest30dCents: 1749,
    discountLabel: "-20 %",
  },
};

export type PromoCampaign = {
  promoId: string;
  brand: PromoBrand;
  omnibusKind: PromoOmnibusKind;
  startMs: number;
  /** Ekskluzīvas beigas. */
  endExclusiveMs: number;
  prices: Partial<Record<TestPricingPlanId, BlackFridayPriceConfig>>;
};

/** Pirmā aktīvā akcija sarakstā uzvar. Visas ieslēdz tas pats `PROMO_BF_ENABLED`. */
export const PROMO_CAMPAIGNS: readonly PromoCampaign[] = [
  {
    promoId: BLACK_FRIDAY_PROMO_ID,
    brand: "black-friday",
    omnibusKind: "previous",
    startMs: BLACK_FRIDAY_START_MS,
    endExclusiveMs: BLACK_FRIDAY_END_EXCLUSIVE_MS,
    prices: BLACK_FRIDAY_PRICES,
  },
  {
    promoId: DEALER_1999_PROMO_ID,
    brand: "plain",
    /** Nils 02.12.2026 («B»): rindu «Zemākā cena pēdējās 30 dienās: 17,49 €» nerādīt - informēts par Omnibus risku. */
    omnibusKind: "hidden",
    startMs: rigaLocalToUtcMs(DEALER_1999_START_RIGA),
    endExclusiveMs: rigaLocalToUtcMs(DEALER_1999_END_RIGA) + 1000,
    prices: DEALER_1999_PRICES,
  },
];

export type BlackFridayPlanPrice = BlackFridayPriceConfig & {
  promoId: string;
  brand: PromoBrand;
  omnibusKind: PromoOmnibusKind;
};

/** Akcijas cena plānam, ja kāda akcija tagad aktīva; citādi `null`. */
export function getBlackFridayPlanPrice(
  planId: string,
  args: { nowMs: number; enabled: boolean },
  campaigns: readonly PromoCampaign[] = PROMO_CAMPAIGNS,
): BlackFridayPlanPrice | null {
  if (!args.enabled) return null;
  for (const c of campaigns) {
    if (args.nowMs < c.startMs || args.nowMs >= c.endExclusiveMs) continue;
    const cfg = c.prices[planId as TestPricingPlanId];
    if (!cfg || cfg.promoCents <= 0 || cfg.promoCents >= cfg.regularCents) continue;
    return { ...cfg, promoId: c.promoId, brand: c.brand, omnibusKind: c.omnibusKind };
  }
  return null;
}

/** Vai šī summa (centos) ir kādas akcijas dīlera cena (admin produkta atpazīšanai). */
export function isAnyPromoDealerAmount(cents: number | null | undefined): boolean {
  if (cents == null) return false;
  return PROMO_CAMPAIGNS.some((c) => c.prices.dealer?.promoCents === cents);
}

/* ------------------------------ Teksti / formāts ------------------------------ */

export type PromoLocale = "lv" | "en" | "de" | "ru";

export function promoLocale(locale?: string | null): PromoLocale {
  return locale === "en" || locale === "de" || locale === "ru" ? locale : "lv";
}

/** Tāds pats formāts kā publiskajās cenās: lv/de/ru «24,99 €», en «€24.99». */
export function formatPromoEur(cents: number, locale?: string | null): string {
  const n = (cents / 100).toFixed(2);
  return promoLocale(locale) === "en" ? `€${n}` : `${n.replace(".", ",")} €`;
}

/**
 * Tekstā (pogas, virsraksti) aizstāj parasto cenu ar akcijas cenu.
 * Saglabā atstarpi starp summu un € (parasta vai nedalāmā).
 */
export function swapPriceInText(text: string, fromCents: number, toCents: number): string {
  const from = (fromCents / 100).toFixed(2);
  const to = (toCents / 100).toFixed(2);
  const fromComma = from.replace(".", ",").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const toComma = to.replace(".", ",");
  let out = text.replace(new RegExp(`${fromComma}([ \\u00a0])€`, "g"), `${toComma}$1€`);
  out = out.replace(new RegExp(`€\\s?${from.replace(".", "\\.")}`, "g"), (m) => m.replace(from, to));
  return out;
}

/**
 * ES Omnibus rinda. Nila teksts (26.11): «Iepriekšējā cena: 24,99 €».
 * Vērtība vienmēr ir zemākā cena pēdējās 30 dienās pirms akcijas (`lowest30dCents`).
 */
const OMNIBUS_LOWEST30_PREFIX: Record<PromoLocale, string> = {
  lv: "Zemākā cena pēdējās 30 dienās:",
  en: "Lowest price in the last 30 days:",
  de: "Niedrigster Preis der letzten 30 Tage:",
  ru: "Самая низкая цена за последние 30 дней:",
};

const OMNIBUS_PREFIX: Record<PromoLocale, string> = {
  lv: "Iepriekšējā cena:",
  en: "Previous price:",
  de: "Vorheriger Preis:",
  ru: "Предыдущая цена:",
};

/** ES Omnibus rinda, piem. «Iepriekšējā cena: 24,99 €». */
export function omnibusLowestPriceLine(
  lowest30dCents: number,
  locale?: string | null,
  kind: PromoOmnibusKind = "previous",
): string {
  const loc = promoLocale(locale);
  const prefix = kind === "lowest30d" ? OMNIBUS_LOWEST30_PREFIX[loc] : OMNIBUS_PREFIX[loc];
  /** Nedalāmā atstarpe cenā, lai «€» nepārlec jaunā rindā. */
  return `${prefix} ${formatPromoEur(lowest30dCents, loc).replace(" ", "\u00a0")}`;
}

const BANNER_TEXT: Record<PromoLocale, (promo: string, regular: string, off: string) => string> = {
  lv: (p, r, d) => `Black Friday ${d}: dīlera dati ${p} (parasti ${r}) līdz 01.12.`,
  en: (p, r, d) => `Black Friday ${d}: dealer data ${p} (usually ${r}) until 1 Dec.`,
  de: (p, r, d) => `Black Friday ${d}: Händlerdaten ${p} (statt ${r}) bis 01.12.`,
  ru: (p, r, d) => `Black Friday ${d}: данные дилера ${p} (обычно ${r}) до 01.12.`,
};

/** Pagaidu joslas teksts (gala dizains vēlāk). */
export function blackFridayBannerText(price: BlackFridayPriceConfig, locale?: string | null): string {
  const loc = promoLocale(locale);
  return BANNER_TEXT[loc](formatPromoEur(price.promoCents, loc), formatPromoEur(price.regularCents, loc), price.discountLabel);
}

const SAVE_PREFIX: Record<PromoLocale, string> = {
  lv: "Ietaupi",
  en: "Save",
  de: "Sie sparen",
  ru: "Экономия",
};

/** «Ietaupi 7,50 €» (starpība starp parasto un akcijas cenu). */
export function blackFridaySavingsLine(price: BlackFridayPriceConfig, locale?: string | null): string {
  const loc = promoLocale(locale);
  return `${SAVE_PREFIX[loc]} ${formatPromoEur(price.regularCents - price.promoCents, loc).replace(" ", "\u00a0")}`;
}
