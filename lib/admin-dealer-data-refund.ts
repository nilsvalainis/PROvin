/**
 * Admin dīlera no_data atmaksas paziņojums.
 * B2C Stripe (Nils 26.11): automātiski NEKAD. Poga «Atgriezt maksājumu» atver logu (summa, kanāls,
 * klienta valodā sagatavots temats + teksts, priekšskats); tikai pēc «Atgriezt X € un nosūtīt»
 * notiek Stripe atmaksa un aiziet Nila apstiprinātais (rediģētais) teksts.
 * B2B: poga arī pie failed / trūkstoša job; tad API saņem override: true.
 */

import { CLIENT_REPORT_LANGS, type ClientReportLang } from "@/lib/client-report-i18n";
import { dealerDataJobWaitsForUpstream, type DealerDataJob, type DealerRefundRecord } from "@/lib/dealer-data-job-types";
import { formatEurFromCents } from "@/lib/order-upsell";
import { isValidOrderEmail } from "@/lib/order-field-validation";
import { withDealerSignalsMessageBlock } from "@/lib/dealer-signals";

export type DealerRefundActionKind = "stripe" | "wallet" | "credit";

export type DealerRefundEmailError = "no_recipient" | "send_failed";

export type DealerRefundJobView = Pick<DealerDataJob, "status"> & {
  refund?: unknown;
  error?: string;
};

/** Poga: canRefund, vēl nav atmaksāts, un no_data / failed / job nav. */
export function shouldShowDealerRefundButton(opts: {
  canRefund?: boolean;
  job: DealerRefundJobView | null;
}): boolean {
  if (!opts.canRefund) return false;
  if (opts.job?.refund) return false;
  if (!opts.job) return true;
  // OneAuto serveris nestrādā / gaida atkārtojumu (Nils 27.11): tā nav «datu nav» - atmaksu nepiedāvājam.
  if (dealerDataJobWaitsForUpstream(opts.job)) return false;
  return opts.job.status === "no_data" || opts.job.status === "failed" || opts.job.status === "no_vin";
}

/** API `override: true`, ja statuss nav tīrs no_data (failed vai job nav). */
export function dealerRefundNeedsOverride(job: DealerRefundJobView | null): boolean {
  return job == null || job.status !== "no_data";
}

export function resolveDealerRefundActionKind(opts: {
  sessionId: string;
  walletRefund?: boolean;
}): DealerRefundActionKind {
  if (opts.walletRefund) return "wallet";
  if (opts.sessionId.startsWith("manual_order_")) return "credit";
  return "stripe";
}

export type DealerRefundRequestBody = {
  sessionId: string;
  override?: true;
};

/** B2B kredīts / maks: esošais ceļš (B2C Stripe iet caur atmaksas logu, sk. `parseDealerStripeRefundMessage`). */
export function buildDealerRefundRequestBody(opts: {
  sessionId: string;
  kind: DealerRefundActionKind;
  override?: boolean;
}): DealerRefundRequestBody {
  return {
    sessionId: opts.sessionId,
    ...(opts.override ? { override: true as const } : {}),
  };
}

export type DealerRefundChannel = "email" | "whatsapp";

/** Nila apstiprinātais teksts, ko Stripe atmaksas API saņem no loga. */
export type DealerStripeRefundMessage = {
  channel: DealerRefundChannel;
  subject: string;
  text: string;
  lang: ClientReportLang;
  /**
   * Logā bija ieslēgts «Signāli tekstā» (Nils 29.11). Serveris tekstu NEMAINA - tikai atzīmē
   * atmaksas ierakstā, ka signāli aizgāja, lai sūtīšanas logs tos otrreiz nepiedāvā.
   */
  signalsIncluded?: true;
};

export const DEALER_REFUND_SUBJECT_MAX = 180;
export const DEALER_REFUND_TEXT_MAX = 12_000;

export type DealerStripeRefundMessageError = "channel_required" | "subject_required" | "text_required";

/**
 * Stripe atmaksa bez loga teksta nav iespējama (Nils 26.11): kanāls obligāts, tekstam jābūt,
 * e-pastam arī temats. Bez tā API atmaksu neveic (vecais «uzreiz + šablons» ceļš slēgts).
 */
export function parseDealerStripeRefundMessage(
  o: Record<string, unknown>,
): { ok: true; message: DealerStripeRefundMessage } | { ok: false; error: DealerStripeRefundMessageError } {
  const channel = o.channel === "email" || o.channel === "whatsapp" ? o.channel : null;
  if (!channel) return { ok: false, error: "channel_required" };
  const text = String(o.text ?? "").replace(/\r\n/g, "\n").trim().slice(0, DEALER_REFUND_TEXT_MAX);
  if (!text) return { ok: false, error: "text_required" };
  const subject = String(o.subject ?? "").trim().slice(0, DEALER_REFUND_SUBJECT_MAX);
  if (channel === "email" && !subject) return { ok: false, error: "subject_required" };
  const rawLang = String(o.lang ?? "").trim().toLowerCase();
  const lang = (CLIENT_REPORT_LANGS as readonly string[]).includes(rawLang) ? (rawLang as ClientReportLang) : "lv";
  return {
    ok: true,
    message: {
      channel,
      subject: channel === "email" ? subject : "",
      text,
      lang,
      ...(o.signalsIncluded === true ? { signalsIncluded: true as const } : {}),
    },
  };
}

/** LV e-pasta fakti (summa uz karti, 1-7 dienas bankā) - kā agrāk atmaksas e-pastā; citās valodās nav. */
export function dealerRefundEmailFacts(lang: string, amountCents: number): { value: string; label: string }[] {
  if (lang !== "lv" || !(amountCents > 0)) return [];
  return [
    { value: formatEurFromCents(amountCents), label: "atmaksāts uz karti" },
    { value: "1-7", label: "dienas bankā" },
  ];
}

/** Galvenā loga poga: «Atgriezt 17,49 € un nosūtīt» (WhatsApp - «un atvērt WhatsApp»). */
export function dealerStripeRefundButtonLabel(amountCents: number | null | undefined, channel: DealerRefundChannel): string {
  const amount = typeof amountCents === "number" && amountCents > 0 ? `${formatEurFromCents(amountCents)} ` : "";
  return channel === "whatsapp" ? `Atgriezt ${amount}un atvērt WhatsApp` : `Atgriezt ${amount}un nosūtīt`;
}

/** API kļūdas kods -> īss teksts logā (latviski). */
export function dealerStripeRefundErrorLv(code: string | null | undefined, detail?: string | null): string {
  switch (code) {
    case "already_refunded":
      return "Šis pasūtījums jau ir atmaksāts - otrreiz atmaksāt nevar.";
    case "already_refunded_external":
      return "Stripe atmaksa jau ir veikta (ārpus sistēmas) - otrreiz NEatmaksāja, ziņa NAV nosūtīta. Spied pogu vēlreiz, lai sūtītu tikai ziņu.";
    case "refund_in_progress":
      return "Atmaksa jau notiek (cits pieprasījums). Pagaidi minūti un atjauno lapu.";
    case "refund_failed":
      return `Stripe atmaksa neizdevās - e-pasts NAV nosūtīts.${detail ? ` (${detail})` : ""}`;
    case "not_no_data":
      return "Ielases statuss nav «datu nav» - atmaksa šeit nav atļauta.";
    case "not_paid":
      return "Pasūtījums nav apmaksāts.";
    case "amount_above_cap":
      return "Summa pārsniedz dīlera datu cenu - atmaksā Stripe pārvaldē.";
    case "amount_missing":
      return "Nav zināma samaksātā summa.";
    case "payment_intent_missing":
      return "Stripe maksājums nav atrasts.";
    case "no_recipient":
    case "invalid_customer_email":
      return "Nav derīga klienta e-pasta (sadaļa «Klienta dati»).";
    case "subject_required":
      return "Temats ir tukšs.";
    case "text_required":
      return "Teksts ir tukšs.";
    case "channel_required":
      return "Izvēlies kanālu.";
    case "store_error":
      return "Neizdevās saglabāt stāvokli - atmaksa netika sākta. Mēģināt vēlreiz.";
    case "partially_refunded":
      return "Stripe jau ir daļēja atmaksa - ziņa NAV nosūtīta. Pabeidz atmaksu Stripe pārvaldē.";
    case "stripe_check_failed":
      return "Neizdevās pārbaudīt Stripe atmaksas - atmaksa un ziņa NAV veiktas. Mēģināt vēlreiz.";
    case "refund_not_done":
      return "Atmaksa vēl nav veikta - ziņu par atmaksu nesūta.";
    default:
      return code ? `Atmaksa neizdevās: ${code}` : "Atmaksa neizdevās.";
  }
}

export function resolveDealerRefundClientEmail(
  candidates: Array<string | null | undefined>,
): string {
  for (const raw of candidates) {
    const to = (raw ?? "").trim();
    if (to && isValidOrderEmail(to)) return to;
  }
  return "";
}

const DEALER_REFUND_OVERRIDE_CONFIRM =
  "Ielases statuss nav «nav datu» (kļūda vai ielase nav palaista). Atmaksa tiks veikta ar override ārpus parastā «nav datu» nosacījuma.";

export function dealerRefundConfirmMessage(
  kind: DealerRefundActionKind,
  opts?: { override?: boolean },
): string {
  const base =
    kind === "wallet"
      ? "Atgriezt summu partnera atlikumā? Partneris saņems IRISS e-pastu."
      : kind === "credit"
        ? "Atgriezt 1 dīlera kredītu partnera kontā? E-pastu sūti atsevišķi ar „Nosūtīt e-pastu”."
        : "Atgriezt maksājumu pilnā apmērā? Darbība ir neatgriezeniska.";
  if (!opts?.override) return base;
  return `${DEALER_REFUND_OVERRIDE_CONFIRM} ${base}`;
}

/** Viena vieta: confirm teksts + API ķermenis (override tikai failed / bez job). */
export function planDealerRefund(opts: {
  sessionId: string;
  walletRefund?: boolean;
  job: DealerRefundJobView | null;
}): {
  kind: DealerRefundActionKind;
  override: boolean;
  confirmMessage: string;
  requestBody: DealerRefundRequestBody;
} {
  const kind = resolveDealerRefundActionKind(opts);
  const override = dealerRefundNeedsOverride(opts.job);
  return {
    kind,
    override,
    confirmMessage: dealerRefundConfirmMessage(kind, { override }),
    requestBody: buildDealerRefundRequestBody({
      sessionId: opts.sessionId,
      kind,
      override,
    }),
  };
}

export function dealerRefundResultNotice(opts: {
  kind: DealerRefundActionKind;
  ok: boolean;
  emailSent?: boolean;
  emailError?: DealerRefundEmailError | string | null;
  error?: string;
  /** Operators izvēlējās atmaksu bez e-pasta. */
  emailSkipped?: boolean;
}): string {
  if (!opts.ok) {
    return `Atmaksa neizdevās: ${opts.error ?? "nezināma kļūda"}`;
  }
  if (opts.kind === "wallet") {
    return opts.emailSent
      ? "Summa atgriezta partnera atlikumā. IRISS e-pasts nosūtīts."
      : "Summa atgriezta partnera atlikumā. E-pastu nesanāca nosūtīt, mēģini pogu vēlreiz.";
  }
  if (opts.kind === "credit") {
    return "Kredīts atgriezts partnera kontā. Nosūti e-pastu ar „Nosūtīt e-pastu”, ja vajag.";
  }
  if (opts.emailSent) {
    return "Atmaksa veikta. E-pasts nosūtīts klientam.";
  }
  if (opts.emailSkipped) {
    return "Atmaksa veikta bez e-pasta (Tava izvēle).";
  }
  if (opts.emailError === "no_recipient") {
    return "Atmaksa veikta, bet klienta e-pasta nav. Ieraksti adresi un nosūti ar „Nosūtīt e-pastu”.";
  }
  return "Atmaksa veikta, bet e-pastu nesanāca nosūtīt. Nosūti ar „Nosūtīt e-pastu”.";
}

/** E-pasta dialogs pēc atmaksas: tikai ja paziņojums nav aizgājis. */
export function shouldOpenDealerRefundEmailSheet(opts: {
  kind: DealerRefundActionKind;
  ok: boolean;
  emailSent?: boolean;
}): boolean {
  if (!opts.ok) return false;
  if (opts.kind === "wallet") return false;
  if (opts.kind === "credit") return true;
  return opts.emailSent !== true;
}

export function dealerRefundEmailSheetHint(opts: {
  kind: DealerRefundActionKind;
  emailSent?: boolean;
}): string | null {
  if (opts.kind === "stripe" && opts.emailSent !== true) {
    return "Atmaksa jau veikta, bet e-pasts nav nosūtīts. Pārbaudi adresi un nospied „Nosūtīt”.";
  }
  return null;
}

/** Brīdinājums pirms otra e-pasta par to pašu atmaksu. */
export function dealerRefundEmailAlreadySentPrompt(refund: { emailSentAt?: string } | null | undefined): string | null {
  const at = (refund?.emailSentAt ?? "").trim();
  if (!at) return null;
  const d = new Date(at);
  const when = Number.isNaN(d.getTime())
    ? at
    : d.toLocaleString("lv-LV", { timeZone: "Europe/Riga", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  return `E-pasts par šo atmaksu jau nosūtīts (${when}). Sūtīt vēlreiz?`;
}

/**
 * «Signāli tekstā» ķeksis atmaksas logā (Nils 29.11): ieslēdzot bloks ielikts pirms PROVIN AUDITA
 * rindkopas (kā sūtīšanas logā), izslēdzot - izņemts. Nila labojumi pārējā tekstā paliek.
 */
export function toggleDealerRefundSignalsInText(text: string, block: string | null | undefined, on: boolean): string {
  const b = (block ?? "").trim();
  if (!b) return text;
  if (on) return withDealerSignalsMessageBlock(text, b);
  if (!text.includes(b)) return text;
  return text
    .replace(b, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Piezīme sūtīšanas logā «Datu nav (atmaksa)», ja signāli jau aizgāja atmaksas ziņā. */
export function dealerRefundSignalsSentNote(
  refund: { signalsSentAt?: string; signalsChannel?: DealerRefundChannel } | null | undefined,
): string | null {
  if (!(refund?.signalsSentAt ?? "").trim()) return null;
  return refund?.signalsChannel === "whatsapp"
    ? "Signāli jau nosūtīti atmaksas WhatsApp ziņā"
    : "Signāli jau nosūtīti atmaksas e-pastā";
}

/**
 * Stripe jau esošā atmaksa šim maksājumam (piem. Nils atmaksāja tieši Stripe pārvaldē).
 * `amountRefundedCents` = charge.amount_refunded.
 */
export type StripeExistingRefund = {
  amountRefundedCents: number;
  refundId: string | null;
  /** Pēdējās atmaksas laiks ISO (Stripe `created`). */
  at: string | null;
};

export type StripeExistingRefundDecision =
  | { kind: "none" }
  | { kind: "full"; amountCents: number }
  | { kind: "partial"; amountCents: number };

/**
 * Nils 29.11: atmaksa ārpus sistēmas jāatpazīst, nevis jāatmaksā vēlreiz.
 * Pilna (>= pasūtījuma summa) - ierakstām job un sūtām tikai ziņu; daļēja - nekā nesūtām.
 */
export function decideStripeExistingRefund(
  existing: StripeExistingRefund | null | undefined,
  orderAmountCents: number,
): StripeExistingRefundDecision {
  const cents = existing?.amountRefundedCents ?? 0;
  if (!(cents > 0)) return { kind: "none" };
  return cents >= orderAmountCents ? { kind: "full", amountCents: cents } : { kind: "partial", amountCents: cents };
}

/** Job ieraksts Stripe pārvaldē (ārpus sistēmas) veiktai atmaksai. */
export function externalStripeRefundRecord(
  existing: StripeExistingRefund,
  opts: { paymentIntentId: string; nowIso: string },
): DealerRefundRecord {
  return {
    at: existing.at || opts.nowIso,
    amountCents: existing.amountRefundedCents,
    stripeRefundId: existing.refundId || `external_${opts.paymentIntentId}`,
    by: "stripe_external",
    reason: "stripe_external_refund",
    kind: "stripe",
  };
}

/** Situācijas, kuru tekstā teikts «atmaksājām» - B2C tās drīkst sūtīt tikai pēc atmaksas (Nils 29.11). */
export function dealerSendSituationNeedsRefund(situation: string): boolean {
  return situation === "no_data" || situation === "cancelled";
}

/** «Atmaksa jau veikta 29.11» (Rīgas laikā). */
export function dealerRefundAlreadyDoneLabel(at: string | null | undefined): string {
  const t = Date.parse((at ?? "").trim());
  if (!Number.isFinite(t)) return "Atmaksa jau veikta";
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Riga", day: "2-digit", month: "2-digit" }).formatToParts(new Date(t));
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? "";
  return `Atmaksa jau veikta ${get("day")}.${get("month")}`;
}

/** Atmaksas GET atbilde (tikai lasa): ko sūtīšanas un atmaksas logi zina pirms pogas. */
export type DealerRefundPrep = {
  allowed: boolean;
  reason?: string;
  amountCents: number | null;
  override: boolean;
  /** Atmaksa jau veikta (job ieraksts vai Stripe) - poga tikai sūta ziņu. */
  refunded: { at: string | null; amountCents: number; source: "job" | "stripe" } | null;
};

export type DealerSendRefundPlan =
  /** «Dati gatavi» / arhīvs - atmaksa nav saistīta. */
  | { kind: "none" }
  /** B2C: poga «Atmaksāt X € un sūtīt» - Stripe atmaksa, ziņa tikai pēc veiksmes. */
  | { kind: "refund_and_send"; amountCents: number; override: boolean }
  /** B2C: atmaksa jau ir - tikai ziņa (caur atmaksas maršrutu, kas to pārbauda vēlreiz). */
  | { kind: "send_only"; at: string | null; amountCents: number }
  | { kind: "loading" }
  /** B2C: atmaksa nav iespējama - ziņu par atmaksu nesūta. */
  | { kind: "blocked"; message: string }
  /** B2B: atmaksas loģika nemainīta - tikai brīdinājums, ja vēl nav atmaksāts. */
  | { kind: "b2b"; refunded: boolean };

/** Sūtīšanas logs «Datu nav (atmaksa)» / «Atcelts»: ko poga dara (Nils 29.11, incidents WDC1641221A079595). */
export function planDealerSendRefund(opts: {
  situation: string;
  sessionId: string;
  b2b: boolean;
  /** B2B: job.refund ir (kredīts / atlikums). */
  b2bRefunded: boolean;
  prep: DealerRefundPrep | null;
  prepError?: string | null;
}): DealerSendRefundPlan {
  if (!dealerSendSituationNeedsRefund(opts.situation)) return { kind: "none" };
  if (opts.b2b || !opts.sessionId.startsWith("cs_")) return { kind: "b2b", refunded: opts.b2bRefunded };
  if (opts.prepError) return { kind: "blocked", message: opts.prepError };
  if (!opts.prep) return { kind: "loading" };
  if (opts.prep.refunded) {
    return { kind: "send_only", at: opts.prep.refunded.at, amountCents: opts.prep.refunded.amountCents };
  }
  if (!opts.prep.allowed || !(opts.prep.amountCents && opts.prep.amountCents > 0)) {
    return { kind: "blocked", message: `${dealerStripeRefundErrorLv(opts.prep.reason)} Ziņu par atmaksu nesūta.` };
  }
  return { kind: "refund_and_send", amountCents: opts.prep.amountCents, override: opts.prep.override };
}

/** Sūtīšanas loga poga, kad tā atmaksā: «Atmaksāt 17,49 € un sūtīt». */
export function dealerSendRefundButtonLabel(amountCents: number, channel: DealerRefundChannel): string {
  const amount = formatEurFromCents(amountCents);
  return channel === "whatsapp" ? `Atmaksāt ${amount} un atvērt WhatsApp` : `Atmaksāt ${amount} un sūtīt`;
}
