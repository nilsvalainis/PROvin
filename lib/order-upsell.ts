import { provinEmailSubject } from "@/lib/email/email-subject";
import { normalizeUpsellLang, upsellPageCopy, upsellStripeProductNameFor } from "@/lib/order-upsell-i18n";
/**
 * Piepirkums esošam pasūtījumam.
 * Dīlera dati -> pilnais audits: mērķis B2C 99,99 €, B2B 69,99 €
 * (piemaksa = mērķis - jau samaksātais, noapaļota uz leju līdz X,99 - Nils 02.12.2026;
 * ja samaksāts >= mērķis, piedāvājuma nav). Kopā = samaksātais + piemaksa (sakrīt ar Stripe).
 * Black Friday dīlera datu pasūtījumam (17,49 €) piemaksa līdz AUDITS ir fiksēti 79,99 €
 * (Nila lēmums 26.11.2026), arī ja piedāvājumu sūta pēc akcijas beigām.
 * MINI pasūtījumam dīlera dati par 19,99 €. Jaunam klientam atlaides nav.
 */

import {
  isDealerHighlightAdminOrder,
  isMiniHighlightAdminOrder,
} from "@/lib/admin-customer-identity";
import {
  buildMiniToAuditsRecommendationDraft,
  MINI_TO_AUDITS_PAYMENT_LINK_PLACEHOLDER,
  MINI_TO_AUDITS_RECOMMENDATION_LABEL,
} from "@/lib/email/mini-to-audits-recommendation";
import { clientMessageSignOff } from "@/lib/email/report-ready-copy";
import { isValidVin, normalizeVin } from "@/lib/order-field-validation";
import { dealerConsentStripeReminder } from "@/lib/dealer-data-consent";
import { renderTemplateById } from "@/lib/messages/render-template-id";
import { buildUpsellEmailVars, buildUpsellWaVars } from "@/lib/messages/template-vars";
import { applyB2bSignature } from "@/lib/messages/localized-templates";
import type { ClientReportLang } from "@/lib/client-report-i18n";
import type { MessageTemplatesDoc } from "@/lib/messages/types";
import {
  BLACK_FRIDAY_END_EXCLUSIVE_MS,
  BLACK_FRIDAY_PRICES,
  BLACK_FRIDAY_PROMO_ID,
  BLACK_FRIDAY_START_MS,
} from "@/lib/promo/black-friday";

export const UPSELL_LINK_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export const AUDIT_PRICE_CENTS = 9999;
export const DEALER_CATALOG_CENTS = 2499;
export const MINI_CATALOG_CENTS = 3999;
/** B2B (partneris) dīlera dati -> AUDITS: kopā maksimāli 69,99 € (Nila lēmums 19.11.2026). */
export const B2B_AUDIT_TARGET_CENTS = 6999;
/** MINI pasūtījumam dīlera dati lētāk nekā atsevišķs jaunais pasūtījums. */
export const MINI_DEALER_ADDON_CENTS = 1999;
/**
 * Black Friday dīlera dati (17,49 €) -> AUDITS: piemaksa 79,99 € (Nila lēmums 26.11.2026,
 * apaļāka summa e-pastā; pēc formulas būtu 82,50 €). Kopā klients samaksā 97,48 €.
 */
export const BF_DEALER_TO_AUDIT_CHARGE_CENTS = 7999;

/**
 * Piemaksa līdz AUDITS vienmēr beidzas ar «,99» (Nils 02.12.2026: «piemaksai jābūt 79,99,
 * tas labāk strādās no mārketinga viedokļa»). Noapaļo UZ LEJU līdz tuvākajai X,99 summai
 * (klientam nekad nesanāk dārgāk): 80,00 -> 79,99; 75,00 -> 74,99; 82,50 -> 81,99;
 * 60,49 -> 59,99; 79,99 paliek 79,99. Summas zem 1,00 € paliek kā ir.
 */
export function roundUpsellChargeTo99(cents: number): number {
  const c = Math.round(cents);
  if (c < 100 || c % 100 === 99) return c;
  return Math.floor((c + 1) / 100) * 100 - 1;
}

export const ORDER_UPSELL_KINDS = ["dealer_to_audit", "mini_to_dealer", "mini_to_audit"] as const;
export type OrderUpsellKind = (typeof ORDER_UPSELL_KINDS)[number];
export type OrderUpsellTargetLine = "audit" | "mini" | "dealer";
export type OrderUpsellStatus = "open" | "paid" | "manual";

export function isOrderUpsellKind(v: string): v is OrderUpsellKind {
  return (ORDER_UPSELL_KINDS as readonly string[]).includes(v);
}

/**
 * Vai šis Stripe maksājums ir tas, kas apmaksāja piedāvājumu. Arī webhook atkārtojumā
 * (piedāvājums jau "paid" ar to pašu sesiju) - lai daļēji neizdevusies apstrāde tiktu pabeigta.
 */
export function isUpsellSettledByStripeSession(
  offer: { status: string; stripeSessionId?: string },
  stripeSessionId: string,
): boolean {
  const settled = offer.status === "paid" || offer.status === "manual";
  return !settled || offer.stripeSessionId === stripeSessionId;
}

export function isUpsellToken(v: string): boolean {
  return /^[a-f0-9]{32}$/.test(v);
}

export function isOrderUpsellFulfillment(
  fulfillment: string | null | undefined,
  upgradeOf?: string | null,
): boolean {
  if ((fulfillment ?? "").trim() === "order_upsell") return true;
  return Boolean((upgradeOf ?? "").trim());
}

export function formatEurFromCents(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(Math.round(cents));
  const eur = `${Math.floor(abs / 100)},${String(abs % 100).padStart(2, "0")}`;
  return `${sign}${eur} €`;
}

export type UpsellOrderSnapshot = {
  checkoutLine?: string | null;
  amountTotalCents?: number | null;
  /** B2B partnera pasūtījums: AUDITS mērķis 69,99 €, nevis 99,99 €. */
  b2b?: boolean;
  /** Stripe `metadata.promo` (piem. `bf2026`). */
  promo?: string | null;
  /** Pasūtījuma laiks (Stripe `created`, sekundes) - BF atpazīšanai pēc summas. */
  createdUnix?: number | null;
};

/** Dīlera dati -> AUDITS: kopējā mērķa cena centos (B2C 99,99 €, B2B 69,99 €). */
export function dealerToAuditTargetCents(b2b?: boolean): number {
  return b2b ? B2B_AUDIT_TARGET_CENTS : AUDIT_PRICE_CENTS;
}

const BF_DEALER_PROMO_CENTS = BLACK_FRIDAY_PRICES.dealer?.promoCents ?? 1749;

/**
 * Vai dīlera datu pasūtījums bija Black Friday akcijā: Stripe `promo=bf2026`
 * vai samaksāts tieši 17,49 € akcijas periodā (vecākām kešatmiņas rindām bez metadata).
 */
export function isBlackFridayDealerOrder(order: {
  promo?: string | null;
  amountTotalCents?: number | null;
  createdUnix?: number | null;
}): boolean {
  if ((order.promo ?? "").trim() === BLACK_FRIDAY_PROMO_ID) return true;
  if (order.amountTotalCents == null || Math.round(order.amountTotalCents) !== BF_DEALER_PROMO_CENTS) return false;
  const created = order.createdUnix;
  if (created == null || !Number.isFinite(created) || created <= 0) return false;
  const ms = created * 1000;
  return ms >= BLACK_FRIDAY_START_MS && ms < BLACK_FRIDAY_END_EXCLUSIVE_MS;
}

/**
 * Dīlera dati -> AUDITS cena: B2C piemaksa = 99,99 € - samaksātais, B2B līdz 69,99 €,
 * noapaļota uz leju līdz X,99 (`roundUpsellChargeTo99`); Black Friday (ne B2B) fiksēti 79,99 €.
 * Kopā = samaksātais + piemaksa (sakrīt ar Stripe).
 */
export function dealerToAuditPricing(opts: {
  priorCents: number;
  b2b?: boolean;
  promo?: string | null;
  createdUnix?: number | null;
}): { priorCents: number; chargeCents: number; targetCents: number } | null {
  const prior = Math.round(opts.priorCents);
  if (
    !opts.b2b &&
    isBlackFridayDealerOrder({ promo: opts.promo, amountTotalCents: prior, createdUnix: opts.createdUnix })
  ) {
    return { priorCents: prior, chargeCents: BF_DEALER_TO_AUDIT_CHARGE_CENTS, targetCents: prior + BF_DEALER_TO_AUDIT_CHARGE_CENTS };
  }
  const raw = dealerToAuditTargetCents(opts.b2b) - prior;
  if (raw <= 0) return null;
  const charge = roundUpsellChargeTo99(raw);
  return { priorCents: prior, chargeCents: charge, targetCents: prior + charge };
}

export type UpsellOfferSnapshot = {
  kind: OrderUpsellKind;
  status: OrderUpsellStatus;
  chargeCents: number;
  priorCents: number;
  targetCents: number;
  targetLine: OrderUpsellTargetLine;
  paidAt?: string | null;
  expiresAt: string;
  token: string;
};

export type UpsellQuote = {
  kind: OrderUpsellKind;
  chargeCents: number;
  priorCents: number;
  targetCents: number;
  targetLine: OrderUpsellTargetLine;
};

export function isSettledUpsell(status: OrderUpsellStatus): boolean {
  return status === "paid" || status === "manual";
}

export function isOfferExpired(expiresAt: string, nowMs = Date.now()): boolean {
  const t = Date.parse(expiresAt);
  return !Number.isFinite(t) || t <= nowMs;
}

function priorCents(stripeCents: number | null | undefined, fallback: number): number {
  if (stripeCents != null && Number.isFinite(stripeCents) && stripeCents > 0) return Math.round(stripeCents);
  return fallback;
}

function settledDealerAddon(offers: readonly UpsellOfferSnapshot[]): UpsellOfferSnapshot | null {
  return offers.find((o) => o.kind === "mini_to_dealer" && isSettledUpsell(o.status)) ?? null;
}

function settledAudit(offers: readonly UpsellOfferSnapshot[]): UpsellOfferSnapshot | null {
  return (
    offers.find(
      (o) => (o.kind === "dealer_to_audit" || o.kind === "mini_to_audit") && isSettledUpsell(o.status),
    ) ?? null
  );
}

/** Jau samaksātais, ieskaitot agrāku MINI dīlera piepirkumu. Stripe summa pati par sevi nemainās. */
export function paidCentsSoFar(
  order: UpsellOrderSnapshot,
  offers: readonly UpsellOfferSnapshot[],
): number {
  const addon = settledDealerAddon(offers);
  if (addon) return addon.targetCents;
  return priorCents(order.amountTotalCents, 0);
}

export function quoteOrderUpsell(
  kind: OrderUpsellKind,
  order: UpsellOrderSnapshot,
  offers: readonly UpsellOfferSnapshot[] = [],
): UpsellQuote | null {
  if (settledAudit(offers)) return null;

  if (kind === "dealer_to_audit") {
    if (!isDealerHighlightAdminOrder(order) || isMiniHighlightAdminOrder(order)) return null;
    const pricing = dealerToAuditPricing({
      priorCents: priorCents(order.amountTotalCents, DEALER_CATALOG_CENTS),
      b2b: order.b2b,
      promo: order.promo,
      createdUnix: order.createdUnix,
    });
    if (!pricing) return null;
    return { kind, ...pricing, targetLine: "audit" };
  }

  if (!isMiniHighlightAdminOrder(order)) return null;

  if (kind === "mini_to_dealer") {
    if (settledDealerAddon(offers)) return null;
    const prior = priorCents(order.amountTotalCents, MINI_CATALOG_CENTS);
    return {
      kind,
      chargeCents: MINI_DEALER_ADDON_CENTS,
      priorCents: prior,
      targetCents: prior + MINI_DEALER_ADDON_CENTS,
      targetLine: "mini",
    };
  }

  const prior = paidCentsSoFar(order, offers);
  const raw = AUDIT_PRICE_CENTS - prior;
  if (raw <= 0) return null;
  const charge = roundUpsellChargeTo99(raw);
  return {
    kind: "mini_to_audit",
    chargeCents: charge,
    priorCents: prior,
    targetCents: prior + charge,
    targetLine: "audit",
  };
}

export function availableUpsellQuotes(
  order: UpsellOrderSnapshot,
  offers: readonly UpsellOfferSnapshot[] = [],
): UpsellQuote[] {
  return ORDER_UPSELL_KINDS.map((kind) => quoteOrderUpsell(kind, order, offers)).filter(
    (q): q is UpsellQuote => q != null,
  );
}

export type UpsellListOverlay = {
  targetCents: number;
  targetLine: OrderUpsellTargetLine;
  paidAtUnix: number;
  badge: string;
};

/** Saraksta un detaļu skats: summa, produkts, jauns 48 h enkurs. Darba zona netiek aiztikta. */
export function upsellListOverlay(offers: readonly UpsellOfferSnapshot[]): UpsellListOverlay | null {
  const pick = settledAudit(offers) ?? settledDealerAddon(offers);
  if (!pick?.paidAt) return null;
  const paidAtUnix = Math.floor(Date.parse(pick.paidAt) / 1000);
  if (!Number.isFinite(paidAtUnix) || paidAtUnix <= 0) return null;
  const parts = `${formatEurFromCents(pick.priorCents)} + ${formatEurFromCents(pick.chargeCents)}`;
  const badge = pick.kind === "mini_to_dealer" ? `Dīleris klāt ${parts}` : `Piepirkums ${parts}`;
  return {
    targetCents: pick.targetCents,
    targetLine: pick.targetLine,
    paidAtUnix,
    badge,
  };
}

export function upsellKindButtonLabel(quote: UpsellQuote): string {
  if (quote.kind === "dealer_to_audit") return `Nosūtīt ${formatEurFromCents(quote.chargeCents)} piepirkumu`;
  if (quote.kind === "mini_to_dealer") {
    return `Piedāvāt dīlera datus (${formatEurFromCents(quote.chargeCents)})`;
  }
  return MINI_TO_AUDITS_RECOMMENDATION_LABEL;
}

export function upsellStripeProductName(kind: OrderUpsellKind, lang?: ClientReportLang | null): string {
  return upsellStripeProductNameFor(kind, lang);
}

export type OrderUpsellStripeMetaInput = {
  parentSessionId: string;
  kind: OrderUpsellKind;
  token: string;
  targetLine: OrderUpsellTargetLine;
  vin?: string | null;
  phone?: string | null;
};

/** Stripe Checkout / Payment Link metadata: piesaista maksājumu pasūtījumam un VIN. */
export function buildOrderUpsellStripeMetadata(input: OrderUpsellStripeMetaInput): Record<string, string> {
  const vin = (input.vin ?? "").trim();
  const phone = (input.phone ?? "").trim();
  return {
    fulfillment: "order_upsell",
    upgrade_of: input.parentSessionId,
    order_id: input.parentSessionId,
    upgrade_kind: input.kind,
    upgrade_token: input.token,
    checkout_line: input.targetLine,
    ...(vin ? { vin } : {}),
    ...(phone ? { phone } : {}),
  };
}

export type OrderUpsellCheckoutSessionParams = {
  mode: "payment";
  customer_email: string;
  line_items: [
    {
      price_data: {
        currency: "eur";
        product_data: { name: string; description: string };
        unit_amount: number;
      };
      quantity: 1;
    },
  ];
  success_url: string;
  cancel_url: string;
  metadata: Record<string, string>;
  /** MINI -> dīlera dati: īss atgādinājums Stripe lapā (Nils 02.12, «A»). */
  custom_text?: { submit: { message: string } };
  locale: ClientReportLang;
};

export function buildOrderUpsellCheckoutSessionParams(opts: {
  kind: OrderUpsellKind;
  chargeCents: number;
  parentSessionId: string;
  token: string;
  targetLine: OrderUpsellTargetLine;
  vin?: string | null;
  phone?: string | null;
  email: string;
  origin: string;
  /** Klienta valoda: Stripe lapa, apraksts, atgriešanās lapa. Noklusēti LV. */
  lang?: ClientReportLang | null;
}): OrderUpsellCheckoutSessionParams {
  const vin = (opts.vin ?? "").trim();
  const origin = opts.origin.replace(/\/$/, "");
  const lang = normalizeUpsellLang(opts.lang);
  const back = `${origin}${upsellPublicPath(opts.token, lang)}`;
  const description = upsellPageCopy(lang).stripeDescription;
  return {
    mode: "payment",
    customer_email: opts.email.trim(),
    line_items: [
      {
        price_data: {
          currency: "eur",
          product_data: {
            name: upsellStripeProductName(opts.kind, lang),
            description: vin ? `${description} VIN ${vin}.` : description,
          },
          unit_amount: opts.chargeCents,
        },
        quantity: 1,
      },
    ],
    success_url: `${back}?paid=1`,
    cancel_url: back,
    metadata: buildOrderUpsellStripeMetadata(opts),
    ...(opts.kind === "mini_to_dealer"
      ? { custom_text: { submit: { message: dealerConsentStripeReminder(lang) } } }
      : {}),
    locale: lang,
  };
}

export function isStripeHostedPaymentUrl(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return host === "checkout.stripe.com" || host === "buy.stripe.com";
  } catch {
    return false;
  }
}

export type UpsellDraft = {
  subject: string;
  emailText: string;
  whatsappText: string;
};

/** Pirmais vārds bez LV vokatīva (tulkotajiem tekstiem). */
function foreignFirstName(name?: string | null): string {
  return (name ?? "").trim().split(/\s+/)[0] ?? "";
}

export function buildUpsellDraft(
  opts: {
    kind: OrderUpsellKind;
    vin?: string | null;
    customerName?: string | null;
    car?: string | null;
    url: string;
    priorCents: number;
    chargeCents: number;
    targetCents: number;
    /** Klienta valoda (B2B atskaites valoda / vietnes valoda pasūtot); nav = LV. */
    lang?: ClientReportLang | null;
    /** B2B partneris: paraksts tikai «PROVIN» (Nils 25.11). */
    b2b?: boolean;
  },
  templatesDoc?: MessageTemplatesDoc | null,
): UpsellDraft {
  const emailId =
    opts.kind === "mini_to_dealer"
      ? "email.upsell.mini_to_dealer"
      : opts.kind === "dealer_to_audit"
        ? "email.upsell.dealer_to_audit"
        : "email.upsell.mini_to_audit";
  const waId =
    opts.kind === "mini_to_dealer"
      ? "wa.upsell.mini_to_dealer"
      : opts.kind === "dealer_to_audit"
        ? "wa.upsell.dealer_to_audit"
        : "wa.upsell.mini_to_audit";
  const lang = opts.lang && opts.lang !== "lv" ? opts.lang : null;
  const vars = buildUpsellEmailVars(opts);
  const waVars = buildUpsellWaVars(opts);
  if (lang) {
    // Tulkotajos tekstos nav LV vokatīva / LV ievada - vārds un auto kā ir, tukšs = bez tā.
    const foreign = { vards: foreignFirstName(opts.customerName), auto: (opts.car ?? "").trim() };
    Object.assign(vars, foreign);
    Object.assign(waVars, foreign);
  }
  const emailRendered = renderTemplateById(emailId, vars, templatesDoc, { lang });
  const waRendered = renderTemplateById(waId, waVars, templatesDoc, { lang });
  if (emailRendered?.text && waRendered?.text && emailRendered.subject) {
    const sign = (t: string) => (opts.b2b ? applyB2bSignature(t) : t);
    return {
      subject: emailRendered.subject,
      emailText: sign(emailRendered.text),
      whatsappText: sign(waRendered.text),
    };
  }

  const prior = formatEurFromCents(opts.priorCents);
  const charge = formatEurFromCents(opts.chargeCents);
  const total = formatEurFromCents(opts.targetCents);
  const pay = `Apmaksāt: ${opts.url}`;
  const ttl = "Saite ir derīga 30 dienas.";
  const vinNorm = normalizeVin((opts.vin ?? "").trim());
  const vinPart = isValidVin(vinNorm) ? ` (VIN ${vinNorm})` : "";
  const sign = clientMessageSignOff();

  if (opts.kind === "mini_to_audit") {
    return buildMiniToAuditsRecommendationDraft({
      customerName: opts.customerName,
      vin: opts.vin,
      car: opts.car,
      paymentUrl: opts.url,
      miniPrice: formatEurFromCents(opts.priorCents),
      auditsPrice: formatEurFromCents(opts.targetCents),
      differencePrice: charge,
      dealerAddonPrice: formatEurFromCents(MINI_DEALER_ADDON_CENTS),
    });
  }

  if (opts.kind === "mini_to_dealer") {
    const emailText = [
      "Labdien!",
      "",
      `Jūsu PROVIN MINI pasūtījumam${vinPart} varam pievienot oficiālā dīlera datus. Tajos redzami auto servisa apmeklējumi pie oficiālā dīlera ar nobraukumu, kur dīleris to fiksējis.`,
      "",
      `Jūsu cena: ${charge} (atsevišķi pasūtot: ${formatEurFromCents(DEALER_CATALOG_CENTS)}).`,
      "",
      "Datus pievienosim esošajam pasūtījumam. Jau ievadītā informācija paliek.",
      "",
      pay,
      "",
      ttl,
      "",
      sign,
    ].join("\n");
    const whatsappText = [
      "Labdien!",
      "",
      `Jūsu PROVIN MINI pasūtījumam${vinPart} varam pievienot oficiālā dīlera datus par ${charge}.`,
      "",
      "Dati papildinās esošo pasūtījumu.",
      "",
      pay,
      "",
      sign,
    ].join("\n");
    return {
      subject: provinEmailSubject("Piedāvājums: oficiālie dīlera dati", { vin: opts.vin }),
      emailText,
      whatsappText,
    };
  }

  const emailLead =
    `Jūsu pasūtījumu${vinPart} varam papildināt līdz pilnai PROVIN AUDITS pārbaudei. Tad redzēsiet visu auto vēsturi, ne tikai dīlera ierakstus.`;
  const waLead =
    `Jūsu oficiālā dīlera datu pasūtījumam${vinPart} varam sagatavot pilno PROVIN AUDITU tajā pašā pasūtījumā.`;

  const emailText = [
    "Labdien!",
    "",
    emailLead,
    "",
    `Jau samaksāts: ${prior}`,
    `Papildu apmaksa: ${charge}`,
    `Kopā: ${total}`,
    "",
    "Jau ievadītie dati paliek. Pievienosim to, kas vēl trūkst: bojājumu vēsturi, izsoļu fotogrāfijas, sludinājuma un risku analīzi.",
    "",
    pay,
    "",
    ttl,
    "",
    sign,
  ].join("\n");

  const whatsappText = [
    "Labdien!",
    "",
    waLead,
    "",
    `Jau samaksāts: ${prior}`,
    `Papildu apmaksa: ${charge}`,
    `Kopā: ${total}`,
    "",
    "Jau ievadītie dati paliek.",
    "",
    pay,
    "",
    sign,
  ].join("\n");

  return {
    subject: provinEmailSubject("Piedāvājums: PROVIN AUDITS", { vin: opts.vin }),
    emailText,
    whatsappText,
  };
}

export function ensureUpsellUrlInText(text: string, url: string): string {
  if (text.includes(url)) return text;
  if (text.includes(MINI_TO_AUDITS_PAYMENT_LINK_PLACEHOLDER)) {
    return text.split(MINI_TO_AUDITS_PAYMENT_LINK_PLACEHOLDER).join(url);
  }
  const trimmed = text.trim();
  return trimmed ? `${trimmed}\n\nApmaksāt: ${url}` : `Apmaksāt: ${url}`;
}

export function buildUpsellPaidEmail(opts: {
  vin?: string | null;
  chargeCents: number;
}): { subject: string; text: string } {
  return {
    subject: provinEmailSubject("Papildu apmaksa saņemta", { vin: opts.vin }),
    text: [
      "Labdien!",
      "",
      `Paldies, saņēmām papildu apmaksu ${formatEurFromCents(opts.chargeCents)} par Jūsu pasūtījumu.`,
      "",
      "Papildināto atskaiti sagatavosim 48 stundu laikā. Jau nosūtītie materiāli un ievadītie dati paliek spēkā.",
      "",
      clientMessageSignOff(),
    ].join("\n"),
  };
}

/** Papildinājuma lapa klienta valodā (vietnē ir /lv /en /ru /de). */
export function upsellPublicPath(token: string, lang?: ClientReportLang | null): string {
  return `/${normalizeUpsellLang(lang)}/papildinajums/${token}`;
}
