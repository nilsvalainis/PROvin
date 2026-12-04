"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, type ReactNode } from "react";
import { Cable, CarFront, Cog, Eye, Mail, RefreshCw, SunMedium, Zap, type LucideIcon } from "lucide-react";
import {
  AdminQuickEvalCountryStrip,
  AdminQuickEvalMileageChart,
  QuickEvalMileageMarker,
  quickEvalChartRange,
} from "@/components/admin/AdminQuickEvalMileageChart";
import { LISTING_PEEK_COMMENT_MIN_LEN } from "@/lib/listing-peek-send-comment-input";
import {
  LISTING_PEEK_TOPICS,
  insertListingPeekLetterSentence,
  listingPeekSelectedPhraseIds,
  type ListingPeekTone,
  type ListingPeekTopicId,
  removeListingPeekSentence,
  stripListingPeekCommentLeadingGreeting,
} from "@/lib/listing-peek-comment-presets";
import {
  QUICK_EVAL_COMMENT_ISSUE_LABEL,
  QUICK_EVAL_MILEAGE_KIND_LABEL,
  QUICK_EVAL_MISSING_LABEL,
  QUICK_EVAL_PROBLEM_NODE_LABEL,
  applyQuickEvalOffer,
  draftCommentFromSignals,
  mergeSignals,
  newManualSignalId,
  quickEvalCommentIssues,
  type QuickEvalCountrySegment,
  type QuickEvalLtabView,
  type QuickEvalProblemNode,
  type QuickEvalMileageDrop,
  type QuickEvalMileageKind,
  type QuickEvalMileagePoint,
  type QuickEvalOffer,
  type QuickEvalProblemsState,
  type QuickEvalSignal,
  type QuickEvalSignalsState,
} from "@/lib/quick-eval-summary";

/**
 * Ātro vērtējumu kopsavilkuma logs (variants A, Nila «jā» 04.12): kreisajā modeļa problēmas + LTAB,
 * vidū nobraukuma grafiks + signāli, labajā komentārs + piedāvājums + pogas. Telefonā viena kolonna.
 * Nekas netiek sūtīts automātiski: «Nosūtīt klientam» atver priekšskatu, sūta tikai pēc apstiprinājuma.
 */

export type QuickEvalOfferOption = { id: QuickEvalOffer; title: string; sub: string; price: string };

/** Identitātes joslas kartīte (makets: Dzinējs, Dzinēja kods, Kārba, Piedziņa, Gads + avota žetons). */
export type QuickEvalSpecTile = { label: string; value: string; source?: string };

export type QuickEvalIdent = { title: string; vin: string; specs: QuickEvalSpecTile[] };

const NODE_ICON: Record<QuickEvalProblemNode, LucideIcon> = {
  engine: Cog,
  gearbox: SunMedium,
  electronics: Zap,
  suspension: CarFront,
  body: CarFront,
  other: Cable,
};

const card = "rounded-[14px] border border-[#e5e5ea] bg-white p-3 lg:p-3.5";
const chip = "inline-flex h-[22px] items-center whitespace-nowrap rounded-full bg-[#f0f0f3] px-2.5 text-[12px] font-medium text-[var(--color-apple-text)]";
const redBadge = "inline-flex h-[26px] items-center gap-1.5 whitespace-nowrap rounded-full bg-[#d92d20] px-3 text-[12px] font-semibold text-white";
const btnPri =
  "inline-flex min-h-[44px] items-center justify-center rounded-[10px] bg-[#1d1d1f] px-4 text-[14px] font-semibold text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40";
const btnSec =
  "inline-flex min-h-[44px] items-center justify-center rounded-[10px] bg-[#f0f0f3] px-4 text-[14px] font-semibold text-[var(--color-apple-text)] hover:bg-[#e5e5ea] disabled:cursor-not-allowed disabled:opacity-40";
const btnSm =
  "inline-flex min-h-[44px] items-center justify-center rounded-[8px] bg-[#f0f0f3] px-3 text-[13px] font-semibold text-[var(--color-apple-text)] hover:bg-[#e5e5ea] disabled:cursor-not-allowed disabled:opacity-40 lg:min-h-[36px]";
const input =
  "min-h-[44px] w-full rounded-[10px] border border-[#e5e5ea] bg-white px-3 text-[14px] text-[var(--color-apple-text)] outline-none focus:border-[#2563eb] lg:min-h-[36px]";

function fmtAt(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("lv-LV", { timeZone: "Europe/Riga", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

function kmLv(n: number): string {
  return `${String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ")} km`;
}

const MONTH = (t: number) => new Date(t).toISOString().slice(0, 7);

async function post(peekId: string, body: Record<string, unknown>): Promise<Record<string, unknown> | null> {
  try {
    const res = await fetch("/api/admin/quick-evals", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ peekId, ...body }),
    });
    const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    return res.ok ? (data ?? {}) : null;
  } catch {
    return null;
  }
}

export function AdminQuickEvalSummary(props: {
  peekId: string;
  smtpOk: boolean;
  listingUrl: string;
  sentAt: string | null;
  engineCode: string;
  engineCodeSource: "manual" | "sources" | "";
  problems: QuickEvalProblemsState | null;
  points: QuickEvalMileagePoint[];
  drops: QuickEvalMileageDrop[];
  ltab: QuickEvalLtabView;
  autoSignals: Omit<QuickEvalSignal, "checked">[];
  signalsState: QuickEvalSignalsState;
  comment: { text: string; at: string | null; source: "ai" | "template" | "manual" | "sent" };
  offer: QuickEvalOffer;
  offers: QuickEvalOfferOption[];
  ident: QuickEvalIdent;
  countries: QuickEvalCountrySegment[];
  /** Esošā «Eksportēt uz pasūtījumu» izvēlne ar «Pārvērst par pasūtījumu» pogu (servera komponente). */
  convertSlot?: ReactNode;
}) {
  return <SummaryGrid {...props} />;
}

// ── Identitātes josla ─────────────────────────────────────────────────

function IdentBand({ ident }: { ident: QuickEvalIdent }) {
  return (
    <div className={`${card} flex flex-col gap-3 lg:flex-row lg:items-center lg:gap-6`} data-testid="qe-ident">
      <div className="min-w-0 lg:w-[220px] lg:shrink-0">
        <p className="truncate text-[19px] font-bold leading-tight text-[var(--color-apple-text)]">{ident.title || "Auto"}</p>
        {ident.vin ? <p className="mt-0.5 font-mono text-[12px] tracking-[0.02em] text-[var(--color-provin-muted)]">VIN {ident.vin}</p> : null}
      </div>
      <dl className="grid min-w-0 flex-1 grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {ident.specs.map((t) => (
          <div
            key={t.label}
            className={`flex min-w-0 flex-col gap-0.5 rounded-[10px] px-3 py-2 ${t.value ? "bg-[#f5f5f7]" : "border border-dashed border-[#b0b0b6] bg-[#f7f7f9]"}`}
          >
            <dt className="text-[11px] text-[var(--color-provin-muted)]">{t.label}</dt>
            <dd className="m-0 truncate text-[14px] font-semibold text-[var(--color-apple-text)]" title={t.value}>
              {t.value || "nav datu"}
            </dd>
            {t.source ? <span className={`${chip} mt-0.5 h-5 self-start bg-[#e8eaf0] text-[11px]`}>{t.source}</span> : null}
          </div>
        ))}
      </dl>
    </div>
  );
}

// ── Modeļa galvenās problēmas ─────────────────────────────────────────

function ProblemsCard({
  peekId,
  problems: initial,
  engineCode,
  engineCodeSource,
}: {
  peekId: string;
  problems: QuickEvalProblemsState | null;
  engineCode: string;
  engineCodeSource: "manual" | "sources" | "";
}) {
  const router = useRouter();
  const [problems, setProblems] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [code, setCode] = useState(engineCode);
  const [editCode, setEditCode] = useState(false);

  async function regen(nextCode?: string) {
    if (busy) return;
    setBusy(true);
    setErr("");
    const r = await post(peekId, { action: "summary_problems", ...(nextCode !== undefined ? { engineCode: nextCode } : {}) });
    setBusy(false);
    if (!r?.problems) {
      setErr("Neizdevās ģenerēt. Mēģini vēlreiz.");
      return;
    }
    setProblems(r.problems as QuickEvalProblemsState);
    setEditCode(false);
    router.refresh();
  }

  const missing = problems?.missing ?? (engineCode ? [] : ["engine_code" as const]);
  const needCode = missing.includes("engine_code") || editCode;
  const codeShown = problems?.engineCode || engineCode;

  return (
    <div className={card} data-testid="qe-problems">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="text-[15px] font-semibold text-[var(--color-apple-text)]">Modeļa galvenās problēmas</h3>
        {problems?.lines.length ? (
          <span className={chip}>{problems.lines.some((l) => l.source === "kb") ? "Zināšanu bāze" : "AI"}</span>
        ) : null}
      </div>
      <p className="mb-2 flex flex-wrap items-center gap-1.5 text-[12px] text-[var(--color-provin-muted)]">
        {problems?.vehicleLabel ? <span>{problems.vehicleLabel}</span> : null}
        {codeShown && !editCode ? (
          <button type="button" onClick={() => setEditCode(true)} className={`${chip} max-lg:h-11 max-lg:px-3.5`} title="Labot dzinēja kodu">
            Kods {codeShown}
            {engineCodeSource === "manual" ? " · ar roku" : ""}
          </button>
        ) : null}
      </p>

      {needCode ? (
        <form
          className="mb-2 rounded-[10px] border border-dashed border-[#b0b0b6] bg-[#f7f7f9] p-3"
          onSubmit={(e) => {
            e.preventDefault();
            void regen(code.trim());
          }}
        >
          <label htmlFor={`qe-code-${peekId}`} className="mb-1.5 block text-[13px] font-semibold text-[var(--color-apple-text)]">
            {editCode && !missing.includes("engine_code") ? "Dzinēja kods" : `Trūkst datu: ${QUICK_EVAL_MISSING_LABEL.engine_code}`}
          </label>
          {problems?.engineCodeGuess ? (
            <p className="mb-1.5 text-[12px] text-[var(--color-provin-muted)]">Iespējams: {problems.engineCodeGuess} (AI minējums)</p>
          ) : null}
          <div className="flex gap-2">
            <input
              id={`qe-code-${peekId}`}
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder={problems?.engineCodeGuess || "piem. CGLC"}
              maxLength={14}
              className={input}
            />
            <button type="submit" disabled={busy} className={btnSm}>
              {busy ? "…" : "Saglabāt"}
            </button>
          </div>
        </form>
      ) : null}
      {missing.includes("model") ? (
        <p className="mb-2 rounded-[10px] border border-dashed border-[#b0b0b6] bg-[#f7f7f9] px-3 py-2 text-[13px]">
          Trūkst datu: {QUICK_EVAL_MISSING_LABEL.model}
        </p>
      ) : null}

      {problems?.lines.length ? (
        <ul className="flex flex-col gap-1.5">
          {problems.lines.map((l, i) => (
            <li key={`${l.node}-${i}`} className="grid grid-cols-[28px_1fr] items-center gap-x-2.5 gap-y-0.5 rounded-[10px] bg-[#f5f5f7] px-2.5 py-2 sm:grid-cols-[28px_104px_1fr]">
              <span className="grid h-7 w-7 place-items-center rounded-[6px] bg-white text-[var(--color-apple-text)]" aria-hidden>
                {(() => {
                  const Icon = NODE_ICON[l.node];
                  return <Icon size={15} strokeWidth={2} />;
                })()}
              </span>
              <b className="text-[13px] font-semibold text-[var(--color-apple-text)]">{QUICK_EVAL_PROBLEM_NODE_LABEL[l.node]}</b>
              <span className="col-span-2 text-[13px] leading-snug text-[var(--color-apple-text)] sm:col-span-1">{l.text}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-[10px] bg-[#f5f5f7] px-3 py-2.5 text-[13px] text-[var(--color-provin-muted)]">
          {problems?.error || (problems ? "Zināšanu bāzē šim modelim ierakstu nav." : "Vēl nav ģenerēts.")}
        </p>
      )}
      {err ? <p className="mt-2 rounded-[10px] bg-[#fde4e1] px-3 py-2 text-[13px]">{err}</p> : null}
      <div className="mt-2 flex items-center justify-between gap-2 text-[12px] text-[var(--color-provin-muted)]">
        <span>{problems?.at ? `Ģenerēts ${fmtAt(problems.at)}` : ""}</span>
        <button type="button" onClick={() => void regen()} disabled={busy} className={`${btnSm} gap-1.5`}>
          <RefreshCw size={14} strokeWidth={2.2} aria-hidden />
          {busy ? "Ģenerē…" : problems ? "Ģenerēt vēlreiz" : "Ģenerēt"}
        </button>
      </div>
    </div>
  );
}

// ── LTAB ──────────────────────────────────────────────────────────────

function LtabCard({ ltab }: { ltab: QuickEvalLtabView }) {
  const n = ltab.events.length;
  return (
    <div className={card} data-testid="qe-ltab">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="text-[15px] font-semibold text-[var(--color-apple-text)]">LTAB</h3>
        {ltab.claims === true ? (
          <span className={redBadge} data-testid="ltab-red-badge">
            {n > 1 ? `${n} negadījumi` : n === 1 ? "1 negadījums" : "Ir zaudējumi"}
          </span>
        ) : ltab.claims === false ? (
          <span className={chip}>Nav negadījumu</span>
        ) : (
          <span className={chip}>Nav pārbaudīts</span>
        )}
      </div>
      {n ? (
        <ul className="flex flex-col gap-1">
          {ltab.events.map((e, i) => (
            <li key={`${e.date}-${i}`} className="flex items-center gap-3 rounded-[8px] bg-[#fde4e1] px-2.5 py-1.5 text-[13px] text-[var(--color-apple-text)]">
              <span className="h-2 w-2 shrink-0 rounded-full bg-[#d92d20]" aria-hidden />
              <b className="font-semibold tabular-nums">{e.date}</b>
              <span>{e.label}</span>
            </li>
          ))}
        </ul>
      ) : ltab.claims === true ? (
        <p className="rounded-[10px] bg-[#fde4e1] px-3 py-2.5 text-[13px]">Zaudējumi atzīmēti, datumi nav ielasīti.</p>
      ) : null}
    </div>
  );
}

// ── Nobraukums ────────────────────────────────────────────────────────

const LEGEND: QuickEvalMileageKind[] = ["inspection", "service", "auction", "listing"];

function MileageCard({
  points,
  drops,
  ltab,
  countries,
}: {
  points: QuickEvalMileagePoint[];
  drops: QuickEvalMileageDrop[];
  ltab: QuickEvalLtabView;
  countries: QuickEvalCountrySegment[];
}) {
  const kinds = new Set(points.map((p) => p.kind));
  const range = points.length ? quickEvalChartRange(points, ltab.events, countries) : null;
  return (
    <div className={card} data-testid="qe-mileage">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="text-[15px] font-semibold text-[var(--color-apple-text)]">Nobraukums</h3>
        <span className="text-[13px] text-[var(--color-provin-muted)]">{points.length} {points.length === 1 ? "rādījums" : "rādījumi"}</span>
      </div>
      <AdminQuickEvalMileageChart points={points} drops={drops} ltab={ltab.events} countries={countries} />
      {range ? <AdminQuickEvalCountryStrip countries={countries} tMin={range.tMin} tMax={range.tMax} /> : null}
      {points.length ? (
        <div className="mt-1.5 flex flex-wrap gap-x-3.5 gap-y-1.5 text-[12px] text-[var(--color-provin-muted)]">
          {[...LEGEND, ...(kinds.has("other") ? (["other"] as const) : [])].map((k) => (
            <span key={k} className="inline-flex items-center gap-1.5">
              <svg viewBox="0 0 14 14" className="h-3.5 w-3.5" aria-hidden>
                <QuickEvalMileageMarker kind={k} x={7} y={7} size={4} />
              </svg>
              {QUICK_EVAL_MILEAGE_KIND_LABEL[k]}
            </span>
          ))}
          {ltab.events.some((e) => e.t != null) ? (
            <span className="inline-flex items-center gap-1.5">
              <svg viewBox="0 0 22 14" className="h-3.5 w-[22px]" aria-hidden>
                <line x1="11" x2="11" y1="5" y2="14" stroke="#d92d20" strokeWidth="1" />
                <rect x="3" y="0" width="16" height="6" rx="3" fill="#d92d20" />
              </svg>
              LTAB
            </span>
          ) : null}
        </div>
      ) : null}
      {drops.map((d, i) => (
        <div key={i} className="mt-2 flex flex-wrap items-center gap-2.5 rounded-[8px] bg-[#fde4e1] px-2.5 py-1.5 text-[13px] text-[var(--color-apple-text)]" data-testid="mileage-drop-note">
          <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#d92d20]" aria-hidden />
          <b className="font-semibold">
            Kritums {MONTH(d.from.t)} → {MONTH(d.to.t)}
          </b>
          <span className="tabular-nums">
            {kmLv(d.from.km)} → {kmLv(d.to.km)}
          </span>
        </div>
      ))}
    </div>
  );
}

// ── Signāli + komentārs + piedāvājums + pogas ─────────────────────────

function SummaryGrid(props: Parameters<typeof AdminQuickEvalSummary>[0]) {
  const { peekId } = props;
  const router = useRouter();
  const [state, setState] = useState<QuickEvalSignalsState>(props.signalsState);
  const signals = useMemo(() => mergeSignals(props.autoSignals, state), [props.autoSignals, state]);
  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newText, setNewText] = useState("");

  const [offer, setOffer] = useState<QuickEvalOffer>(props.offer);
  const [text, setText] = useState(props.comment.text);
  const [source, setSource] = useState(props.comment.source);
  const [at, setAt] = useState(props.comment.at);
  const [aiBusy, setAiBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [preview, setPreview] = useState<"off" | "view" | "send">("off");
  const [sending, setSending] = useState(false);
  const issues = useMemo(() => quickEvalCommentIssues(text), [text]);

  async function saveSignals(next: QuickEvalSignalsState) {
    setState(next);
    if (!(await post(peekId, { action: "summary_signals", signals: next }))) setMsg("Signālus neizdevās saglabāt.");
  }

  function toggle(sig: QuickEvalSignal) {
    if (sig.source === "manual") {
      void saveSignals({ ...state, manual: state.manual.map((m) => (m.id === sig.id ? { ...m, checked: !sig.checked } : m)) });
    } else {
      void saveSignals({ ...state, overrides: { ...state.overrides, [sig.id]: { ...state.overrides[sig.id], checked: !sig.checked } } });
    }
  }

  async function saveComment(nextText: string, nextOffer: QuickEvalOffer = offer) {
    const r = await post(peekId, { action: "summary_save", comment: nextText, offer: nextOffer });
    if (r) {
      setAt(new Date().toISOString());
      setSource("manual");
    } else setMsg("Komentāru neizdevās saglabāt.");
  }

  async function aiDraft() {
    if (aiBusy) return;
    setAiBusy(true);
    setMsg("");
    const r = await post(peekId, { action: "summary_comment_ai", offer, signals });
    setAiBusy(false);
    if (!r || typeof r.text !== "string") {
      setMsg("AI neatbildēja. Mēģini vēlreiz.");
      return;
    }
    setText(r.text);
    setSource(r.source === "ai" ? "ai" : "template");
    setAt(new Date().toISOString());
  }

  function chooseOffer(next: QuickEvalOffer) {
    setOffer(next);
    const t = applyQuickEvalOffer(text, next);
    setText(t);
    void saveComment(t, next);
  }

  async function send() {
    const comment = text.trim();
    if (!props.smtpOk || sending || comment.length < LISTING_PEEK_COMMENT_MIN_LEN || issues.length) return;
    setSending(true);
    setMsg("");
    try {
      const res = await fetch("/api/admin/listing-peek-comment", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: peekId, comment, offer }),
      });
      if (!res.ok) {
        setMsg("E-pastu neizdevās nosūtīt. Mēģini vēlreiz.");
        return;
      }
      router.replace("/admin/atras-vertesanas?mail=sent");
      router.refresh();
    } catch {
      setMsg("E-pastu neizdevās nosūtīt. Mēģini vēlreiz.");
    } finally {
      setSending(false);
    }
  }

  const checkedCount = signals.filter((s) => s.checked).length;
  const sourceLabel = source === "sent" ? "Nosūtīts" : source === "ai" ? "AI melnraksts" : source === "template" ? "No šabloniem" : "Melnraksts";
  const canSend = props.smtpOk && text.trim().length >= LISTING_PEEK_COMMENT_MIN_LEN && issues.length === 0;

  return (
    <section aria-label="Kopsavilkums" className="mt-4 flex flex-col gap-2.5 lg:gap-3" data-testid="qe-summary">
      <IdentBand ident={props.ident} />
      {/* 04.12 (Nils: bez tukšumiem): divas kolonnas - kreisā problēmas + LTAB + signāli + piedāvājums, labā grafiks + komentārs
          (šablonu cilnes + teksts) + pogas. Ja kreisā garāka, atlikušo vietu aizņem komentāra teksta lauks (ne tukša kartīte). */}
      <div className="grid grid-cols-1 items-stretch gap-2.5 lg:grid-cols-[1fr_1.2fr] lg:gap-3">
      <div className="contents min-w-0 lg:flex lg:flex-col lg:gap-3" data-testid="qe-left">
        {/* Telefonā viena kolonna maketa secībā (order), datorā divas kolonnas. */}
        <div className="max-lg:order-1">
          <ProblemsCard peekId={peekId} problems={props.problems} engineCode={props.engineCode} engineCodeSource={props.engineCodeSource} />
        </div>
        <div className="max-lg:order-2">
          <LtabCard ltab={props.ltab} />
        </div>
      <div className={`${card} max-lg:order-4`} data-testid="qe-signals">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h3 className="text-[15px] font-semibold text-[var(--color-apple-text)]">Signāli e-pastam</h3>
          <span className={chip}>
            {checkedCount} no {signals.length}
          </span>
        </div>
        <ul className="flex flex-col">
          {signals.map((sig) => (
            <li key={sig.id} className="border-b border-[#f0f0f3] last:border-0">
              <div className="flex min-h-[44px] items-center gap-2.5 lg:min-h-[34px] lg:py-0.5">
                <label className="flex min-h-[44px] flex-1 cursor-pointer items-center gap-2.5 lg:min-h-[32px]">
                  <input type="checkbox" checked={sig.checked} onChange={() => toggle(sig)} className="h-5 w-5 shrink-0 accent-[#2563eb]" />
                  <span className="flex-1 text-[13px] leading-snug text-[var(--color-apple-text)]">{sig.title}</span>
                </label>
                <span className={`${chip} h-5 bg-[#e8eaf0] text-[11px]`}>{sig.tag}</span>
                <button
                  type="button"
                  onClick={() => setEditing(editing === sig.id ? null : sig.id)}
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[8px] text-[var(--color-apple-text)] hover:bg-[#f0f0f3] lg:h-9 lg:w-9"
                  aria-label={`Labot signālu: ${sig.title}`}
                >
                  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M12 20h9" />
                    <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
                  </svg>
                </button>
              </div>
              {editing === sig.id ? (
                <SignalEditor
                  sig={sig}
                  onCancel={() => setEditing(null)}
                  onSave={(title, body) => {
                    setEditing(null);
                    if (sig.source === "manual") {
                      void saveSignals({ ...state, manual: state.manual.map((m) => (m.id === sig.id ? { ...m, title, text: body } : m)) });
                    } else {
                      void saveSignals({ ...state, overrides: { ...state.overrides, [sig.id]: { ...state.overrides[sig.id], title, text: body } } });
                    }
                  }}
                  onReset={
                    sig.source !== "manual" && sig.edited
                      ? () => {
                          setEditing(null);
                          const { [sig.id]: cur, ...rest } = state.overrides;
                          void saveSignals({ ...state, overrides: typeof cur?.checked === "boolean" ? { ...rest, [sig.id]: { checked: cur.checked } } : rest });
                        }
                      : undefined
                  }
                  onDelete={
                    sig.source === "manual"
                      ? () => {
                          setEditing(null);
                          void saveSignals({ ...state, manual: state.manual.filter((m) => m.id !== sig.id) });
                        }
                      : undefined
                  }
                />
              ) : null}
            </li>
          ))}
          {signals.length === 0 ? <li className="py-2 text-[13px] text-[var(--color-provin-muted)]">Automātisku signālu nav.</li> : null}
        </ul>
        {adding ? (
          <form
            className="mt-2 flex flex-col gap-2 rounded-[10px] bg-[#f5f5f7] p-3"
            onSubmit={(e) => {
              e.preventDefault();
              const title = newTitle.trim();
              if (!title) return;
              void saveSignals({ ...state, manual: [...state.manual, { id: newManualSignalId(Date.now()), title, text: newText.trim(), checked: true }] });
              setNewTitle("");
              setNewText("");
              setAdding(false);
            }}
          >
            <input value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder="Nosaukums" maxLength={160} className={input} aria-label="Signāla nosaukums" autoFocus />
            <textarea
              value={newText}
              onChange={(e) => setNewText(e.target.value)}
              placeholder="Teksts (iekšējs)"
              rows={2}
              maxLength={600}
              className={`${input} py-2`}
              aria-label="Signāla teksts"
            />
            <div className="flex gap-2">
              <button type="submit" disabled={!newTitle.trim()} className={btnSm}>
                Pievienot
              </button>
              <button type="button" onClick={() => setAdding(false)} className={btnSm}>
                Atcelt
              </button>
            </div>
          </form>
        ) : (
          <button type="button" onClick={() => setAdding(true)} className={`${btnSm} mt-2 w-full sm:w-auto`}>
            + Pievienot signālu
          </button>
        )}
      </div>


        <div className={`${card} max-lg:order-7`} data-testid="qe-offer">
          <h3 className="mb-2 text-[15px] font-semibold text-[var(--color-apple-text)]">Piedāvājums</h3>
          <div className="flex flex-col gap-1.5" role="radiogroup" aria-label="Piedāvājums">
            {props.offers.map((o) => (
              <label
                key={o.id}
                className={`flex min-h-[44px] cursor-pointer items-center gap-3 rounded-[10px] border-2 px-3 py-1.5 ${
                  offer === o.id ? "border-[#2563eb] bg-white" : "border-transparent bg-[#f5f5f7]"
                }`}
              >
                <input type="radio" name={`qe-offer-${peekId}`} checked={offer === o.id} onChange={() => chooseOffer(o.id)} className="h-5 w-5 shrink-0 accent-[#2563eb]" />
                <span className="flex flex-1 flex-col">
                  <b className="text-[14px] font-semibold text-[var(--color-apple-text)]">{o.title}</b>
                  <em className="text-[12px] not-italic text-[var(--color-provin-muted)]">{o.sub}</em>
                </span>
                <span className="text-[14px] font-semibold tabular-nums text-[var(--color-apple-text)]">{o.price}</span>
              </label>
            ))}
          </div>
        </div>

      </div>
      <div className="contents min-w-0 lg:flex lg:flex-col lg:gap-3" data-testid="qe-right">
        <div className="max-lg:order-3">
          <MileageCard points={props.points} drops={props.drops} ltab={props.ltab} countries={props.countries} />
        </div>
        <div className={`${card} flex flex-1 flex-col max-lg:order-5`} data-testid="qe-comment">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h3 className="text-[15px] font-semibold text-[var(--color-apple-text)]">Komentārs klientam</h3>
            <span className={chip}>{sourceLabel}</span>
          </div>
          <TemplateTabs text={text} onToggle={(phrase) =>
            setText((prev) => (prev.includes(phrase) ? removeListingPeekSentence(prev, phrase) : insertListingPeekLetterSentence(prev, phrase)))
          } />
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onBlur={() => void saveComment(text)}
            rows={7}
            aria-label="Komentārs klientam"
            className="min-h-[160px] w-full flex-1 resize-y rounded-[10px] border border-[#e5e5ea] bg-[#f5f5f7] p-3 text-[13px] leading-relaxed text-[var(--color-apple-text)] outline-none focus:border-[#2563eb] focus:bg-white"
          />
          {issues.length ? (
            <div className="mt-2 flex flex-wrap gap-1.5" data-testid="comment-issues">
              {issues.map((k) => (
                <span key={k} className={redBadge}>
                  Tekstā: {QUICK_EVAL_COMMENT_ISSUE_LABEL[k]}
                </span>
              ))}
            </div>
          ) : null}
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[12px] text-[var(--color-provin-muted)]">
            <span>{at ? `${source === "ai" ? "Ģenerēts" : source === "sent" ? "Nosūtīts" : "Saglabāts"} ${fmtAt(at)}` : ""}</span>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setText(draftCommentFromSignals(signals, offer))} className={btnSm} title="Melnraksts no esošajiem šabloniem pēc atzīmētajiem signāliem">
                No signāliem
              </button>
              <button type="button" onClick={() => void aiDraft()} disabled={aiBusy} className={`${btnSm} gap-1.5`}>
                <RefreshCw size={14} strokeWidth={2.2} aria-hidden />
                {aiBusy ? "Ģenerē…" : source === "ai" ? "Ģenerēt vēlreiz" : "Ģenerēt ar AI"}
              </button>
            </div>
          </div>
        </div>

        {msg ? <p className="max-lg:order-8 rounded-[10px] bg-[#fde4e1] px-3 py-2 text-[13px] text-[var(--color-apple-text)]">{msg}</p> : null}
        {!props.smtpOk ? <p className="max-lg:order-8 rounded-[10px] bg-[#f0f0f3] px-3 py-2 text-[13px]">SMTP nav konfigurēts.</p> : null}

        <div className="flex flex-wrap gap-2 max-lg:order-8">
          <button type="button" onClick={() => setPreview("send")} disabled={!canSend} className={`${btnPri} min-w-[150px] flex-1 gap-2`}>
            <Mail size={16} strokeWidth={2.2} aria-hidden />
            {props.sentAt ? "Nosūtīt vēlreiz" : "Nosūtīt klientam"}
          </button>
          <button type="button" onClick={() => setPreview(preview === "view" ? "off" : "view")} className={`${btnSec} min-w-[150px] flex-1 gap-2`}>
            <Eye size={16} strokeWidth={2.2} aria-hidden />
            Priekšskatīt
          </button>
        </div>
        {props.convertSlot ? <div className="qe-convert max-lg:order-9" data-testid="qe-convert">{props.convertSlot}</div> : null}
      </div>
      </div>

        {preview !== "off" ? (
          <div className="rounded-[14px] bg-[#e6e8ee] p-3" data-testid="qe-preview">
            <p className="mb-2 px-1 text-[12px] font-semibold text-[var(--color-provin-muted)]">E-pasts klientam · PROVIN · Īss komentārs par sludinājumu</p>
            <div className="whitespace-pre-wrap break-words rounded-[10px] bg-white p-3 [overflow-wrap:anywhere] text-[13px] leading-relaxed text-[var(--color-apple-text)]">
              {["Sveiki!", "", ...(props.listingUrl ? [props.listingUrl, ""] : []), stripListingPeekCommentLeadingGreeting(text), "", ...(offer === "audits" ? ["Pirms pirkuma pārbaudiet pilnu auto vēsturi ar PROVIN AUDITU.", ""] : offer === "dealer" ? ["Servisa un apkopju vēsturi pārbaudiet ar oficiālā dīlera datiem.", ""] : []), "PROVIN.LV"].join("\n")}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {preview === "send" ? (
                <button type="button" onClick={() => void send()} disabled={!canSend || sending} className={`${btnPri} flex-1`}>
                  {sending ? "Sūta…" : "Apstiprināt un nosūtīt"}
                </button>
              ) : null}
              <button type="button" onClick={() => setPreview("off")} className={`${btnSec} flex-1`}>
                Aizvērt
              </button>
            </div>
          </div>
        ) : null}
    </section>
  );
}

function SignalEditor({
  sig,
  onSave,
  onCancel,
  onReset,
  onDelete,
}: {
  sig: QuickEvalSignal;
  onSave: (title: string, text: string) => void;
  onCancel: () => void;
  onReset?: () => void;
  onDelete?: () => void;
}) {
  const [title, setTitle] = useState(sig.title);
  const [text, setText] = useState(sig.text);
  return (
    <div className="mb-2 flex flex-col gap-2 rounded-[10px] bg-[#f5f5f7] p-3">
      <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} className={input} aria-label="Signāla nosaukums" />
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} maxLength={600} className={`${input} py-2`} aria-label="Signāla teksts" />
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={!title.trim()} onClick={() => onSave(title.trim(), text.trim())} className={btnSm}>
          Saglabāt
        </button>
        <button type="button" onClick={onCancel} className={btnSm}>
          Atcelt
        </button>
        {onReset ? (
          <button type="button" onClick={onReset} className={btnSm}>
            Atjaunot automātisko
          </button>
        ) : null}
        {onDelete ? (
          <button type="button" onClick={onDelete} className={btnSm}>
            Dzēst
          </button>
        ) : null}
      </div>
    </div>
  );
}

// ── Šabloni: cilnes pa tēmām + čipi (Nila 1. koncepts, čipu stils A) ──────────────

const TONE_DOT: Record<ListingPeekTone, string> = {
  positive: "#3aa57a",
  caution: "#d4a23a",
  concern: "#d9772b",
  critical: "#dc2626",
  info: "#9ca3af",
};

function TemplateTabs({ text, onToggle }: { text: string; onToggle: (phrase: string) => void }) {
  const [active, setActive] = useState<ListingPeekTopicId>(LISTING_PEEK_TOPICS[0]!.id);
  const topic = LISTING_PEEK_TOPICS.find((t) => t.id === active) ?? LISTING_PEEK_TOPICS[0]!;
  const selected = new Set(listingPeekSelectedPhraseIds(topic.id, text));
  return (
    <div className="mb-2" data-testid="qe-templates">
      <div className="-mx-1 mb-2 flex gap-0.5 overflow-x-auto border-b border-[#e5e5ea] px-1 [scrollbar-width:none]" role="tablist" aria-label="Šabloni">
        {LISTING_PEEK_TOPICS.map((t) => {
          const n = listingPeekSelectedPhraseIds(t.id, text).length;
          const on = t.id === topic.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => setActive(t.id)}
              className={`-mb-px inline-flex h-11 shrink-0 items-center whitespace-nowrap border-b-2 px-3.5 text-[13px] text-[var(--color-apple-text)] lg:h-8 lg:px-3 lg:text-[12px] ${
                on ? "border-[#111827] font-semibold" : "border-transparent font-medium"
              }`}
            >
              {t.title}
              {n ? (
                <i className={`ml-1.5 inline-block h-4 min-w-4 rounded-full px-1 text-center text-[10px] font-semibold not-italic leading-4 ${on ? "bg-[#111827] text-white" : "bg-[#f0f0f3] text-[var(--color-apple-text)]"}`}>
                  {n}
                </i>
              ) : null}
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-x-2 gap-y-2.5 lg:gap-1.5" role="tabpanel">
        {topic.phrases.map((p) => {
          const on = selected.has(p.id);
          return (
            <button
              key={p.id}
              type="button"
              data-on={on}
              title={p.text}
              onClick={() => onToggle(p.text)}
              className={`relative inline-flex h-8 items-center whitespace-nowrap rounded-full border px-3.5 text-[13px] font-medium after:absolute after:-inset-y-1.5 after:-inset-x-0.5 after:content-[''] lg:h-7 lg:px-3 lg:text-[12px] lg:after:hidden ${
                on ? "border-[#111827] bg-[#111827] text-white" : "border-[#d1d5db] bg-white text-[var(--color-apple-text)] hover:bg-[#f5f5f7]"
              }`}
            >
              <span className="mr-[7px] h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: TONE_DOT[p.tone] }} aria-hidden />
              {p.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
