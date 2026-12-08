/**
 * OFICIĀLĀ DĪLERA DATI - automātiskās ielases darba stāvoklis.
 * Tīri tipi un lēmumi (bez server-only), lai loģiku var pārbaudīt testos.
 */

import {
  normalizeDealerShadowFeedback,
  normalizeDealerShadowGate,
  type DealerShadowFeedback,
  type DealerShadowGate,
} from "@/lib/dealer-shadow-types";
import { oneautoPayloadIsNoData, oneautoResultTone } from "@/lib/oneauto-catalog";
import { parseReportPurpose, type ReportPurpose } from "@/lib/report-purpose";

export type DealerDataJobStatus =
  /** Apmaksāts, ielase vēl nav sākta. */
  | "pending"
  /** Ielase notiek (vai iestrēgusi). */
  | "running"
  /** Dati saņemti un ierakstīti avotā. */
  | "done"
  /** API atbildēja, ka konkrētajam VIN datu nav - refund kandidāts. */
  | "no_data"
  /** Tehniska kļūda; operators var mēģināt vēlreiz. */
  | "failed"
  /**
   * OneAuto serveris neatbildēja (5xx / taimauts / tīkls) - nav kļūda, cron atkārtos pats
   * pēc 10 min, 30 min, 2 h (Nils 27.11). Atmaksa nav pamatota, klientam nekas netiek sūtīts.
   */
  | "retry_wait"
  /** Klients ievadīja numurzīmi, bet VIN caur CSDD neizdevās atrast - ielase nav iespējama. */
  | "no_vin";

export type DealerDataJob = {
  sessionId: string;
  vin: string;
  status: DealerDataJobStatus;
  /** Cik reizes ielase mēģināta (ieskaitot neveiksmīgās). */
  attempts: number;
  createdAt: string;
  updatedAt: string;
  startedAt?: string;
  finishedAt?: string;
  /** Cik servisa ierakstu ielasīts (0 pie no_data). */
  serviceEventCount?: number;
  /** Vai AI komentāri (eļļas intervāli + komentāri) ģenerēti. */
  aiGenerated?: boolean;
  /** Pēdējās kļūdas īss kods vai teksts. */
  error?: string;
  /** Kas palaida: Stripe webhook vai operators adminā. */
  trigger?: "webhook" | "cron" | "manual";
  /** Stripe Checkout «Atskaites mērķis». Veciem darbiem nav. */
  reportPurpose?: ReportPurpose;
  /** Aizpildās tikai pēc veiksmīgas atmaksas; klāt esot, poga vairs nestrādā. */
  refund?: DealerRefundRecord;
  /**
   * Maksas OneAuto produktu iznākumi. `ok` / `no_data` nozīmē, ka šo produktu
   * vairs nedrīkst izsaukt šim pasūtījumam (arī retry).
   */
  paidOutcomes?: Partial<Record<DealerAutoProductId, DealerPaidProductOutcome>>;
  /** RAW: OEM rindas paliek oriģinālvalodā. Cron ņem no šī lauka, ja piezīmes nav. */
  skipTranslate?: boolean;
  /** Komentāra valoda, kurā Gemini jau uzrakstīja melnrakstu. */
  commentLang?: DealerCommentOutputLang;
  /** Saglabātie OneAuto rezultāti, lai retry varētu pārrakstīt melnrakstu bez jauna maksas zvana. */
  oneautoResults?: Record<string, unknown>;
  /** Agrākais brīdis nākamajam automātiskajam mēģinājumam (cron ik 5 min). */
  nextRetryAt?: string;
  /** Cik reizes OneAuto atbildēja 202 «apstrādē» (ātrie atkārtojumi, neskaita pie griestiem). */
  pendingRetries?: number;
  /** Cik automātisko atkārtojumu jau ieplānots pēc OneAuto 5xx / taimauta (0-3, sk. `retry_wait`). */
  upstreamRetries?: number;
  /** Pašreizējās palaišanas nomas id (CAS slēdzene): maksas soļi notiek tikai, kamēr tas sakrīt. */
  runId?: string;
  /** Kad vēsture pirmoreiz ierakstīta melnrakstā (atkārtojumi vairs netulko un nepārraksta auto laukus). */
  draftWrittenAt?: string;
  /** OneAuto 202: pieprasījuma id, ko atkārtojumā aptaujā (nevis sūta jaunu pieprasījumu). */
  pendingRequestId?: string;
  /** Iepriekšējā VIN rezultāti pēc VIN maiņas (netiek sapludināti ar jauno VIN). */
  archived?: DealerDataJobArchive[];
  /** Pasūtījuma numurzīme (ja klients ievadīja numuru, ne VIN). */
  plate?: string;
  /** «Nav VIN»: cik reizes numurzīme → VIN konversija jau mēģināta (cron griesti). */
  plateAttempts?: number;
  /** Pēdējais admina paziņojums par šo darbu (push + e-pasts) - viens paziņojums uz problēmu. */
  alert?: DealerDataAlertRecord;
  /** Ēnu režīms (Nils 22.11): kvalitātes pārbaudes spriedums - klientam nekas netiek sūtīts. */
  shadowGate?: DealerShadowGate;
  /** Admina atsauksme par spriedumu (sūtīšanas formā). */
  shadowFeedback?: DealerShadowFeedback;
  /**
   * Atmaksa notiek tieši tagad (Stripe pieprasījums ceļā). Otra «Atgriezt» poga šajā laikā
   * saņem atteikumu - dubulta atmaksa / dubults e-pasts nav iespējams (Nils 26.11).
   */
  refundPendingAt?: string;
};

export type DealerDataJobArchive = {
  vin: string;
  at: string;
  paidOutcomes?: Partial<Record<DealerAutoProductId, DealerPaidProductOutcome>>;
  oneautoResults?: Record<string, unknown>;
};

export type DealerDataAlertRecord = {
  /** Problēmas atslēga (piem. "no_vin", "failed_final"); tā pati atslēga otrreiz netiek sūtīta. */
  key: string;
  at: string;
};

export type DealerRefundRecord = {
  at: string;
  amountCents: number;
  stripeRefundId: string;
  /** Operatora e-pasts no admin sesijas. */
  by: string;
  reason: string;
  kind?: "stripe" | "credit" | "wallet";
  /** B2B maka atmaksas e-pasts nosūtīts (idempotence). */
  emailSentAt?: string;
  /**
   * «Signāli ārpus dīlera datiem» bija atmaksas ziņā (Nils 29.11): sūtīšanas logā «Datu nav (atmaksa)»
   * signālu ķeksis tad noklusējumā izslēgts, lai klients nesaņem tos divreiz.
   */
  signalsSentAt?: string;
  signalsChannel?: "email" | "whatsapp";
};

export type DealerRefundDecision =
  | { allowed: true; amountCents: number }
  | {
      allowed: false;
      reason:
        | "already_refunded"
        | "not_no_data"
        | "not_dealer_product"
        | "amount_missing"
        | "amount_above_cap"
        | "not_paid";
    };

/**
 * Vienīgais vārti uz naudas kustību. Atmaksu ļaujam tikai tad, kad API
 * apstiprināja, ka datu nav: tehniska kļūda ir mūsu problēma, ne klienta.
 */
export function decideDealerRefund(args: {
  job: DealerDataJob | null;
  amountTotalCents: number | null | undefined;
  paid: boolean;
  /** Operators var apzināti apiet `no_data` prasību (piem. klients atcēla). */
  override?: boolean;
  /** Vai sesija ir dīlera produkts (darbs eksistē vai checkout_line/cena). `false` - override aizliegts. */
  dealerProduct?: boolean;
}): DealerRefundDecision {
  if (!args.paid) return { allowed: false, reason: "not_paid" };
  if (args.job?.refund) return { allowed: false, reason: "already_refunded" };
  if (args.override && !args.job && args.dealerProduct === false) {
    return { allowed: false, reason: "not_dealer_product" };
  }
  if (!args.override && args.job?.status !== "no_data") {
    return { allowed: false, reason: "not_no_data" };
  }
  const cents = args.amountTotalCents;
  if (typeof cents !== "number" || !Number.isFinite(cents) || cents <= 0) {
    return { allowed: false, reason: "amount_missing" };
  }
  if (cents > DEALER_REFUND_MAX_CENTS) return { allowed: false, reason: "amount_above_cap" };
  return { allowed: true, amountCents: Math.floor(cents) };
}

/** Dīlera produkta cenu josla: 11,00 līdz 30,00 €. Zem MINI (39,99) un audita. */
export const DEALER_DATA_MIN_AMOUNT_CENTS = 1100;
export const DEALER_DATA_MAX_AMOUNT_CENTS = 3000;

/**
 * Atmaksas griesti. Dīlera produkts ir ≤ 30,00 €; augstāka summa nozīmē,
 * ka pasūtījumā ir arī citas pozīcijas, kuras šī poga nedrīkst skart.
 */
export const DEALER_REFUND_MAX_CENTS = DEALER_DATA_MAX_AMOUNT_CENTS;

/** Atmaksas slēdzenes ilgums: pēc tam (piem. funkcija nogalināta) poga atkal strādā. */
export const DEALER_REFUND_LOCK_MS = 2 * 60 * 1000;

/**
 * Vai drīkst sākt atmaksu (Nils 26.11: dubulta atmaksa nav iespējama).
 * Jau atmaksāts - nekad; cita atmaksa ceļā (svaiga slēdzene) - pagaidām nē.
 */
export function decideDealerRefundLock(
  job: Pick<DealerDataJob, "refund" | "refundPendingAt"> | null,
  nowMs: number = Date.now(),
): { ok: true } | { ok: false; reason: "already_refunded" | "refund_in_progress" } {
  if (job?.refund) return { ok: false, reason: "already_refunded" };
  const at = Date.parse(job?.refundPendingAt ?? "");
  if (Number.isFinite(at) && nowMs - at < DEALER_REFUND_LOCK_MS) return { ok: false, reason: "refund_in_progress" };
  return { ok: true };
}

/** Cik ilgi `running` uzskatām par dzīvu, pirms ļaujam pārstartēt. */
export const DEALER_DATA_STALE_RUNNING_MS = 10 * 60 * 1000;

/** Pēc tik neveiksmēm automātika apstājas un gaida operatoru. */
export const DEALER_DATA_MAX_AUTO_ATTEMPTS = 3;

/**
 * Automātiski ielasāmie OneAuto produkti pēc dīlera RAW/PRO apmaksas (Nila lēmums 20.11.2026).
 * OE Service History Europe (€3.00) vienmēr. Ja vēsturei ir ieraksti - OBLIGĀTI viens VIN
 * dekodēšanas avots: OE VIN Lookup (€0.36); ja tas datus nedod (206 / nav ierakstu / kļūda),
 * tad VIN Decoder (€0.18). Ja vēsture tukša - neviens no tiem. Katrs maksas produkts tiek
 * pirkts ne vairāk kā vienreiz uz pasūtījumu.
 */
export const DEALER_ALWAYS_AUTO_PRODUCT_IDS = ["oe_service_history"] as const;
export const DEALER_FOLLOWUP_AUTO_PRODUCT_IDS = ["oe_vin_lookup", "vin_decoder"] as const;
export const DEALER_AUTO_PRODUCT_IDS = ["oe_service_history", "oe_vin_lookup", "vin_decoder"] as const;
export type DealerAutoProductId = (typeof DEALER_AUTO_PRODUCT_IDS)[number];

export type DealerPaidProductOutcome = "ok" | "no_data" | "failed" | "pending";

export type DealerCommentOutputLang = "lv" | "en" | "de" | "ru" | "source";

export const DEALER_DATA_RETRY_NO_RECHARGE_HINT =
  "Atkārtot ielasi? Jau saņemtie maksas avoti (OE Service History, OE VIN Lookup, VIN Decoder) netiks izsaukti vēlreiz.";

export function dealerPaidOutcomeFromResult(
  result: { ok?: boolean; error?: string; payload?: unknown; message?: string } | null | undefined,
): DealerPaidProductOutcome | null {
  if (!result) return null;
  if (result.error === "pending") return "pending";
  if (result.error === "no_data") return "no_data";
  // OneAuto HTTP 206 ar tekstu „There is no data available ... You have not been charged.”
  // ir galīgs „datu nav” (nav iekasēts), nevis tehniska kļūda: citādi darbs krīt uz
  // „Kļūda: http_206”, cron to atkārto 3x un jau saņemtā vēsture netiek ierakstīta.
  // 206 bez šī teksta paliek „failed” (tukša atbilde ≠ vēstures nav).
  if (
    result.error === "http_206" &&
    oneautoPayloadIsNoData(result.payload, result.message ?? "")
  ) {
    return "no_data";
  }
  if (result.ok === true) return "ok";
  return "failed";
}

export function isDealerPaidProductSettled(
  outcome: DealerPaidProductOutcome | null | undefined,
): boolean {
  return outcome === "ok" || outcome === "no_data";
}

export function mergeDealerPaidOutcomes(
  previous: Partial<Record<DealerAutoProductId, DealerPaidProductOutcome>> | null | undefined,
  incoming: Partial<Record<DealerAutoProductId, DealerPaidProductOutcome>> | null | undefined,
): Partial<Record<DealerAutoProductId, DealerPaidProductOutcome>> {
  const out: Partial<Record<DealerAutoProductId, DealerPaidProductOutcome>> = { ...(previous ?? {}) };
  if (!incoming) return out;
  for (const id of DEALER_AUTO_PRODUCT_IDS) {
    const next = incoming[id];
    if (!next) continue;
    const cur = out[id];
    if (cur === "ok") continue;
    if (isDealerPaidProductSettled(cur) && next === "failed") continue;
    if (isDealerPaidProductSettled(cur) && next === "pending") continue;
    out[id] = next;
  }
  return out;
}

export function selectDealerAutoProductsToFetch(
  existing: Partial<Record<DealerAutoProductId, DealerPaidProductOutcome | null | undefined>>,
): DealerAutoProductId[] {
  return DEALER_ALWAYS_AUTO_PRODUCT_IDS.filter((id) => !isDealerPaidProductSettled(existing[id] ?? null));
}

/**
 * Pārparsēšana no saglabātā RAW (Nils 23.11.2026, nākotnes datumu labojums): drīkst tikai, ja neviens
 * OneAuto maksas solis vairs nav vajadzīgs. Atgriež iemeslu, kāpēc NEdrīkst, vai null.
 */
export function dealerRawReparseBlocker(
  job: Pick<DealerDataJob, "vin" | "status" | "paidOutcomes" | "oneautoResults" | "serviceEventCount"> | null,
): "no_job" | "not_finished" | "paid_step_needed" | "no_raw" | null {
  if (!job || !job.vin.trim()) return "no_job";
  if (job.status !== "done" && job.status !== "no_data") return "not_finished";
  const outcomes = job.paidOutcomes ?? {};
  if (selectDealerAutoProductsToFetch(outcomes).length > 0) return "paid_step_needed";
  const results = (job.oneautoResults ?? {}) as Record<string, { ok?: boolean; error?: string; payload?: unknown } | undefined>;
  if (!results.oe_service_history?.payload) return "no_raw";
  const next = planDealerVinDecodeStep({
    historyHasEntries: (job.serviceEventCount ?? 0) > 0,
    lookupOutcome: outcomes.oe_vin_lookup,
    lookupGaveData: dealerDecodeResultGaveData(results.oe_vin_lookup),
    decoderOutcome: outcomes.vin_decoder,
    decoderGaveData: dealerDecodeResultGaveData(results.vin_decoder),
  });
  return next ? "paid_step_needed" : null;
}

export function shouldAutoFetchOeVinLookup(args: {
  historyHasEntries: boolean;
  lookupOutcome?: DealerPaidProductOutcome | null;
}): boolean {
  return args.historyHasEntries && !isDealerPaidProductSettled(args.lookupOutcome ?? null);
}

/** Vai VIN dekodēšanas produkts (OE VIN Lookup / VIN Decoder) tiešām atdeva datus (ir iekasēts). */
export function dealerDecodeResultGaveData(
  result: { ok?: boolean; error?: string; payload?: unknown } | null | undefined,
): boolean {
  if (!result) return false;
  return oneautoResultTone(result) === "ok";
}

export type DealerVinDecodeStep = "oe_vin_lookup" | "vin_decoder" | null;

/**
 * Nākamais VIN dekodēšanas solis (Nils 20.11): tikai, ja vēsturē ir ieraksti.
 * - OE VIN Lookup: tikai, ja tas šim pasūtījumam vēl nav mēģināts (nekad divreiz).
 * - VIN Decoder: ja Lookup datus nedeva (206 / nav ierakstu / kļūda / gaida) un Decoder vēl nav
 *   settled. Tehniska Decoder kļūda (nav iekasēta) drīkst atkārtoties.
 */
export function planDealerVinDecodeStep(args: {
  historyHasEntries: boolean;
  lookupOutcome?: DealerPaidProductOutcome | null;
  lookupGaveData: boolean;
  decoderOutcome?: DealerPaidProductOutcome | null;
  decoderGaveData?: boolean;
}): DealerVinDecodeStep {
  if (!args.historyHasEntries) return null;
  if (args.lookupGaveData || args.decoderGaveData) return null;
  if (!args.lookupOutcome) return "oe_vin_lookup";
  if (isDealerPaidProductSettled(args.decoderOutcome ?? null)) return null;
  return "vin_decoder";
}

export function dealerOeHistoryIsNoData(
  outcome: DealerPaidProductOutcome | null | undefined,
): boolean {
  return outcome === "no_data";
}

export function dealerAutoFetchHasTechnicalFail(
  outcomes: Partial<Record<DealerAutoProductId, DealerPaidProductOutcome | null | undefined>>,
): DealerAutoProductId | null {
  for (const id of DEALER_AUTO_PRODUCT_IDS) {
    const o = outcomes[id];
    if (o === "failed" || o === "pending") return id;
  }
  return null;
}

export function resolveDealerCommentOutputLang(args: {
  walletProduct?: string | null;
  reportLang?: string | null;
  skipTranslate?: boolean;
}): DealerCommentOutputLang {
  if (args.skipTranslate || args.walletProduct === "dealer_raw") return "source";
  if (args.walletProduct === "dealer_pro") {
    const lang = (args.reportLang ?? "").trim().toLowerCase();
    if (lang === "en" || lang === "de" || lang === "ru" || lang === "lv") return lang;
  }
  return "lv";
}

export function dealerCommentLanguageDirective(lang: DealerCommentOutputLang): string {
  const brand =
    "B2B client copy uses the brand PROVIN only. Do not present IRISS as the service brand.";
  const dashes = 'Use only a plain ASCII hyphen "-". Never an em dash or en dash.';
  if (lang === "source") {
    return `OUTPUT LANGUAGE: write the entire comment in the same language as the OEM service records (do not translate into Latvian). ${brand} ${dashes}`;
  }
  const names: Record<Exclude<DealerCommentOutputLang, "source">, string> = {
    lv: "Latvian",
    en: "English",
    de: "German",
    ru: "Russian",
  };
  if (lang === "lv") {
    return `OUTPUT LANGUAGE: Latvian. ${brand} ${dashes}`;
  }
  return `OUTPUT LANGUAGE: write the entire comment in ${names[lang]}. Keep the oil-interval first sentence in the exact Latvian machine format "Ražotāja intervāls: X XXX km / Y mēn." (or "nav droši zināms") so PDF colouring still works; all other sentences in ${names[lang]}. ${brand} ${dashes}`;
}

export function dealerDataRetryButtonLabel(job: DealerDataJob | null): string {
  if (job?.status === "failed" || job?.status === "retry_wait") return "Atkārtot";
  if (job?.status === "no_vin") return "Palaist ar VIN";
  return "Ielasīt vēlreiz";
}

/** Šīm līnijām dīlera avots nav cenā, tāpēc cenu josla tām nekad nav pamats. */
const NON_DEALER_CHECKOUT_LINES = new Set([
  "provin_select",
  "consultation",
  "mini",
  "listing_filter",
  "plus",
  "premium",
  "audits",
  "business",
]);

/**
 * Vai šis apmaksātais pasūtījums ir dīlera datu produkts.
 *
 * Galvenais signāls ir `checkout_line`. Cenu josla ir rezerve gadījumiem, kad
 * metadata trūkst; tā nedrīkst nostrādāt uz citiem produktiem, jo katra ielase
 * maksā €3.
 */
export function isDealerDataAutoFetchOrder(args: {
  checkoutLine?: string | null;
  amountTotalCents?: number | null;
}): boolean {
  const line = (args.checkoutLine ?? "").trim().toLowerCase();
  if (line === "dealer") return true;
  if (NON_DEALER_CHECKOUT_LINES.has(line)) return false;
  const cents = args.amountTotalCents;
  if (typeof cents !== "number" || !Number.isFinite(cents)) return false;
  return cents >= DEALER_DATA_MIN_AMOUNT_CENTS && cents <= DEALER_DATA_MAX_AMOUNT_CENTS;
}

export type DealerDataRunDecision =
  | { run: true }
  | { run: false; reason: "already_fetched" | "in_flight" | "too_many_attempts" | "vin_missing" };

/**
 * Izmaksu aizsargs: OE Service History (€3.00) un OE VIN Lookup (€0.36) tam
 * pašam pasūtījumam neizsaucam divreiz. Paralēlu darbu nepalaižam.
 */
export function decideDealerDataRun(args: {
  job: DealerDataJob | null;
  vin: string;
  force?: boolean;
  nowMs?: number;
  /** Operatora poga drīkst mēģināt pēc auto griestiem; maksas produkti joprojām ir settled. */
  trigger?: DealerDataJob["trigger"];
}): DealerDataRunDecision {
  const vin = args.vin.trim();
  if (!vin) return { run: false, reason: "vin_missing" };

  const now = args.nowMs ?? Date.now();
  const job = args.job;
  if (!job) return { run: true };

  const sameVin = job.vin.trim().toUpperCase() === vin.toUpperCase();

  if (job.status === "running") {
    const started = Date.parse(job.startedAt ?? job.updatedAt);
    const fresh = Number.isFinite(started) && now - started < DEALER_DATA_STALE_RUNNING_MS;
    if (fresh) return { run: false, reason: "in_flight" };
  }

  if (args.force) return { run: true };

  if (sameVin && (job.status === "done" || job.status === "no_data")) {
    return { run: false, reason: "already_fetched" };
  }
  if (
    sameVin &&
    job.status === "failed" &&
    job.attempts >= DEALER_DATA_MAX_AUTO_ATTEMPTS &&
    args.trigger !== "manual"
  ) {
    return { run: false, reason: "too_many_attempts" };
  }
  return { run: true };
}

/**
 * Admina paziņojums (Nils 20.11: neviens klients nedrīkst palikt nepamanīts).
 * - no_vin: numurzīmei VIN neatrasts;
 * - draft_write_failed: samaksātais rezultāts nav ierakstīts melnrakstā (uzreiz);
 * - failed_final: ielase beidzās ar kļūdu pēc visiem automātiskajiem mēģinājumiem;
 * - no_data: OneAuto atbildēja «datu nav» (206) un atmaksa vēl nav veikta - atmaksa ir manuāla
 *   (Nila lēmums 21.11), tātad viņam jāzina uzreiz. Jau atmaksātam (Stripe / maks / kredīts) nesūta.
 * Viena atslēga = viens paziņojums. Operatora poga („manual”) paziņojumu nesūta - viņš to redz.
 */
export type DealerDataAlertKey = "no_vin" | "draft_write_failed" | "failed_final" | "no_data";

export function decideDealerDataAlert(args: {
  job: Pick<DealerDataJob, "status" | "attempts" | "error" | "alert" | "refund"> | null;
  trigger?: DealerDataJob["trigger"];
}): DealerDataAlertKey | null {
  const job = args.job;
  if (!job || args.trigger === "manual") return null;
  let key: DealerDataAlertKey | null = null;
  if (job.status === "no_vin") key = "no_vin";
  else if (job.status === "no_data") key = job.refund ? null : "no_data";
  else if (job.status === "failed" && job.error === "draft_write_failed") key = "draft_write_failed";
  else if (job.status === "failed" && job.attempts >= DEALER_DATA_MAX_AUTO_ATTEMPTS) key = "failed_final";
  if (!key) return null;
  if (job.alert?.key === key) return null;
  // Pēc „draft_write_failed” paziņojuma gala kļūdu vairs neatkārtojam - operators jau zina.
  if (key === "failed_final" && job.alert?.key === "draft_write_failed") return null;
  return key;
}

/** Noklusētā dīlera datu cena paziņojumā, ja pasūtījuma summa nav zināma. */
export const DEALER_DATA_ALERT_DEFAULT_AMOUNT = "24,99 €";

export function dealerDataAlertText(
  key: DealerDataAlertKey,
  job: Pick<DealerDataJob, "vin" | "plate" | "error" | "attempts">,
  opts: { amountLabel?: string | null; wallet?: boolean } = {},
): { title: string; body: string } {
  const who = job.vin ? `VIN ${job.vin}` : job.plate ? `Numurs ${job.plate}` : "Pasūtījums";
  switch (key) {
    case "no_vin":
      return dealerNoVinIsTransient({ status: "no_vin", error: job.error })
        ? {
            title: "Dīlera dati: CSDD nebija sasniedzams",
            body: `${who} - VIN vēl nav iegūts (CSDD nebija sasniedzams). Sistēma atkārtos automātiski; ja neizdodas - pasūtījumā «Palaist ar VIN».`,
          }
        : {
            title: "Dīlera dati: nav VIN",
            body: `${who} - CSDD neatrada VIN. Ievadi VIN pasūtījumā un palaid ielasi.`,
          };
    case "draft_write_failed":
      return {
        title: "Dīlera dati: rezultāts nav melnrakstā",
        body: `${who} - samaksātie dati saņemti, bet melnrakstā nav ierakstīti. Atver pasūtījumu un spied «Atkārtot».`,
      };
    case "failed_final":
      if (job.error === DEALER_UPSTREAM_DOWN_ERROR) {
        return {
          title: "Dīlera dati: OneAuto serveris nestrādā",
          body: `${who} - OneAuto neatbildēja arī pēc ${DEALER_UPSTREAM_MAX_RETRIES} automātiskiem atkārtojumiem. Spied «Atkārtot» vēlāk. Atmaksa nav vajadzīga, klientam nekas nav sūtīts.`,
        };
      }
      return {
        title: "Dīlera dati: ielase neizdevās",
        body: `${who} - ${job.attempts} mēģinājumi beidzās ar kļūdu (${job.error ?? "nezināma"}). Vajag operatoru.`,
      };
    case "no_data": {
      const amount = (opts.amountLabel ?? "").trim() || DEALER_DATA_ALERT_DEFAULT_AMOUNT;
      return {
        title: `Dīlera dati: datu nav - ${who}, jāatmaksā ${amount}`,
        body: opts.wallet
          ? `${who} - OneAuto datu nav. B2B maka automātiskā atmaksa neizdevās - atmaksā ${amount} makā.`
          : `${who} - OneAuto datu nav. Gaida atmaksas apstiprinājumu: atver pasūtījumu, pārbaudi klienta tekstu un spied «Atgriezt maksājumu» (${amount}).`,
      };
    }
  }
}

/** Ielasīts, bet AI komentāri (eļļas intervāli + «Komentāri») nav ģenerēti - sarkans adminā. */
export const DEALER_AI_MISSING_LABEL = "AI komentāri nav ģenerēti - spied «Ielasīt vēlreiz» (bez maksas)";

/**
 * Pabeigts darbs ar vēsturi, kuram AI komentāri nav ģenerēti (BF 27.11, S6: pēc OneAuto
 * «insufficient_balance» darbs beidzās «done» bez AI). Tikai automātikas darbiem - manuāla pirkuma
 * ieraksts (audits) AI dīlera komentārus negaida.
 */
export function dealerDataJobMissingAi(
  job:
    | (Pick<DealerDataJob, "status" | "aiGenerated" | "serviceEventCount" | "trigger"> &
        Partial<Pick<DealerDataJob, "createdAt">>)
    | null
    | undefined,
): boolean {
  if (!job || job.status !== "done" || job.aiGenerated === true) return false;
  if ((job.serviceEventCount ?? 0) <= 0) return false;
  if (job.aiGenerated === false) return true;
  // Lauka nav: automātikas darbs pēc #1104 (no tā brīža «done» vienmēr saglabā aiGenerated) - pabeigts citur bez AI.
  return job.trigger !== "manual" && (job.createdAt ?? "") >= DEALER_AI_FLAG_SINCE;
}

/** Kopš #1104 (20.11.2026) automātika «done» brīdī vienmēr ieraksta `aiGenerated`; vecākiem darbiem lauka nav. */
export const DEALER_AI_FLAG_SINCE = "2026-11-21T00:00:00.000Z";

/** Statuss pasūtījumam, kuram datu nav un atmaksa vēl nav apstiprināta (sarkans adminā). */
export const DEALER_REFUND_AWAITING_LABEL = "Gaida atmaksas apstiprinājumu";

/** Īsa sarkanā atzīme pasūtījumu sarakstā (null - nekas nav jādara). */
export function dealerDataListAlertLabel(
  job:
    | (Pick<DealerDataJob, "status" | "attempts" | "error" | "refund"> &
        Partial<Pick<DealerDataJob, "aiGenerated" | "serviceEventCount" | "trigger" | "createdAt">>)
    | null,
): string | null {
  if (!job) return null;
  if (job.status === "no_vin") return "Nav VIN";
  if (dealerDataJobMissingAi(job)) return "AI komentāri nav";
  if (job.status === "failed") {
    if (job.error === "draft_write_failed") return "Dīlera dati nav melnrakstā";
    if (dealerDataJobUpstreamDown(job)) return "OneAuto nestrādā";
    return job.attempts >= DEALER_DATA_MAX_AUTO_ATTEMPTS ? "Dīlera ielase: kļūda" : null;
  }
  // Nils 26.11: atmaksa nekad nenotiek automātiski - pasūtījums gaida viņa apstiprinājumu.
  if (job.status === "no_data" && !job.refund) return DEALER_REFUND_AWAITING_LABEL;
  return null;
}

/**
 * Vai vēsture jau ir melnrakstā (RAW partnerim var rādīt): pabeigts, vai gaida tikai VIN dekodēšanas
 * atkārtojumu (vēsture ierakstīta, sk. `vin_decode:` kļūdu).
 */
export function dealerDataJobHistoryReady(
  job: Pick<DealerDataJob, "status" | "error"> | null | undefined,
): boolean {
  if (!job) return false;
  return job.status === "done" || (job.status === "failed" && Boolean(job.error?.startsWith("vin_decode:")));
}

/** Kad dīlera dati kļuva gatavi klientam (null - vēl nav gatavi). Lieto «Nav nosūtīts» atzīmei. */
export function dealerDataJobReadyAt(
  job: Pick<DealerDataJob, "status" | "error" | "draftWrittenAt" | "finishedAt" | "updatedAt"> | null | undefined,
): string | null {
  if (!job || !dealerDataJobHistoryReady(job)) return null;
  return job.draftWrittenAt || job.finishedAt || job.updatedAt || null;
}

/** Vai cron drīkst šo darbu atkārtot tagad (nextRetryAt pagājis vai nav iestatīts). */
export function dealerDataJobRetryDue(
  job: Pick<DealerDataJob, "nextRetryAt">,
  nowMs: number = Date.now(),
): boolean {
  if (!job.nextRetryAt) return true;
  const t = Date.parse(job.nextRetryAt);
  return !Number.isFinite(t) || t <= nowMs;
}

/**
 * OneAuto 5xx / taimauts / tīkla kļūme (Nils 27.11, WBAMX31060C796522: «Kļūda: upstream_error»).
 * Tā ir OneAuto servera problēma, nevis «datu nav»: darbs gaida un atkārtojas pats.
 */
export const DEALER_UPSTREAM_RETRY_DELAYS_MS = [10 * 60 * 1000, 30 * 60 * 1000, 2 * 60 * 60 * 1000] as const;
export const DEALER_UPSTREAM_MAX_RETRIES = DEALER_UPSTREAM_RETRY_DELAYS_MS.length;
/** Kļūdas kods pēc visiem automātiskajiem atkārtojumiem (statuss «failed»). */
export const DEALER_UPSTREAM_DOWN_ERROR = "upstream_down";
export const DEALER_UPSTREAM_DOWN_LABEL = "OneAuto serveris nestrādā - spied «Atkārtot» vēlāk";

const TRANSIENT_ERROR_RE =
  /timeout|timed out|aborted|abort|network|fetch failed|econnreset|econnrefused|etimedout|enotfound|eai_again|socket|und_err|bad gateway|gateway|service unavailable/i;

/** Vai OneAuto rezultāts/kļūda ir pārejoša servera kļūme (5xx, taimauts, tīkls), nevis atbilde par datiem. */
export function isOneautoTransientUpstreamFailure(
  result: { error?: string; httpStatus?: number } | null | undefined,
): boolean {
  if (!result) return false;
  const err = (result.error ?? "").trim();
  if (err === "upstream_error" || err === "api_unavailable" || err === DEALER_UPSTREAM_DOWN_ERROR) return true;
  if (typeof result.httpStatus === "number" && result.httpStatus >= 500 && result.httpStatus <= 599) return true;
  if (/^http_5\d\d$/.test(err)) return true;
  // Galīgi kodi nekad nav pārejoši.
  if (/^(no_data|pending|http_20\d|insufficient_balance|invalid_vin|unauthorized_upstream|service_not_enabled)$/.test(err)) {
    return false;
  }
  return TRANSIENT_ERROR_RE.test(err);
}

export type DealerUpstreamRetryPlan =
  | { status: "retry_wait"; upstreamRetries: number; nextRetryAt: string }
  | { status: "failed"; upstreamRetries: number; error: typeof DEALER_UPSTREAM_DOWN_ERROR };

/**
 * Nākamais solis pēc OneAuto servera kļūmes. `previousRetries` - cik atkārtojumu jau ieplānots
 * (operatora «Atkārtot» sāk ciklu no 0). 1./2./3. kļūme -> gaida 10 min / 30 min / 2 h;
 * pēc 3 atkārtojumiem -> «failed» ar `upstream_down` (automātika apstājas).
 */
export function planDealerUpstreamRetry(previousRetries: number, nowMs: number = Date.now()): DealerUpstreamRetryPlan {
  const prev = Math.max(0, Math.floor(Number.isFinite(previousRetries) ? previousRetries : 0));
  if (prev >= DEALER_UPSTREAM_MAX_RETRIES) {
    return { status: "failed", upstreamRetries: prev, error: DEALER_UPSTREAM_DOWN_ERROR };
  }
  const delay = DEALER_UPSTREAM_RETRY_DELAYS_MS[prev]!;
  return { status: "retry_wait", upstreamRetries: prev + 1, nextRetryAt: new Date(nowMs + delay).toISOString() };
}

/** Automātika izsmelta pēc OneAuto servera kļūmēm (oranžs, ne sarkans; atmaksa netiek piedāvāta). */
export function dealerDataJobUpstreamDown(job: Pick<DealerDataJob, "status" | "error"> | null | undefined): boolean {
  return job?.status === "failed" && job.error === DEALER_UPSTREAM_DOWN_ERROR;
}

/** Darbs gaida OneAuto servera atkopšanos (automātiski vai operators) - atmaksas ieteikums nav pamatots. */
export function dealerDataJobWaitsForUpstream(job: Pick<DealerDataJob, "status" | "error"> | null | undefined): boolean {
  return job?.status === "retry_wait" || dealerDataJobUpstreamDown(job);
}

/** «HH:MM» Europe/Riga. */
function rigaHhMm(iso: string | undefined): string {
  const t = Date.parse(iso ?? "");
  if (!Number.isFinite(t)) return "";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Riga",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(t));
}

export function describeDealerUpstreamRetryWait(job: Pick<DealerDataJob, "nextRetryAt" | "upstreamRetries">): string {
  const n = Math.min(DEALER_UPSTREAM_MAX_RETRIES, Math.max(1, job.upstreamRetries ?? 1));
  const at = rigaHhMm(job.nextRetryAt);
  return `OneAuto serveris neatbild - automātiski mēģinās vēlreiz${at ? ` ${at}` : ""} (${n}/${DEALER_UPSTREAM_MAX_RETRIES})`;
}

/** Vai statuss ir pamats piedāvāt atmaksu operatoram. */
export function dealerDataJobSuggestsRefund(job: DealerDataJob | null): boolean {
  return job?.status === "no_data";
}

const STATUSES: readonly DealerDataJobStatus[] = [
  "pending",
  "running",
  "done",
  "no_data",
  "failed",
  "retry_wait",
  "no_vin",
];

function asStatus(v: unknown): DealerDataJobStatus {
  return typeof v === "string" && (STATUSES as readonly string[]).includes(v)
    ? (v as DealerDataJobStatus)
    : "pending";
}

function asPaidOutcomes(raw: unknown): Partial<Record<DealerAutoProductId, DealerPaidProductOutcome>> | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const o = raw as Record<string, unknown>;
  const out: Partial<Record<DealerAutoProductId, DealerPaidProductOutcome>> = {};
  for (const id of DEALER_AUTO_PRODUCT_IDS) {
    const v = o[id];
    if (v === "ok" || v === "no_data" || v === "failed" || v === "pending") out[id] = v;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function asCommentLang(v: unknown): DealerCommentOutputLang | undefined {
  if (v === "lv" || v === "en" || v === "de" || v === "ru" || v === "source") return v;
  return undefined;
}

function asOneautoResults(raw: unknown): Record<string, unknown> | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  return raw as Record<string, unknown>;
}

function asArchived(raw: unknown): DealerDataJobArchive[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: DealerDataJobArchive[] = [];
  for (const item of raw.slice(-5)) {
    if (!item || typeof item !== "object") continue;
    const o = item as Record<string, unknown>;
    const vin = asStr(o.vin, 24).toUpperCase();
    if (!vin) continue;
    const paidOutcomes = asPaidOutcomes(o.paidOutcomes);
    const oneautoResults = asOneautoResults(o.oneautoResults);
    out.push({
      vin,
      at: asStr(o.at, 40),
      ...(paidOutcomes ? { paidOutcomes } : {}),
      ...(oneautoResults ? { oneautoResults } : {}),
    });
  }
  return out.length > 0 ? out : undefined;
}

function asAlert(raw: unknown): DealerDataAlertRecord | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const o = raw as Record<string, unknown>;
  const key = asStr(o.key, 40);
  const at = asStr(o.at, 40);
  return key && at ? { key, at } : undefined;
}

function asStr(v: unknown, max = 200): string {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

function normalizeRefund(raw: unknown): DealerRefundRecord | null {
  const rec = normalizeRefundCore(raw);
  if (!rec) return null;
  // emailSentAt jāsaglabā arī nolasot - citādi „viens e-pasts uz atmaksu” aizsardzība nestrādā.
  const r = raw as Record<string, unknown>;
  const sentAt = asStr(r.emailSentAt, 40);
  const signalsAt = asStr(r.signalsSentAt, 40);
  const signalsChannel = r.signalsChannel === "email" || r.signalsChannel === "whatsapp" ? r.signalsChannel : null;
  return {
    ...rec,
    ...(sentAt ? { emailSentAt: sentAt } : {}),
    ...(signalsAt ? { signalsSentAt: signalsAt, ...(signalsChannel ? { signalsChannel } : {}) } : {}),
  };
}

function normalizeRefundCore(raw: unknown): DealerRefundRecord | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const stripeRefundId = asStr(o.stripeRefundId, 80);
  const amountCents =
    typeof o.amountCents === "number" && Number.isFinite(o.amountCents)
      ? Math.max(0, Math.floor(o.amountCents))
      : 0;
  if (!stripeRefundId) return null;
  if (stripeRefundId.startsWith("credit_") && amountCents === 0) {
    return {
      at: asStr(o.at, 40) || new Date().toISOString(),
      amountCents: 0,
      stripeRefundId,
      by: asStr(o.by, 320),
      reason: asStr(o.reason, 300),
      kind: "credit",
    };
  }
  if (stripeRefundId.startsWith("wallet_") && amountCents > 0) {
    return {
      at: asStr(o.at, 40) || new Date().toISOString(),
      amountCents,
      stripeRefundId,
      by: asStr(o.by, 320),
      reason: asStr(o.reason, 300),
      kind: "wallet",
    };
  }
  if (amountCents <= 0) return null;
  return {
    at: asStr(o.at, 40) || new Date().toISOString(),
    amountCents,
    stripeRefundId,
    by: asStr(o.by, 320),
    reason: asStr(o.reason, 300),
    kind: "stripe",
  };
}

export function normalizeDealerDataJob(raw: unknown, sessionId: string): DealerDataJob | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const refund = normalizeRefund(o.refund);
  const now = new Date().toISOString();
  const attempts = typeof o.attempts === "number" && Number.isFinite(o.attempts) ? Math.max(0, Math.floor(o.attempts)) : 0;
  const trigger = asStr(o.trigger, 16);
  const paidOutcomes = asPaidOutcomes(o.paidOutcomes);
  const commentLang = asCommentLang(o.commentLang);
  const oneautoResults = asOneautoResults(o.oneautoResults);
  const alert = asAlert(o.alert);
  const plate = asStr(o.plate, 16).toUpperCase();
  const shadowGate = normalizeDealerShadowGate(o.shadowGate);
  const shadowFeedback = normalizeDealerShadowFeedback(o.shadowFeedback);
  const reportPurpose = parseReportPurpose(o.reportPurpose);
  return {
    sessionId: asStr(o.sessionId, 200) || sessionId,
    vin: asStr(o.vin, 24).toUpperCase(),
    status: asStatus(o.status),
    attempts,
    createdAt: asStr(o.createdAt, 40) || now,
    updatedAt: asStr(o.updatedAt, 40) || now,
    ...(asStr(o.startedAt, 40) ? { startedAt: asStr(o.startedAt, 40) } : {}),
    ...(asStr(o.finishedAt, 40) ? { finishedAt: asStr(o.finishedAt, 40) } : {}),
    ...(typeof o.serviceEventCount === "number" && Number.isFinite(o.serviceEventCount)
      ? { serviceEventCount: Math.max(0, Math.floor(o.serviceEventCount)) }
      : {}),
    ...(typeof o.aiGenerated === "boolean" ? { aiGenerated: o.aiGenerated } : {}),
    ...(asStr(o.error, 300) ? { error: asStr(o.error, 300) } : {}),
    ...(trigger === "webhook" || trigger === "cron" || trigger === "manual" ? { trigger } : {}),
    ...(reportPurpose ? { reportPurpose } : {}),
    ...(refund ? { refund } : {}),
    ...(paidOutcomes ? { paidOutcomes } : {}),
    ...(typeof o.skipTranslate === "boolean" ? { skipTranslate: o.skipTranslate } : {}),
    ...(commentLang ? { commentLang } : {}),
    ...(oneautoResults ? { oneautoResults } : {}),
    ...(plate ? { plate } : {}),
    ...(typeof o.plateAttempts === "number" && Number.isFinite(o.plateAttempts) && o.plateAttempts > 0
      ? { plateAttempts: Math.floor(o.plateAttempts) }
      : {}),
    ...(alert ? { alert } : {}),
    ...(shadowGate ? { shadowGate } : {}),
    ...(shadowFeedback ? { shadowFeedback } : {}),
    ...(asStr(o.nextRetryAt, 40) ? { nextRetryAt: asStr(o.nextRetryAt, 40) } : {}),
    ...(asStr(o.runId, 80) ? { runId: asStr(o.runId, 80) } : {}),
    ...(asStr(o.refundPendingAt, 40) ? { refundPendingAt: asStr(o.refundPendingAt, 40) } : {}),
    ...(asStr(o.draftWrittenAt, 40) ? { draftWrittenAt: asStr(o.draftWrittenAt, 40) } : {}),
    ...(asStr(o.pendingRequestId, 120) ? { pendingRequestId: asStr(o.pendingRequestId, 120) } : {}),
    ...(asArchived(o.archived) ? { archived: asArchived(o.archived)! } : {}),
    ...(typeof o.pendingRetries === "number" && Number.isFinite(o.pendingRetries)
      ? { pendingRetries: Math.max(0, Math.floor(o.pendingRetries)) }
      : {}),
    ...(typeof o.upstreamRetries === "number" && Number.isFinite(o.upstreamRetries) && o.upstreamRetries > 0
      ? { upstreamRetries: Math.floor(o.upstreamRetries) }
      : {}),
  };
}

/** Īss statusa apraksts adminam. */
export function describeDealerDataJob(job: DealerDataJob | null): string {
  if (!job) return "Nav palaists";
  switch (job.status) {
    case "pending":
      // Vēsture jau nopirkta (piem. manuāli pēc avota kļūdas) - gaida tikai AI komentārus.
      return (job.serviceEventCount ?? 0) > 0
        ? `Ielasīts: ${job.serviceEventCount} servisa ieraksti, AI komentāri tiek ģenerēti`
        : "Gaida ielasi";
    case "running":
      return "Ielasa datus…";
    case "done": {
      const lookup = job.paidOutcomes?.oe_vin_lookup;
      const decoder = job.paidOutcomes?.vin_decoder;
      const decodeBit =
        lookup === "ok"
          ? "OE VIN Lookup"
          : decoder === "ok"
            ? "VIN Decoder"
            : lookup === "no_data" || decoder === "no_data"
              ? "VIN dekodēšana (nav datu)"
              : null;
      const parts = [decodeBit, `${job.serviceEventCount ?? 0} servisa ieraksti`].filter(Boolean);
      // BF 27.11 (S6): «Ielasīts» bez AI komentāriem nedrīkst izskatīties gatavs.
      return dealerDataJobMissingAi(job)
        ? `Ielasīts: ${parts.join(", ")} · ${DEALER_AI_MISSING_LABEL}`
        : `Ielasīts: ${parts.join(", ")}`;
    }
    case "no_data":
      return job.refund ? "Dīlera dati nav pieejami" : `Dīlera dati nav pieejami · ${DEALER_REFUND_AWAITING_LABEL}`;
    case "retry_wait":
      return describeDealerUpstreamRetryWait(job);
    case "failed":
      if (dealerDataJobUpstreamDown(job)) return DEALER_UPSTREAM_DOWN_LABEL;
      if (job.error?.startsWith("vin_decode:")) {
        return `Ielasīts: ${job.serviceEventCount ?? 0} servisa ieraksti, VIN dekodēšana atkārtosies`;
      }
      if (job.error === "pending" || job.error === "http_202") return "OneAuto apstrādā - atkārtos pēc dažām min";
      return `Kļūda: ${job.error ?? "nezināma"}`;
    case "no_vin":
      return describeDealerNoVin(job);
  }
}

/** «Nav VIN» konversijas cron griesti (webhook mēģinājums ieskaitot). */
export const DEALER_NO_VIN_MAX_PLATE_ATTEMPTS = 3;
/** Vecākus «Nav VIN» darbus cron automātiski neatkārto - tikai operatora poga. */
export const DEALER_NO_VIN_AUTO_RETRY_MAX_AGE_MS = 3 * 24 * 60 * 60 * 1000;

/** CSDD nebija sasniedzams (relejs/VPN/taimauts), nevis «VIN nav atrasts». */
export function dealerNoVinIsTransient(job: Pick<DealerDataJob, "status" | "error">): boolean {
  if (job.status !== "no_vin") return false;
  const err = job.error ?? "";
  return err === "csdd_unreachable" || /neatbildēja|noildza|sasniegt|tukša|csdd_error/i.test(err);
}

/** Vai cron drīkst vēlreiz mēģināt numurzīme → VIN (pārejoša kļūda, nav atmaksāts, griesti nav sasniegti). */
export function dealerNoVinAutoRetryable(
  job: Pick<DealerDataJob, "status" | "error" | "plate" | "plateAttempts" | "refund" | "createdAt" | "vin">,
  nowMs: number = Date.now(),
): boolean {
  if (job.status !== "no_vin" || job.vin.trim() || !job.plate?.trim() || job.refund) return false;
  if (!dealerNoVinIsTransient(job)) return false;
  if ((job.plateAttempts ?? 1) >= DEALER_NO_VIN_MAX_PLATE_ATTEMPTS) return false;
  const created = Date.parse(job.createdAt);
  return Number.isFinite(created) && nowMs - created < DEALER_NO_VIN_AUTO_RETRY_MAX_AGE_MS;
}

/** Sarkanais statuss adminā (Nils 26.11: skaidrs iemesls, nevis klusā apstāšanās). */
export function describeDealerNoVin(job: Pick<DealerDataJob, "status" | "error" | "plate" | "plateAttempts" | "refund" | "createdAt" | "vin">): string {
  const plate = job.plate?.trim() || "";
  if (!plate) return "Nav VIN";
  if (dealerNoVinIsTransient(job)) {
    return dealerNoVinAutoRetryable(job)
      ? `CSDD nebija sasniedzams - VIN numuram ${plate} vēl nav (atkārtos automātiski)`
      : `CSDD nebija sasniedzams - VIN numuram ${plate} nav iegūts`;
  }
  return `CSDD neatrada VIN numuram ${plate}`;
}
