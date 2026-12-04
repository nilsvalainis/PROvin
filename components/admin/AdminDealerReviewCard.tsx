"use client";

import { ChevronDown } from "lucide-react";
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import type { AutoRecordsBlockState } from "@/lib/admin-source-blocks";
import type { DealerDataJob } from "@/lib/dealer-data-job-types";
import {
  computeDealerReviewScore,
  DEALER_AUDITS_ADVICE_LABEL,
  DEALER_REVIEW_ACTION_HINT,
  DEALER_REVIEW_ACTION_LABEL,
  DEALER_REVIEW_ACTION_SHORT,
  DEALER_REVIEW_LEVEL_LABEL,
  dealerAuditsTone,
  dealerReviewLevelTone,
  type DealerReviewReason,
  type DealerReviewScore,
  type DealerReviewTone,
} from "@/lib/dealer-review-score";

/**
 * «Atsauksmes iespēja» (Nila apstiprinātais makets 22.11.2026): kartīte dīlera blokā (dators),
 * telefona B1 glass kartīte un mazs indikators sūtīšanas formā pie «Google atsauksmes lūgums».
 * Tikai IESAKA - ķeksis formā pats neieslēdzas.
 */

/** AUDITS piemaksa samaksāta? (tas pats GET, ko lieto piedāvājuma josla). */
function useAuditsPurchased(sessionId: string, enabled: boolean): boolean {
  const [paid, setPaid] = useState(false);
  useEffect(() => {
    if (!sessionId || !enabled) return;
    let alive = true;
    void fetch(`/api/admin/order-upsell?sessionId=${encodeURIComponent(sessionId)}`, {
      credentials: "include",
      cache: "no-store",
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { applied?: { targetLine?: string } | null } | null) => {
        if (alive) setPaid(d?.applied?.targetLine === "audit");
      })
      .catch(() => {
        /* kartīte nav kritiska */
      });
    return () => {
      alive = false;
    };
  }, [sessionId, enabled]);
  return paid;
}

export function useDealerReviewScore(args: {
  sessionId: string;
  job: DealerDataJob | null;
  autoRecords: AutoRecordsBlockState | null | undefined;
  vin?: string | null;
  /** Citu avotu teksti (reģistru taxi pazīmes). */
  extraTexts?: readonly string[];
}): DealerReviewScore | null {
  const { job, autoRecords, vin, extraTexts } = args;
  // Tikai dīlera datu pasūtījumiem (ir ielases darbs) - citiem kartīti nerāda.
  const auditsPurchased = useAuditsPurchased(args.sessionId, Boolean(job));
  return useMemo(() => {
    if (!job) return null;
    try {
      return computeDealerReviewScore({ autoRecords, job, vin, context: { auditsPurchased, extraTexts } });
    } catch {
      return null;
    }
  }, [job, autoRecords, vin, extraTexts, auditsPurchased]);
}

// ---------------------------------------------------------------------------------------------
// 03.12 (Nila makets «Atsauksme un audits», variants A - minimāls): divas rindas (Google, Audits ar statusu un padomu),
// «Kāpēc» + «Detaļas»; punktu rindas aiz «Detaļas». Statuss ar punktu, +/-/· zīmes ar neitrālu fona kvadrātu,
// bez krāsainiem burtiem un kreisajām joslām.
// ---------------------------------------------------------------------------------------------

const DOT: Record<DealerReviewTone, string> = {
  ok: "bg-emerald-600",
  mid: "bg-amber-500",
  bad: "bg-rose-600",
  o: "bg-transparent shadow-[inset_0_0_0_1.5px_#64748b]",
};

function Dot({ tone }: { tone: DealerReviewTone }) {
  return <span aria-hidden className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ${DOT[tone]}`} />;
}

/** +/-/· zīme: neitrāls fona kvadrāts (tonis tikai ar fonu, teksts paliek tumšs). */
function SignChip({ sign }: { sign: DealerReviewReason["sign"] }) {
  const bg = sign === "+" || sign === "!" ? "bg-emerald-100" : sign === "-" ? "bg-rose-100" : "bg-slate-100";
  return (
    <span
      aria-hidden
      className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[5px] text-[12px] font-bold leading-none text-slate-900 ${bg}`}
    >
      {sign === "!" ? "+" : sign}
    </span>
  );
}

function pointsParts(r: DealerReviewReason): { main: string; max: string } {
  if (r.points == null) return { main: "", max: "" };
  if (r.max != null) return { main: String(r.points), max: `/${r.max}` };
  return { main: r.points > 0 ? `+${r.points}` : String(r.points), max: "" };
}

function auditsSub(review: DealerReviewScore): string {
  if (review.audits.advice === "worth") return "Pievienot e-pastam";
  if (review.audits.advice === "unlikely") return "Nepievienot";
  return "-";
}

/** «Kāpēc» īsais teksts: AUDITS iemesli vienā rindā. */
function whyText(review: DealerReviewScore): string {
  return review.audits.reasons.join("; ");
}

const lb = "text-[10px] font-semibold uppercase tracking-[0.06em] text-slate-500";

function ReviewPoints({ r, className = "" }: { r: DealerReviewReason; className?: string }) {
  const { main, max } = pointsParts(r);
  return (
    <span className={`whitespace-nowrap text-[13px] font-semibold tabular-nums text-slate-900 ${className}`}>
      {main}
      {max ? <span className="font-medium text-slate-500">{max}</span> : null}
    </span>
  );
}

/** Dators: kartīte dīlera blokā (zem «Piegāde» rindas). */
export function AdminDealerReviewCard({
  review,
  orderDate,
  defaultOpen = false,
}: {
  review: DealerReviewScore;
  orderDate?: string;
  /** Tikai testiem / pārbaudei: «Detaļas» jau atvērtas. */
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const tone = dealerReviewLevelTone(review.level);
  const aTone = dealerAuditsTone(review.audits.advice);
  const why = whyText(review);
  const rows = Math.ceil(review.reasons.length / 2);
  return (
    <div
      className="mt-2 overflow-hidden rounded-xl border border-slate-200 bg-white px-3.5 py-2.5"
      data-dealer-review={review.level}
    >
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-[0.06em] text-slate-900">Atsauksme un AUDITS</span>
        {orderDate ? <span className="text-[11px] tabular-nums text-slate-500">pasūtīts {orderDate}</span> : null}
      </div>
      <div className="flex min-h-[30px] flex-wrap items-center gap-x-2 gap-y-0.5">
        <span className={`${lb} w-[5.5rem] shrink-0`}>Google</span>
        <span className="inline-flex items-center gap-1.5 text-[13px] font-bold text-slate-900">
          <Dot tone={tone} />
          {DEALER_REVIEW_LEVEL_LABEL[review.level]}
          {review.score != null ? (
            <span className="tabular-nums">
              {review.score}
              <span className="font-medium text-slate-500">/100</span>
            </span>
          ) : null}
        </span>
        <span className="text-[12px] text-slate-500">{DEALER_REVIEW_ACTION_LABEL[review.action]}</span>
      </div>
      <div className="flex min-h-[30px] flex-wrap items-center gap-x-2 gap-y-0.5">
        <span className={`${lb} w-[5.5rem] shrink-0`}>Audits</span>
        <span className="inline-flex items-center gap-1.5 text-[13px] font-bold text-slate-900">
          <Dot tone={aTone} />
          {DEALER_AUDITS_ADVICE_LABEL[review.audits.advice]}
        </span>
        <span className="text-[12px] text-slate-500">{auditsSub(review)}</span>
      </div>
      {review.disqualifier ? (
        <div className="mt-1 flex items-start gap-2 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-[12px] text-slate-900">
          <SignChip sign="!" />
          <span>
            <b className="font-semibold">Atrunājošs atradums:</b> {review.disqualifier.text}. Klients, visticamāk, auto
            nepirks - pateicība ir tagad.
          </span>
        </div>
      ) : null}
      <div className="mt-1 flex min-h-[28px] items-center justify-between gap-3 border-t border-slate-200 pt-1">
        <span className="min-w-0 text-[12px] text-slate-500 [overflow-wrap:anywhere]">
          <b className="font-semibold uppercase text-slate-900">Kāpēc</b> {why || "-"}
        </span>
        {review.reasons.length > 0 ? (
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
            className="inline-flex h-[26px] shrink-0 items-center gap-1 rounded-full bg-slate-100 px-2.5 text-[12px] font-semibold text-slate-900 hover:bg-slate-200"
          >
            Detaļas
            <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
          </button>
        ) : null}
      </div>
      {open && review.reasons.length > 0 ? (
        <div
          className="mt-1 grid grid-cols-1 gap-x-8 border-t border-slate-200 pt-1.5 md:[grid-auto-flow:column] md:[grid-template-rows:repeat(var(--rows),auto)]"
          style={{ "--rows": rows } as CSSProperties}
          data-dealer-review-details
        >
          {review.reasons.map((r, i) => (
            <div key={i} className="flex min-h-[26px] items-center gap-2 text-[12px] text-slate-900">
              <SignChip sign={r.sign} />
              <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{r.text}</span>
              <ReviewPoints r={r} />
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Telefons (B1, glass palete 2) - tā pati minimālā struktūra
// ---------------------------------------------------------------------------------------------

const GLASS_DOT: Record<DealerReviewTone, string> = {
  ok: "bg-[var(--amx-green)]",
  mid: "bg-amber-500",
  bad: "bg-[var(--amx-red)]",
  o: "bg-transparent shadow-[inset_0_0_0_1.5px_var(--amx-muted,#8e8e93)]",
};

export function AdminDealerReviewGlassCard({
  review,
  defaultOpen = false,
}: {
  review: DealerReviewScore;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const tone = dealerReviewLevelTone(review.level);
  const aTone = dealerAuditsTone(review.audits.advice);
  const why = whyText(review);
  const k = "amx-mut text-[11.5px] font-semibold uppercase tracking-[0.06em]";
  const stat = "inline-flex items-center gap-1.5 text-[15px] font-bold";
  return (
    <>
      <div className="amx-lbl">Atsauksme un AUDITS</div>
      <div className="amx-card overflow-hidden" data-dealer-review={review.level}>
        <div className="px-3.5 py-2.5">
          <div className="flex min-h-11 flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className={k}>Google</span>
            <span className={stat}>
              <span aria-hidden className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ${GLASS_DOT[tone]}`} />
              {DEALER_REVIEW_LEVEL_LABEL[review.level]}
              {review.score != null ? (
                <span className="tabular-nums">
                  {review.score}
                  <span className="amx-mut font-medium">/100</span>
                </span>
              ) : null}
            </span>
            <span className="amx-mut text-[13px]">{DEALER_REVIEW_ACTION_SHORT[review.action]}</span>
          </div>
          <div className="flex min-h-11 flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className={k}>Audits</span>
            <span className={stat}>
              <span aria-hidden className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ${GLASS_DOT[aTone]}`} />
              {DEALER_AUDITS_ADVICE_LABEL[review.audits.advice]}
            </span>
            <span className="amx-mut text-[13px]">{auditsSub(review)}</span>
          </div>
        </div>
        {review.disqualifier ? (
          <div className="flex items-start gap-2 border-t border-[var(--amx-hair)] px-3.5 py-2.5 text-[14px]">
            <SignChip sign="!" />
            <span>
              <b>{review.disqualifier.kind === "taxi" ? "TAXI" : "Atrunājošs atradums"}</b> - klients, visticamāk, auto
              nepirks. Lūgt tagad.
            </span>
          </div>
        ) : null}
        <div className="flex min-h-11 items-center justify-between gap-3 border-t border-[var(--amx-hair)] px-3.5 py-1.5">
          <span className="amx-mut min-w-0 text-[13px] [overflow-wrap:anywhere]">
            <b className="font-semibold uppercase">Kāpēc</b> {why || "-"}
          </span>
          {review.reasons.length > 0 ? (
            <button
              type="button"
              aria-expanded={open}
              onClick={() => setOpen((v) => !v)}
              className="inline-flex min-h-11 shrink-0 items-center gap-1 px-1 text-[14px] font-semibold"
            >
              Detaļas
              <ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
            </button>
          ) : null}
        </div>
        {open
          ? review.reasons.map((r, i) => (
              <div
                key={i}
                className="flex min-h-11 items-center gap-2 border-t border-[var(--amx-hair)] px-3.5 py-1.5 text-[14px]"
              >
                <SignChip sign={r.sign} />
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{r.text}</span>
                <ReviewPoints r={r} className="!text-[14px]" />
              </div>
            ))
          : null}
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------------------------
// Sūtīšanas forma: mazs indikators pie «Google atsauksmes lūgums»
// ---------------------------------------------------------------------------------------------

export function AdminDealerReviewIndicator({ review }: { review: DealerReviewScore }) {
  const tone = dealerReviewLevelTone(review.level);
  return (
    <span className="block" data-dealer-review-indicator={review.level}>
      <span
        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-900 max-md:text-[13px]"
      >
        <Dot tone={tone} />
        {DEALER_REVIEW_LEVEL_LABEL[review.level].toLowerCase()}
        {review.score != null ? ` · ${review.score}` : ""}
      </span>
      <span className="amx-mut ml-1.5 text-[11px] text-slate-500 max-md:text-[12.5px]">
        {DEALER_REVIEW_ACTION_HINT[review.action]} · AUDITS: {DEALER_AUDITS_ADVICE_LABEL[review.audits.advice].toLowerCase()}
      </span>
    </span>
  );
}
