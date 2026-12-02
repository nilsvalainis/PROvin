/**
 * «Gaida atsauksmes lūgumu» (Nils 02.12.2026): kandidātu saraksts ar ierakstu skaitu un reitingu.
 *
 * Tīrā loģika (bez I/O):
 * - `reviewQueueState` - vai pasūtījums ir sarakstā (pirmais lūgums / «Lūgt vēlreiz») vai izkrīt (ar iemeslu);
 * - `scoreReviewLikelihood` - labas atsauksmes iespējamība 0-100 (deterministiski, bez AI).
 *
 * Reitings:
 * - Dīlera dati: «Atsauksmes iespēja» no `dealer-review-score.ts` (tas pats skaitlis, ko rāda dīlera kartīte:
 *   ieraksti ≤25, periods ≤15, svaigums ≤20, atradumi ≤25, atrunājošs atradums +30, AUDITS piemaksa +15,
 *   kvalitātes pārbaude «aizturētu» -15). Dīlera datu nav = 0.
 * - AUDITS / PRO / Business: ieraksti ≤25 (tā pati skala kā dīlerim; ieraksti = lielākais no dīlera servisa
 *   ierakstiem un nobraukuma rindām visos avotos), avoti ar datiem ≤20, atradumi (sarkanie brīdinājumi +10,
 *   dzeltenie +4) ≤20, bildes ≤10, produkts (AUDITS/PRO +15, Business +10). Ja ir arī dīlera dati
 *   (piemaksa no dīlera datiem uz AUDITS) - lielākais no šī un dīlera vērtējuma.
 * - Visiem: operatora «Rezultāts» zaļš +10, klients atbildēja pozitīvi +15. Griesti 100.
 * - Sūdzība vai atmaksa = 0 un sarakstā nekad nav.
 */
import { dealerReviewCountPoints } from "@/lib/dealer-review-score";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Sarakstā: izpildīts pirms 2-30 dienām (kā līdz šim). */
export const REVIEW_QUEUE_MIN_AGE_MS = 2 * DAY_MS;
export const REVIEW_QUEUE_MAX_AGE_MS = 30 * DAY_MS;
/** «Lūgt vēlreiz»: ne agrāk kā 2 dienas pēc pirmā lūguma. */
export const REVIEW_REPEAT_AFTER_FIRST_MS = 2 * DAY_MS;
/** Atkārtots lūgums jau sūtīts pēdējās 14 dienās - nerāda. */
export const REVIEW_REPEAT_COOLDOWN_MS = 14 * DAY_MS;
/** Nila slieksnis «vērtīgas atskaites» atkārtotam lūgumam. */
export const REVIEW_REPEAT_PRIORITY_MIN = 55;

export type ReviewQueueProduct = "dealer" | "audit" | "premium" | "business" | "other";

export function reviewQueueProduct(checkoutLine: string | null | undefined): ReviewQueueProduct {
  const c = (checkoutLine ?? "").trim().toLowerCase();
  if (c === "dealer" || c === "audit" || c === "premium" || c === "business") return c;
  return "other";
}

export type ReviewQueueMarks = {
  completedAt: string | null;
  reviewRequestedAt?: string | null;
  reviewRepeatAt?: string | null;
  reviewOptOutAt?: string | null;
  clientComplaintAt?: string | null;
  reviewReceivedAt?: string | null;
  /** Dīlera sūtījums «Datu nav» / «Atcelts». */
  cancelled?: boolean;
};

export type ReviewQueueHiddenReason =
  | "not_complete"
  | "too_new"
  | "too_old"
  | "review_received"
  | "complaint"
  | "opt_out"
  | "cancelled"
  | "asked_recently"
  | "repeat_recent";

export type ReviewQueueState =
  | { kind: "first" }
  | { kind: "repeat"; askedAt: string }
  | { kind: "hidden"; reason: ReviewQueueHiddenReason };

function ms(iso: string | null | undefined): number {
  const t = Date.parse(iso ?? "");
  return Number.isFinite(t) ? t : NaN;
}

export function reviewQueueState(m: ReviewQueueMarks, nowMs: number): ReviewQueueState {
  const done = ms(m.completedAt);
  if (!Number.isFinite(done)) return { kind: "hidden", reason: "not_complete" };
  const age = nowMs - done;
  if (age < REVIEW_QUEUE_MIN_AGE_MS) return { kind: "hidden", reason: "too_new" };
  if (age > REVIEW_QUEUE_MAX_AGE_MS) return { kind: "hidden", reason: "too_old" };
  if (m.reviewReceivedAt) return { kind: "hidden", reason: "review_received" };
  if (m.clientComplaintAt) return { kind: "hidden", reason: "complaint" };
  if (m.reviewOptOutAt) return { kind: "hidden", reason: "opt_out" };
  if (m.cancelled) return { kind: "hidden", reason: "cancelled" };
  const repeat = ms(m.reviewRepeatAt);
  if (Number.isFinite(repeat) && nowMs - repeat < REVIEW_REPEAT_COOLDOWN_MS) return { kind: "hidden", reason: "repeat_recent" };
  const asked = ms(m.reviewRequestedAt);
  if (Number.isFinite(asked)) {
    if (nowMs - asked < REVIEW_REPEAT_AFTER_FIRST_MS) return { kind: "hidden", reason: "asked_recently" };
    return { kind: "repeat", askedAt: m.reviewRequestedAt as string };
  }
  return { kind: "first" };
}

export type ReviewLikelihoodInput = {
  product: ReviewQueueProduct;
  /** `dealer-review-score` punkti (0-100); null - dīlera datu nav. */
  dealerScore: number | null;
  /** Dīlera servisa ieraksti. */
  dealerRecords: number;
  /** Nobraukuma rindas visos avotos (CSDD, dīleris, AutoDNA, CarVertical …). */
  mileageRows: number;
  /** Avoti ar datiem. */
  sourceCount: number;
  /** Atskaites brīdinājumi: sarkanie (odometrs, negadījumi) / dzeltenie. */
  redAlerts: number;
  yellowAlerts: number;
  photoCount: number;
  resultColor: "green" | "orange" | "red" | null;
  positive: boolean;
  complaint: boolean;
  refunded: boolean;
};

export type ReviewLikelihood = {
  /** 0-100. */
  score: number;
  /** Ieraksti, ko rāda sarakstā. */
  records: number;
};

export function reviewSourcePoints(n: number): number {
  if (n >= 6) return 20;
  if (n >= 4) return 14;
  if (n >= 2) return 8;
  if (n >= 1) return 3;
  return 0;
}

export function reviewPhotoPoints(n: number): number {
  if (n >= 10) return 10;
  if (n >= 1) return 5;
  return 0;
}

export function scoreReviewLikelihood(i: ReviewLikelihoodInput): ReviewLikelihood {
  const records = i.product === "dealer" ? i.dealerRecords : Math.max(i.dealerRecords, i.mileageRows);
  if (i.complaint || i.refunded) return { score: 0, records };
  let raw: number;
  if (i.product === "dealer") {
    raw = i.dealerScore ?? 0;
  } else {
    const findings = Math.min(20, i.redAlerts * 10 + i.yellowAlerts * 4);
    const product = i.product === "audit" || i.product === "premium" ? 15 : i.product === "business" ? 10 : 0;
    raw =
      dealerReviewCountPoints(records) +
      reviewSourcePoints(i.sourceCount) +
      findings +
      reviewPhotoPoints(i.photoCount) +
      product;
    // Dīlera dati ar AUDITS piemaksu: ņem labāko no abiem vērtējumiem.
    if (i.dealerScore != null) raw = Math.max(raw, i.dealerScore);
  }
  if (i.resultColor === "green") raw += 10;
  if (i.positive) raw += 15;
  return { score: Math.max(0, Math.min(100, Math.round(raw))), records };
}

/** Kārtošana: reitings dilstoši (nav aprēķināts - beigās), tad jaunākie izpildītie pirmie. */
export function compareReviewQueueItems(
  a: { score: number | null; completedAt: string | null },
  b: { score: number | null; completedAt: string | null },
): number {
  const sa = a.score ?? -1;
  const sb = b.score ?? -1;
  if (sa !== sb) return sb - sa;
  return (ms(b.completedAt) || 0) - (ms(a.completedAt) || 0);
}

/** Sūdzība admina piezīmē (ja atzīme nav ielikta): «sūdz…», «complain…», «жалоб…». */
export function adminNoteMentionsComplaint(text: string | null | undefined): boolean {
  return /s[uū]dz|complain|жалоб|претенз/i.test(text ?? "");
}

/** Saraksta rinda (pasūtījumu tabulas rinda) - tikai lauki, ko vajag priekšfiltram. */
export type ReviewQueueRowLike = {
  created: number;
  auditComplete?: boolean;
  fullyReversed?: boolean;
  paymentAdjustmentTone?: "refund" | "dispute";
  isB2bPack?: boolean;
  isB2bTopup?: boolean;
  isDemo?: boolean;
  checkoutLine?: string | null;
  archiveStatus?: { tone: string } | null;
  adminNote?: { text: string } | null;
  partnerId?: string | null;
  partnerCompanyName?: string | null;
  notes?: string | null;
};

/**
 * Lēts priekšfiltrs no VISIEM pasūtījumiem (ne tikai redzamās lapas - līdz 02.12 saraksts redzēja tikai
 * 50 jaunākos izpildītos, telefonā - nevienu). Izmet: neizpildītos, B2B, demo, PROVIN SELECT, atmaksātos,
 * strīdus (sūdzība), «Izvēlējās atmaksu», sūdzību admina piezīmē, vecākus par 60 d. (pēc pasūtījuma).
 * `isPartner` - B2B partnera pārbaude (padod `isPartnerHighlightAdminOrder`).
 */
export function reviewQueueCandidateRows<T extends ReviewQueueRowLike>(
  rows: readonly T[],
  nowMs: number,
  isPartner: (row: T) => boolean,
): T[] {
  const minCreated = nowMs / 1000 - (REVIEW_QUEUE_MAX_AGE_MS / 1000) * 2;
  return rows.filter(
    (o) =>
      Boolean(o.auditComplete) &&
      !o.fullyReversed &&
      !o.paymentAdjustmentTone &&
      !o.isB2bPack &&
      !o.isB2bTopup &&
      !o.isDemo &&
      o.checkoutLine !== "provin_select" &&
      o.checkoutLine !== "consultation" &&
      o.archiveStatus?.tone !== "alert" &&
      !adminNoteMentionsComplaint(o.adminNote?.text) &&
      o.created >= minCreated &&
      !isPartner(o),
  );
}
