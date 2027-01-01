"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { copyTextToClipboard } from "@/components/admin/AdminClipboardButton";
import { KIND, QuickEvalCards, QuickEvalLowCard, QuickEvalMileageCard, QuickEvalMileageTable, kmNum, lvDay } from "@/components/admin/AdminQuickEvalCards";
import { AdminListingPeekPhotos } from "@/components/admin/AdminListingPeekPhotos";
import { AdminQuickEvalMileageChart } from "@/components/admin/AdminQuickEvalMileageChart";
import { QuickEvalSheets, QuickEvalSources, QuickEvalVinSeen, type QuickEvalMoreData, type QuickEvalSheetId } from "@/components/admin/AdminQuickEvalMore";
import { QuickEvalNotes, QuickEvalPhrases } from "@/components/admin/AdminQuickEvalPhrases";
import { QuickEvalReminder } from "@/components/admin/AdminQuickEvalReminder";
import { QuickEvalSend } from "@/components/admin/AdminQuickEvalSend";
import { useQuickEvalToast } from "@/components/admin/AdminQuickEvalToast";
import { IosSub, IosSubpagesProvider, useIosSubpages } from "@/components/admin/ios/subpages";
import { Btn, Dot, Field, Grp, Icon, IconBtn, Page, Row, Segments, Sheet, SheetInline, TopRow, cx, iosStyles as s } from "@/components/admin/ios/ui";
import { changeQuickEvalStatus, postQuickEval, refreshAfterChange } from "@/components/admin/quick-eval-client";
import { AdminVinScanV4, type VinScanV4Row } from "@/components/admin/vin-scan-v4/AdminVinScanV4";
import { parseAdminAiResponse, readGeneratedAdminAiText } from "@/lib/admin-ai-client-errors";
import { normalizeWhatsAppPhoneDigits, whatsAppChatUrl } from "@/lib/admin-whatsapp-phone";
import { ADMIN_RAIL_ASIDE, ADMIN_RAIL_BOX, ADMIN_RAIL_BTN } from "@/lib/admin-rail-styles";
import type { CsddTechData } from "@/lib/csdd-tech-data";
import { answerBody, composeAnswer, insertAnswerSentence, removeAnswerSentence } from "@/lib/listing-peek-answer";
import { LISTING_PEEK_REMOVED_TEXT, type ListingPeekTopicId } from "@/lib/listing-peek-comment-presets";
import { libraryApprovedTexts, libraryPhraseText, type ListingPeekLibrary } from "@/lib/listing-peek-library";
import { LISTING_PEEK_COMMENT_MIN_LEN } from "@/lib/listing-peek-send-comment-input";
import { LISTING_PEEK_CLOSED_REASONS, LISTING_PEEK_CLOSED_REASON_LABEL as CLOSED_REASON_LABEL, type ListingPeekClosedReason } from "@/lib/listing-peek-closed-reason";
import type { ListingPeekStatus } from "@/lib/listing-peek-store";
import { fmtLv } from "@/lib/quick-eval-cards";
import type { CompactCard } from "@/lib/quick-eval-compact";
import {
  QUICK_EVAL_COMMENT_ISSUE_LABEL,
  QUICK_EVAL_PROBLEM_NODE_LABEL,
  problemsTitle,
  draftCommentBody,
  mergeSignals,
  newManualSignalId,
  QUICK_EVAL_COMMENT_SOFT_MAX,
  quickEvalCommentIssues,
  quickEvalForbiddenWords,
  type QuickEvalCountrySegment,
  type QuickEvalLtabView,
  type QuickEvalMileageDrop,
  type QuickEvalMileagePoint,
  type QuickEvalOffer,
  type QuickEvalSignal,
  type QuickEvalSignalsState,
} from "@/lib/quick-eval-summary";
import { quickEvalSignalRow, quickEvalWaiting, type QuickEvalDataState } from "@/lib/quick-eval-view";
import { quickEvalNordicSearchLinks } from "@/lib/quick-eval-vin-scan";
import q from "./quick-eval.module.css";
import v from "./quick-eval-v5.module.css";

export type QuickEvalOfferOption = { id: QuickEvalOffer; title: string; price: string; reasons: string[] };

export type QuickEvalPageProps = {
  now: number;
  car: { title: string; year: string; vin: string; plate: string };
  peek: {
    id: string;
    email: string;
    phone: string;
    listingUrl: string;
    createdAt: string;
    status: ListingPeekStatus;
    /** Pēdējā klientam aizsūtītā atbilde. */
    sent: { text: string; at: string; via: "email" | "whatsapp" } | null;
    /** «Pabeigts» bez atbildes: iemesls. */
    closedReason: ListingPeekClosedReason | null;
  };
  state: QuickEvalDataState;
  /** Avots vēl atbild, lai gan automātika beigusies - lapa pati pārlādējas. */
  sourcesPending: boolean;
  steps: { done: number; total: number };
  /** CSDD neatbildēja: komentāru negatavo, piedāvā atjaunot ielasi. */
  csddFailed: boolean;
  /** Neviena avota ar datiem un modelis nav zināms - komentāram nav no kā. */
  noBasis: boolean;
  /** Automātika šobrīd raksta komentāru: lapa to sagaida. */
  commentPending: boolean;
  cards: CompactCard[];
  points: QuickEvalMileagePoint[];
  /** Ir apskašu dati; bez tiem «tehniskās apskates vēsturē ir pazīmes» netiek ielikts. */
  hasInspections: boolean;
  drops: QuickEvalMileageDrop[];
  ltab: QuickEvalLtabView;
  countries: QuickEvalCountrySegment[];
  autoSignals: Omit<QuickEvalSignal, "checked">[];
  signalsState: QuickEvalSignalsState;
  /** Saglabātais melnraksts; `null` - teksts seko signāliem. */
  draft: { text: string; source: "ai" | "manual"; at: string } | null;
  offer: QuickEvalOffer;
  offers: QuickEvalOfferOption[];
  library: ListingPeekLibrary;
  smtpOk: boolean;
  /** Pagājušas 3 dienas pēc atbildes, nekas nav nopirkts, atgādinājums vēl nebija: rāda «Atgādināt». */
  remindable: boolean;
  /** Atver lapu no apakšas uzreiz (saite no saraksta). */
  openSheet?: "atgadinat" | "pabeigt";
  nav: { prev: { id: string; title: string } | null; next: { id: string; title: string } | null; nextWaitingId: string | null };
  bought: { label: string; product: string; at: string; price: string; href: string } | null;
  more: QuickEvalMoreData;
  scan: { rows: VinScanV4Row[]; csdd: CsddTechData | null; csddNotLv: boolean; title: string; year: string; at: string };
};

type Own = { text: string; source: "ai" | "manual" };
type SheetId = QuickEvalSheetId | "atgadinat" | "vairak" | "signali" | "teikumi" | "norades" | "pabeigt" | "nobraukums" | "sutit" | `signals:${string}`;

const evalHref = (id: string | null) => (id ? `/admin/atras-vertesanas/${encodeURIComponent(id)}` : "/admin/atras-vertesanas");
const SAVE_MS = 700;

export function AdminQuickEvalPage(p: QuickEvalPageProps) {
  return (
    <IosSubpagesProvider enabled>
      <Page bar={false} className={q.page}>
        <span data-ios-wide="" hidden />
        <Evaluation {...p} />
      </Page>
    </IosSubpagesProvider>
  );
}

/** Satura platums, zem kura lapa ir telefona skatā (tas pats slieksnis quick-eval-v5.module.css). */
const PHONE_MAX = 640;

/** Pārskats bez `data-ios-on`: veco bloku kartējums (legacy.css) pārrakstītu kartīšu, tabulas un lauka izmērus. */
function Overview({ children }: { children: ReactNode }) {
  return <div hidden={useIosSubpages().active !== null}>{children}</div>;
}

function Evaluation(p: QuickEvalPageProps) {
  const { library: lib } = p;
  // Tikko mainīts statuss rādās uzreiz; serveris to apstiprina nākamajā pārlādē.
  const [statusNow, setStatusNow] = useState<{ from: ListingPeekStatus; to: ListingPeekStatus } | null>(null);
  const peek = useMemo(() => (statusNow && p.peek.status === statusNow.from ? { ...p.peek, status: statusNow.to } : p.peek), [p.peek, statusNow]);
  const router = useRouter();
  const sub = useIosSubpages();
  const toast = useQuickEvalToast();
  const { show } = toast;
  const [sheet, setSheet] = useState<SheetId | null>(p.openSheet === "atgadinat" ? (p.remindable ? "atgadinat" : null) : p.openSheet === "pabeigt" ? "pabeigt" : null);
  const [reminded, setReminded] = useState(false);
  const close = useCallback(() => setSheet(null), []);
  const [now, setNow] = useState(p.now);
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(t);
  }, []);

  // ── Atbilde ──
  const [signalsState, setSignalsState] = useState(p.signalsState);
  const signals = useMemo(() => mergeSignals(p.autoSignals, signalsState), [p.autoSignals, signalsState]);
  const [offer, setOffer] = useState(p.offer);
  const [own, setOwnState] = useState<Own | null>(() => (p.draft ? { text: answerBody(p.draft.text, p.offer, lib), source: p.draft.source } : null));
  const [again, setAgain] = useState(false);
  const [sentNow, setSentNow] = useState<QuickEvalPageProps["peek"]["sent"]>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<(() => void) | null>(null);

  // Automātika komentāru pabeidz fonā: kad tas atnāk un operators vēl neko nav rakstījis, lauks to parāda.
  const draftAt = useRef(p.draft?.at);
  useEffect(() => {
    if (!p.draft || p.draft.at === draftAt.current) return;
    draftAt.current = p.draft.at;
    const text = answerBody(p.draft.text, p.offer, lib);
    setOwnState((cur) => cur ?? { text, source: p.draft!.source });
  }, [p.draft, p.offer, lib]);

  /** «Rakstīt pašam»: lauks atveras arī tad, kad avoti vēl ielasās vai CSDD neatbildēja. */
  const [writing, setWriting] = useState(false);
  const [topic, setTopic] = useState<ListingPeekTopicId | null>(null);

  const auto = useMemo(() => {
    if (p.state === "removed") return LISTING_PEEK_REMOVED_TEXT;
    if (p.state === "loading" || p.noBasis) return "";
    return draftCommentBody(signals, (id) => libraryPhraseText(lib, id), { inspections: p.hasInspections });
  }, [p.state, p.noBasis, p.hasInspections, signals, lib]);
  const body = own ? own.text : auto;
  const bodyRef = useRef(body);
  bodyRef.current = body;
  const approved = useMemo(() => libraryApprovedTexts(lib), [lib]);
  const issues = useMemo(() => quickEvalCommentIssues(body, approved), [body, approved]);
  const full = composeAnswer(body, offer, lib);
  // 31.12 (Nils): sistēma brīdina, bet neierobežo - `issues` tikai rāda zem teksta, «Sūtīt» paliek aktīva.
  const canSend = body.trim().length >= LISTING_PEEK_COMMENT_MIN_LEN && !busy;

  // ── Saglabāšana: viens pieprasījums pēc otra, pēdējais teksts uzvar ──
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const waiting = useRef<{ timer: number; payload: Record<string, unknown> } | null>(null);
  const push = useCallback(
    (payload: Record<string, unknown>) => {
      const job = queue.current.then(async () => {
        const r = await postQuickEval(peek.id, payload);
        if (!r) show("Neizdevās saglabāt. Pārbaudi savienojumu.");
      });
      queue.current = job;
      return job;
    },
    [peek.id, show],
  );
  const flush = useCallback(() => {
    const w = waiting.current;
    if (!w) return queue.current;
    window.clearTimeout(w.timer);
    waiting.current = null;
    return push(w.payload);
  }, [push]);
  const saveDraft = useCallback(
    (next: Own | null, nextOffer: QuickEvalOffer, fallback: string, delay = 0) => {
      if (waiting.current) window.clearTimeout(waiting.current.timer);
      const payload = { action: "summary_save", comment: composeAnswer(next ? next.text : fallback, nextOffer, lib), source: next?.source ?? "template", offer: nextOffer };
      waiting.current = { payload, timer: window.setTimeout(() => void flush(), delay) };
    },
    [flush, lib],
  );
  useEffect(() => {
    const leave = () => {
      const w = waiting.current;
      if (!w) return;
      window.clearTimeout(w.timer);
      waiting.current = null;
      void postQuickEval(peek.id, w.payload, true);
    };
    window.addEventListener("pagehide", leave);
    return () => {
      window.removeEventListener("pagehide", leave);
      leave();
    };
  }, [peek.id]);

  const setOwn = (next: Own | null, delay = 0) => {
    setOwnState(next);
    bodyRef.current = next ? next.text : auto;
    saveDraft(next, offer, auto, delay);
  };
  /** Aizstāj tekstu; ar roku rakstītu - tikai pēc jautājuma. */
  const replace = (run: () => void) => {
    if (own?.source === "manual" && own.text.trim()) setConfirm(() => run);
    else run();
  };
  const undo = (prev: Own | null) => ({ label: "Atsaukt", run: () => setOwn(prev) });

  const saveSignals = (next: QuickEvalSignalsState) => {
    setSignalsState(next);
    void push({ action: "summary_signals", signals: next });
  };
  const toggleSignal = (sig: QuickEvalSignal) => {
    const checked = !sig.checked;
    saveSignals(
      sig.source === "manual"
        ? { ...signalsState, manual: signalsState.manual.map((m) => (m.id === sig.id ? { ...m, checked } : m)) }
        : { ...signalsState, overrides: { ...signalsState.overrides, [sig.id]: { ...signalsState.overrides[sig.id], checked } } },
    );
    if (own?.source === "ai") {
      const next = signals.map((x) => (x.id === sig.id ? { ...x, checked } : x));
      setOwnState(null);
      saveDraft(null, offer, draftCommentBody(next, (id) => libraryPhraseText(lib, id), { inspections: p.hasInspections }));
      show("Atbilde pēc signāliem", undo(own));
    }
  };

  /** Ielikt ģenerēto tekstu; ja pa to laiku lauks mainīts, tekstu neaiztiek. */
  const accept = (next: Own | null, before: string, prev: Own | null, text: string) => {
    if (bodyRef.current !== before) {
      const mine: Own = { text: bodyRef.current, source: "manual" };
      saveDraft(mine, offer, auto);
      show("Ģenerēts. Tavs teksts paliek.", { label: "Ielikt", run: () => setOwn(next) });
      return;
    }
    setOwn(next);
    show(text, undo(prev));
  };

  async function generate() {
    if (busy) return;
    const prev = own;
    const before = bodyRef.current;
    setBusy(true);
    await flush();
    const r = await postQuickEval(peek.id, { action: "summary_comment_ai", offer, signals });
    setBusy(false);
    if (!r || typeof r.text !== "string") return show("Neizdevās ģenerēt. Teksts nav mainīts.");
    const ai = r.source === "ai";
    accept(ai ? { text: answerBody(r.text, offer, lib), source: "ai" } : null, before, prev, ai ? "Ģenerēts" : "AI neatbildēja, teksts no signāliem");
  }

  async function generateWithNotes(notes: string, tier: "gemini-flash" | "pro") {
    if (busy) return;
    const prev = own;
    const before = bodyRef.current;
    setBusy(true);
    await flush();
    try {
      const res = await fetch("/api/admin/ai/listing-peek-comment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ listingUrl: peek.listingUrl, peekId: peek.id, operatorNotes: notes, existingDraftPlain: before.trim() || undefined, modelTier: tier }),
      });
      const { data, parseFailed } = await parseAdminAiResponse(res);
      const g = readGeneratedAdminAiText(res, data, parseFailed, "Neizdevās ģenerēt. Teksts nav mainīts.");
      if (!g.ok || !g.text) show(g.ok ? "AI atbilde ir tukša. Teksts nav mainīts." : g.error);
      else accept({ text: answerBody(g.text, offer, lib), source: "ai" }, before, prev, "Ģenerēts");
    } catch {
      show("Nav savienojuma. Teksts nav mainīts.");
    } finally {
      setBusy(false);
    }
  }

  // ── Teksta lauks un teikumi ──
  const area = useRef<HTMLTextAreaElement>(null);
  const caret = useRef<number | null>(null);
  const keepCaret = () => {
    caret.current = area.current?.selectionStart ?? null;
  };
  useLayoutEffect(() => {
    const el = area.current;
    if (!el) return;
    const fit = () => {
      el.style.height = "0";
      el.style.height = `${Math.max(118, el.scrollHeight)}px`;
    };
    fit();
    // Platums mainās arī bez loga izmēra maiņas (sakļauta izvēlne, kolonnas) - citādi teksts būtu nogriezts.
    let width = el.clientWidth;
    const watch = new ResizeObserver(() => {
      if (el.clientWidth === width) return;
      width = el.clientWidth;
      fit();
    });
    watch.observe(el);
    return () => watch.disconnect();
  }, [body, sub.active, again, writing]);
  const toggleSentence = (sentence: string) => {
    if (body.includes(sentence)) {
      const text = removeAnswerSentence(body, sentence);
      caret.current = null;
      setOwn({ text, source: "manual" });
      return;
    }
    const r = insertAnswerSentence(body, sentence, caret.current);
    caret.current = r.caret;
    setOwn({ text: r.text, source: "manual" });
  };

  // ── Stāvoklis un pārlāde ──
  useEffect(() => {
    if (p.state !== "loading" && !p.sourcesPending && !p.commentPending) return;
    let left = p.state === "loading" ? Infinity : 20;
    const t = window.setInterval(
      () => {
        left -= 1;
        if (left < 0) return window.clearInterval(t);
        router.refresh();
      },
      p.state === "loading" ? 8_000 : 4_000,
    );
    return () => window.clearInterval(t);
  }, [p.state, p.sourcesPending, p.commentPending, router]);

  async function setStatus(status: ListingPeekStatus, msg: string, reason?: ListingPeekClosedReason) {
    close();
    const before = peek.status;
    if (!(await changeQuickEvalStatus(peek.id, status, reason))) return show("Neizdevās saglabāt. Mēģini vēlreiz.");
    setStatusNow({ from: p.peek.status, to: status });
    setSentNow(null);
    setAgain(false);
    refreshAfterChange(router);
    show(msg, {
      label: "Atsaukt",
      run: () => {
        setStatusNow({ from: status, to: before });
        void changeQuickEvalStatus(peek.id, before, peek.closedReason ?? undefined).then((ok) => (ok ? refreshAfterChange(router) : show("Neizdevās atsaukt.")));
      },
    });
  }

  const removed = p.state === "removed";
  async function toggleRemoved() {
    close();
    const next = !removed;
    const nextOffer: QuickEvalOffer = next ? "none" : "audits";
    await flush();
    const r = await postQuickEval(peek.id, { action: "summary_save", listingRemoved: next, offer: nextOffer });
    if (!r) return show("Neizdevās saglabāt. Mēģini vēlreiz.");
    setOffer(nextOffer);
    if (own?.source === "ai") setOwnState(null);
    router.refresh();
    show(next ? "Sludinājums izņemts" : "Sludinājums ir pieejams");
  }

  const chooseOffer = (next: QuickEvalOffer) => {
    setOffer(next);
    if (own) saveDraft(own, next, auto);
    else void push({ action: "summary_save", offer: next });
  };

  const sent = sentNow ?? peek.sent;
  const done = (peek.status === "completed" || Boolean(sentNow)) && !again;
  const openAgain = () => {
    if (sent && !own) setOwn({ text: answerBody(sent.text, offer, lib), source: "manual" });
    setAgain(true);
  };
  const statusText = p.bought ? p.bought.label : done ? "Atbildēts" : peek.status === "rejected" ? "Noraidīts" : `Gaida ${quickEvalWaiting(peek.createdAt, now)}`;
  const offerNow = p.offers.find((o) => o.id === offer) ?? p.offers[0]!;
  const digits = normalizeWhatsAppPhoneDigits(peek.phone);
  const finish = () => (p.peek.sent || sentNow ? void setStatus("completed", "Pabeigts") : setSheet("pabeigt"));
  const copyRail = (value: string) => void copyTextToClipboard(value).then((ok) => show(ok ? `Nokopēts ${value}` : "Neizdevās nokopēt"));
  const loading = p.state === "loading";
  /** Komentāra vēl nav, jo nav datu: paziņojums lauka vietā, līdz operators sāk rakstīt pats. */
  const blocked = own || writing ? null : removed ? (auto.trim() ? null : "empty") : loading ? "loading" : auto.trim() ? null : "empty";
  const fit = useRef<HTMLDivElement>(null);
  const openTopic = (id: ListingPeekTopicId) => {
    const same = topic === id;
    setTopic(same ? null : id);
    if (!same && (fit.current?.clientWidth ?? PHONE_MAX) < PHONE_MAX) setSheet("teikumi");
  };
  const closePhrases = () => {
    setTopic(null);
    if (sheet === "teikumi") close();
  };
  const phrases = (key: string) => <QuickEvalPhrases key={key} library={lib} text={body} initialTopic={topic ?? undefined} onToggle={toggleSentence} onChanged={() => router.refresh()} onClose={closePhrases} />;
  const write = () => {
    setWriting(true);
    window.setTimeout(() => area.current?.focus(), 0);
  };
  const src = p.more.sources;
  const failed = src.empty.filter((x) => x.tone === "bad");

  const actions: ReactNode = (
    <>
      <button type="button" className={v.bt} onClick={openAgain}>
        {sent ? "Sūtīt vēlreiz" : "Atbildēt"}
      </button>
      {p.remindable && !reminded && !p.bought ? (
        <button type="button" className={v.bt} onClick={() => setSheet("atgadinat")} data-qe="atgadinat">
          Atgādināt
        </button>
      ) : null}
      <button type="button" className={cx(v.bt, !p.bought && v.p)} onClick={() => router.push(evalHref(p.nav.nextWaitingId))}>
        Nākamais
      </button>
      {p.bought ? (
        <button type="button" className={cx(v.bt, v.p)} onClick={() => router.push(p.bought!.href)}>
          Atvērt pasūtījumu
        </button>
      ) : null}
    </>
  );

  const signalId = sheet?.startsWith("signals:") ? sheet.slice(8) : null;
  const sheetProps = { d: p.more, onClose: close, show };

  return (
    <>
      <Overview>
        <div data-ios-keep="" className={v.fit} ref={fit}>
          <div className={v.app}>
            <div className={v.hd}>
              <Link href="/admin/atras-vertesanas" prefetch={false} className={cx("admin-nav-link", v.back)} aria-label="Atpakaļ: Ātrie">
                <span className={s.backChv} aria-hidden />
              </Link>
              <div className={v.car}>
                <h1>{p.car.title}</h1>
                <p>{[p.car.year, p.car.vin, p.car.plate].filter(Boolean).join(" · ") || "VIN nav norādīts"}</p>
                <p className={v.phone}>{statusText}</p>
              </div>
              <div className={v.hdR}>
                <span className={cx(v.wait, v.desk)} data-qe="statuss">
                  {statusText}
                </span>
                {peek.email ? (
                  <button type="button" className={cx(v.pill, v.desk, v.mail)} title="Kopēt e-pastu" onClick={() => copyRail(peek.email)}>
                    {peek.email}
                  </button>
                ) : null}
                {peek.listingUrl ? (
                  <a href={peek.listingUrl} target="_blank" rel="noopener noreferrer" className={v.pill}>
                    Sludinājums
                  </a>
                ) : null}
                {digits ? (
                  <a href={whatsAppChatUrl(digits)} target="_blank" rel="noopener noreferrer" className={cx(v.pill, v.desk)}>
                    WhatsApp
                  </a>
                ) : null}
                <IconBtn icon="more" label="Vairāk" onClick={() => setSheet("vairak")} />
              </div>
            </div>
            {p.bought ? (
              <Grp className={v.notice}>
                <Row dot="ok" tt={p.bought.product} sb={`Apmaksāts ${fmtLv(p.bought.at)}`} val={p.bought.price} chv href={p.bought.href} data="nopirkts" />
                <Row tt="Dati pasūtījumā" val="Pārnesti" chv onClick={() => setSheet("pasutijums")} data="dati-pasutijuma" />
              </Grp>
            ) : null}
            {removed && !done ? (
              <Grp className={v.notice}>
                <Row dot="warn" tt="Sludinājums izņemts" chv href={peek.listingUrl || undefined} newTab data="iznemts" />
                <Row tt="Atzīmēt kā pieejamu" onClick={() => void toggleRemoved()} data="pieejams" />
              </Grp>
            ) : null}
            <QuickEvalCards
              cards={p.cards}
              mileage={<QuickEvalMileageCard points={p.points} drops={p.drops} loading={loading} onOpen={() => setSheet("nobraukums")} />}
              onOpen={(key) => setSheet(key === "tuksie" ? "tuksie" : `avots:${key}`)}
            />
            <div className={v.work}>
              <section className={cx(v.c, v.full)} aria-label="Nobraukuma vēsture">
                <span className={v.h}>
                  <b>Nobraukuma vēsture</b>
                  {p.points.length ? <span>{p.points.length % 10 === 1 && p.points.length % 100 !== 11 ? `${p.points.length} ieraksts` : `${p.points.length} atšķirīgi ieraksti`}</span> : null}
                </span>
                {p.points.length ? (
                  <>
                    {/* Ar vienu rādījumu līnijas nav - grafiks būtu tukšs laukums. */}
                    {p.points.length > 1 ? <AdminQuickEvalMileageChart points={p.points} drops={p.drops} ltab={p.ltab.events} countries={p.countries} /> : null}
                    <QuickEvalMileageTable points={p.points} drops={p.drops} onAll={() => setSheet("nobraukums")} />
                  </>
                ) : loading ? (
                  <p>Ielasa…</p>
                ) : (
                  <>
                    <p>Nobraukuma rādījumu nav</p>
                    <RetryButton peekId={peek.id} show={show} label="Mēģināt vēlreiz" />
                  </>
                )}
              </section>
              <div className={v.main}>
                {done ? (
                  <section className={cx(v.c, v.ans)} aria-label="Atbilde">
                    <div className={v.ansH}>
                      <h2>{sent ? `Nosūtīts ${fmtLv(sent.at)}` : "Pabeigts bez atbildes"}</h2>
                      {sent ? <span>{sent.via === "whatsapp" ? "WhatsApp" : "E-pasts"}</span> : null}
                    </div>
                    {sent ? (
                      <div className={v.sent} data-qe-sent="">
                        {sent.text}
                      </div>
                    ) : null}
                    <div className={v.acts}>{actions}</div>
                  </section>
                ) : (
                  <section className={cx(v.c, v.ans)} aria-label="Atbilde">
                    <div className={v.ansH}>
                      <h2>Atbilde</h2>
                      {own ? p.draft?.at ? <span>{fmtLv(p.draft.at)}</span> : null : blocked ? null : <span data-qe="no-signaliem">No signāliem</span>}
                      <button type="button" className={v.soft} disabled={busy || loading || removed || p.noBasis} onClick={() => replace(() => void generate())}>
                        {busy ? <span className={s.spinnerSm} style={{ margin: 0 }} aria-hidden /> : null}
                        {own ? "Ģenerēt no jauna" : "Ģenerēt"}
                      </button>
                    </div>
                    {blocked === "loading" ? (
                      <div className={v.box} role="status" data-ios-row="ielasa">
                        <b>
                          Ielasa avotus · {p.steps.done} no {p.steps.total}
                        </b>
                        <div className={v.bar} aria-hidden>
                          <i style={{ width: `${Math.round((p.steps.done / Math.max(1, p.steps.total)) * 100)}%` }} />
                        </div>
                        <button type="button" className={v.soft} onClick={write}>
                          Rakstīt pašam
                        </button>
                      </div>
                    ) : blocked === "empty" ? (
                      <div className={v.box} role="status" data-qe="atbildes-nav">
                        <b>{p.noBasis ? "Komentāram nav datu" : "Atbildes vēl nav"}</b>
                        <span>
                          {removed ? null : p.noBasis ? (
                            <RetryButton peekId={peek.id} show={show} label="Atjaunot avotu ielasi" />
                          ) : (
                            <button type="button" className={v.soft} disabled={busy} onClick={() => void generate()}>
                              Ģenerēt
                            </button>
                          )}
                          <button type="button" className={v.soft} onClick={write}>
                            Rakstīt pašam
                          </button>
                        </span>
                      </div>
                    ) : (
                      <div className={v.grow} data-text={body}>
                        <textarea
                          ref={area}
                          value={body}
                          aria-label="Atbilde klientam"
                          onChange={(e) => {
                            caret.current = e.target.selectionStart;
                            setOwn({ text: e.target.value, source: "manual" }, SAVE_MS);
                          }}
                          onSelect={keepCaret}
                          onBlur={() => {
                            keepCaret();
                            void flush();
                          }}
                        />
                      </div>
                    )}
                    {p.csddFailed && !blocked && !removed ? (
                      <p className={v.issue} role="status">
                        <Dot tone="warn" />
                        Trūkst CSDD datu
                        <RetryButton peekId={peek.id} show={show} label="Atjaunot avotu ielasi" />
                      </p>
                    ) : null}
                    {issues.length ? (
                      <p className={v.issue} role="status">
                        <Dot tone="warn" />
                        Tekstā: {issues.map((k) => (k === "forbidden_word" ? `aizliegts vārds «${quickEvalForbiddenWords(body, approved).join("», «")}»` : QUICK_EVAL_COMMENT_ISSUE_LABEL[k])).join(", ")}
                      </p>
                    ) : null}
                    {body.trim().length > QUICK_EVAL_COMMENT_SOFT_MAX ? (
                      <p className={v.issue} data-qe="garums">
                        <Dot tone="warn" />
                        Garš teksts: {body.trim().length} zīmes, ieteicams līdz {QUICK_EVAL_COMMENT_SOFT_MAX}
                      </p>
                    ) : null}
                    <div className={v.tools}>
                      <div className={v.chips} role="group" aria-label="Teikumi">
                        {lib.topics.map((t) => (
                          <button key={t.id} type="button" className={v.soft} aria-expanded={topic === t.id} onClick={() => openTopic(t.id)}>
                            {t.title.replace("Oficiālā dīlera dati", "Dīlera dati")}
                          </button>
                        ))}
                      </div>
                      <AdminListingPeekPhotos compact peekId={peek.id} photos={p.more.photos} onOpen={() => setSheet("foto")} onCount={(n) => n !== p.more.photos.length && router.refresh()} />
                    </div>
                    {topic && sheet !== "teikumi" ? (
                      <div className={cx(v.inline, v.desk)}>
                        <SheetInline>{phrases(`inline-${topic}`)}</SheetInline>
                      </div>
                    ) : null}
                    <div className={v.send} data-ios-row="piedavajums">
                      <Segments label="Piedāvājums" value={offer} onChange={chooseOffer} items={p.offers.map((o) => ({ id: o.id, label: o.title, sub: o.price }))} />
                      <button type="button" className={cx(v.bt, v.p)} disabled={!canSend} onClick={() => setSheet("sutit")}>
                        Sūtīt
                      </button>
                    </div>
                  </section>
                )}
                <div className={v.low}>
                  <QuickEvalLowCard
                    id="problemas"
                    title={problemsTitle(p.more.problems)}
                    text
                    rows={p.more.problems?.lines.length ? p.more.problems.lines.slice(0, 4).map((l) => ({ k: QUICK_EVAL_PROBLEM_NODE_LABEL[l.node], v: l.text })) : [{ k: loading ? "Ielasa…" : "Nav ģenerēts", v: "" }]}
                    onOpen={() => setSheet("problemas")}
                  />
                  <QuickEvalLowCard
                    id="klients"
                    title="Klients"
                    rows={[
                      { k: "E-pasts", v: peek.email || "-" },
                      { k: "Tālrunis", v: peek.phone || "-" },
                      ...(p.more.client.heardAbout ? [{ k: "Uzzināja", v: p.more.client.heardAbout }] : []),
                    ]}
                    onOpen={() => setSheet("klients")}
                  />
                  <QuickEvalLowCard
                    id="avoti"
                    title="Avoti"
                    right={`${src.data.length} no ${src.data.length + src.empty.length}`}
                    rows={[
                      { k: "Ar datiem", v: String(src.data.length) },
                      // Ielasē avots bez datiem vēl nav «neatbild».
                      ...(loading ? [] : [{ k: "Nav atrasts", v: String(src.empty.length - failed.length) }]),
                      ...(loading ? [] : failed).slice(0, 2).map((x) => ({ k: x.title, v: "Neatbild", bad: true })),
                      ...(!loading && failed.length > 2 ? [{ k: "Vēl neatbild", v: String(failed.length - 2), bad: true }] : []),
                    ]}
                    onOpen={() => sub.open("avoti")}
                  />
                </div>
                <div className={v.seen}>
                  <QuickEvalVinSeen d={p.more} show={show} />
                </div>
              </div>
            </div>
          </div>
        </div>
      </Overview>

      <IosSub sub="avoti" lazy>
        <div data-ios-keep="">
          <TopRow back={p.car.title} onBack={sub.back} />
          <div className={s.subHead}>
            <h1>Avoti</h1>
          </div>
          <QuickEvalSources d={p.more} open={setSheet} onScan={() => sub.open("vinscan")} show={show} />
        </div>
      </IosSub>

      <IosSub sub="vinscan" lazy>
        <div data-ios-keep="">
          <TopRow back={p.car.title} onBack={sub.back} />
          <div className={s.subHead}>
            <h1>VIN SCAN</h1>
          </div>
        </div>
        <ScanView peekId={peek.id} vin={p.car.vin} scan={p.scan} hasListing={Boolean(peek.listingUrl)} show={show} />
      </IosSub>

      {/* Labā mala datorā: tās pašas ātrās pogas, kas līdz 30.12 (kopēt VIN un numuru, WhatsApp, sludinājums). */}
      <aside className={ADMIN_RAIL_ASIDE} aria-label="Ātrās darbības" data-qe="atras-pogas">
        <div className={ADMIN_RAIL_BOX}>
          {p.car.vin ? (
            <button type="button" className={ADMIN_RAIL_BTN} title={`Kopēt VIN ${p.car.vin}`} onClick={() => copyRail(p.car.vin)}>
              VIN
            </button>
          ) : null}
          {p.car.plate ? (
            <button type="button" className={ADMIN_RAIL_BTN} title={`Kopēt numuru ${p.car.plate}`} onClick={() => copyRail(p.car.plate)}>
              {p.car.plate}
            </button>
          ) : null}
          {peek.listingUrl ? (
            <a href={peek.listingUrl} target="_blank" rel="noopener noreferrer" className={ADMIN_RAIL_BTN} title={peek.listingUrl}>
              Sludinājums
            </a>
          ) : null}
          {digits ? (
            <a href={whatsAppChatUrl(digits)} target="_blank" rel="noopener noreferrer" className={ADMIN_RAIL_BTN}>
              WhatsApp
            </a>
          ) : null}
          <button type="button" className={ADMIN_RAIL_BTN} onClick={() => setSheet("foto")}>
            Foto {p.more.photos.length || ""}
          </button>
          <button type="button" className={ADMIN_RAIL_BTN} onClick={() => setSheet("vesture")}>
            Vēsture
          </button>
          <button type="button" className={ADMIN_RAIL_BTN} title="Pārvērst par pasūtījumu" onClick={() => setSheet("pasutijums")}>
            Pasūtījums
          </button>
          {peek.status === "rejected" || peek.status === "completed" ? (
            <button type="button" className={ADMIN_RAIL_BTN} onClick={() => void setStatus("in_progress", "Atjaunots")}>
              Atjaunot
            </button>
          ) : (
            <>
              <button type="button" className={ADMIN_RAIL_BTN} onClick={finish}>
                Pabeigt
              </button>
              <button type="button" className={ADMIN_RAIL_BTN} onClick={() => void setStatus("rejected", "Noraidīts")}>
                Noraidīt
              </button>
            </>
          )}
        </div>
      </aside>

      <QuickEvalSheets {...sheetProps} id={isMoreSheet(sheet) ? sheet : null} />
      <Sheet open={sheet === "vairak"} title="Vairāk" onClose={close}>
        <Grp>
          {p.car.vin ? <CopyRow label="VIN" value={p.car.vin} done={(t) => (close(), show(t))} /> : null}
          {p.car.plate ? <CopyRow label="numuru" value={p.car.plate} done={(t) => (close(), show(t))} /> : null}
          {peek.listingUrl ? <Row tt="Atvērt sludinājumu" chv href={peek.listingUrl} newTab data="sludinajums" /> : null}
          {digits ? <Row tt="Atvērt WhatsApp" chv href={whatsAppChatUrl(digits)} newTab data="whatsapp" /> : null}
        </Grp>
        <Grp>
          {done ? null : <Row tt="Signāli" val={`${signals.filter((x) => x.checked).length} no ${signals.length}`} chv onClick={() => setSheet("signali")} data="signali" />}
          {done ? null : <Row tt="Ģenerēt ar norādēm" chv disabled={busy || !peek.listingUrl || loading} onClick={() => setSheet("norades")} data="norades" />}
          <Row tt="Foto klientam" val={p.more.photos.length || undefined} chv onClick={() => setSheet("foto")} data="foto" />
          <Row tt="Auto dati" sb={p.more.ident.find((t) => t.label === "Dzinēja kods")?.value || undefined} chv onClick={() => setSheet("auto-dati")} data="auto-dati" />
          <Row tt="Pārvērst par pasūtījumu" chv onClick={() => setSheet("pasutijums")} data="pasutijums" />
          <Row tt="Vēsture" chv onClick={() => setSheet("vesture")} data="vesture" />
          {offerNow.reasons.length ? <Row tt={`Kāpēc ${offerNow.title}`} sb={offerNow.reasons.join(" · ")} data="kapec" /> : null}
          {done ? null : <Row tt="Sludinājums izņemts" ck={removed} onClick={() => void toggleRemoved()} data="iznemts" />}
        </Grp>
        {p.nav.prev || p.nav.next ? (
          <Grp>
            {p.nav.prev ? <Row tt="Iepriekšējais" val={p.nav.prev.title} chv href={evalHref(p.nav.prev.id)} data="ieprieksejais" /> : null}
            {p.nav.next ? <Row tt="Nākamais" val={p.nav.next.title} chv href={evalHref(p.nav.next.id)} data="nakamais" /> : null}
          </Grp>
        ) : null}
        <Grp>
          {peek.status !== "completed" ? (
            <Row
              tt="Pabeigt bez atbildes"
              chv
              onClick={finish}
              data="pabeigt"
            />
          ) : null}
          {peek.status !== "rejected" ? <Row tt="Noraidīt" onClick={() => void setStatus("rejected", "Noraidīts")} data="noraidit" /> : null}
          {peek.status === "rejected" || peek.status === "completed" ? <Row tt="Atjaunot" onClick={() => void setStatus("in_progress", "Atjaunots")} data="atjaunot" /> : null}
        </Grp>
      </Sheet>
      {sheet === "teikumi" ? phrases("lapa") : null}
      <Sheet open={sheet === "signali"} title="Signāli" onClose={close}>
        <Grp>
          {signals.map((sig) => {
            const r = quickEvalSignalRow(sig, { drops: p.drops, ltab: p.ltab, problems: p.more.problems?.lines ?? [] });
            return (
              <div key={sig.id} className={q.sig} data-qe-signal={sig.id}>
                <button type="button" role="checkbox" aria-checked={sig.checked} className={q.sigOn} onClick={() => toggleSignal(sig)}>
                  <span className={q.box} aria-hidden>
                    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M5 12.5l4.5 4.5L19 7.5" />
                    </svg>
                  </span>
                  <span className={sig.checked ? undefined : q.off}>{r.title}</span>
                </button>
                <button type="button" className={q.sigEdit} aria-label={`Labot signālu: ${r.title}`} onClick={() => setSheet(`signals:${sig.id}`)}>
                  {r.value}
                  <span className={s.chv} aria-hidden />
                </button>
              </div>
            );
          })}
          {signals.length ? null : <Row tt="Signālu nav" />}
        </Grp>
        <Grp>
          <Row tt="Pievienot signālu" onClick={() => setSheet("signals:")} data="pievienot-signalu" />
        </Grp>
      </Sheet>
      {sheet === "norades" ? (
        <QuickEvalNotes
          onClose={close}
          onGenerate={(notes, tier) => {
            close();
            replace(() => void generateWithNotes(notes, tier));
          }}
          onPlain={() => {
            close();
            replace(() => {
              setOwn(null);
              show("Teksts no signāliem", undo(own));
            });
          }}
        />
      ) : null}
      <Sheet open={sheet === "pabeigt"} title="Kāpēc bez atbildes" onClose={close}>
        <Grp>
          {LISTING_PEEK_CLOSED_REASONS.map((r) => (
            <Row key={r} tt={CLOSED_REASON_LABEL[r]} onClick={() => void setStatus("completed", "Pabeigts", r)} data={`pabeigt-${r}`} />
          ))}
        </Grp>
      </Sheet>
      <Sheet open={sheet === "nobraukums"} title="Nobraukums" onClose={close}>
        <Grp>
          {[...p.points].reverse().map((pt, i) => (
            <Row key={i} dot={p.drops.some((d) => same(d.from, pt) || same(d.to, pt)) ? "err" : "muted"} tt={`${kmNum(pt.km)} km`} sb={`${KIND[pt.kind]} · ${pt.source}`} val={lvDay(pt)} data="kv" />
          ))}
        </Grp>
      </Sheet>
      {sheet === "atgadinat" ? (
        <QuickEvalReminder
          peekId={peek.id}
          email={peek.email}
          smtpOk={p.smtpOk}
          onClose={close}
          onSent={() => {
            close();
            setReminded(true);
            show("Atgādinājums nosūtīts");
            router.refresh();
          }}
        />
      ) : null}
      {sheet === "sutit" ? (
        <QuickEvalSend
          peekId={peek.id}
          comment={full}
          offer={offer}
          email={peek.email}
          phone={peek.phone}
          smtpOk={p.smtpOk}
          onClose={close}
          onSent={(via) => {
            void flush();
            close();
            setAgain(false);
            setSentNow({ text: full, at: new Date().toISOString(), via });
            window.scrollTo(0, 0);
            show("Atbildēts");
            router.refresh();
          }}
        />
      ) : null}
      {signalId !== null ? (
        <SignalSheet
          sig={signals.find((x) => x.id === signalId) ?? null}
          onClose={() => setSheet("signali")}
          onSave={(title, text) => {
            const cur = signals.find((x) => x.id === signalId);
            saveSignals(
              !cur
                ? { ...signalsState, manual: [...signalsState.manual, { id: newManualSignalId(Date.now()), title, text, checked: true }] }
                : cur.source === "manual"
                  ? { ...signalsState, manual: signalsState.manual.map((m) => (m.id === cur.id ? { ...m, title, text } : m)) }
                  : { ...signalsState, overrides: { ...signalsState.overrides, [cur.id]: { ...signalsState.overrides[cur.id], title, text } } },
            );
            setSheet("signali");
          }}
          onReset={() => {
            const { [signalId]: cur, ...rest } = signalsState.overrides;
            saveSignals({ ...signalsState, overrides: typeof cur?.checked === "boolean" ? { ...rest, [signalId]: { checked: cur.checked } } : rest });
            setSheet("signali");
          }}
          onDelete={() => {
            saveSignals({ ...signalsState, manual: signalsState.manual.filter((m) => m.id !== signalId) });
            setSheet("signali");
          }}
        />
      ) : null}
      <Sheet
        open={Boolean(confirm)}
        title="Aizstāt tavu tekstu?"
        left="Atcelt"
        onClose={() => setConfirm(null)}
        footer={
          <Btn
            onClick={() => {
              const run = confirm;
              setConfirm(null);
              run?.();
            }}
          >
            Aizstāt
          </Btn>
        }
      >
        <div className={cx(s.quote, q.quote)}>{own?.text}</div>
      </Sheet>
      {toast.node}
    </>
  );
}

const MORE_SHEETS = new Set<string>(["auto-dati", "problemas", "klients", "foto", "pasutijums", "vesture", "automatika", "izsolu-foto", "tuksie"]);
const isMoreSheet = (id: SheetId | null): id is QuickEvalSheetId => Boolean(id && (MORE_SHEETS.has(id) || id.startsWith("avots:")));
/** Pēc servera pārlādes objekti ir citi, tāpēc salīdzina pēc vērtības. */
const same = (a: QuickEvalMileagePoint, b: QuickEvalMileagePoint) => a.t === b.t && a.km === b.km;

function CopyRow({ label, value, done }: { label: string; value: string; done: (text: string) => void }) {
  return <Row tt={`Kopēt ${label}`} val={value} data={`kopet-${label}`} onClick={() => void copyTextToClipboard(value).then((ok) => done(ok ? `Nokopēts ${value}` : "Neizdevās nokopēt"))} />;
}

/** Atkārto visu automātiku, kas pati ielasa avotus (un pēc tās - komentāru). */
function RetryButton({ peekId, show, label }: { peekId: string; show: (t: string) => void; label: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      className={v.soft}
      disabled={busy}
      data-ios-row="meginat"
      onClick={() => {
        setBusy(true);
        void postQuickEval(peekId, { action: "auto_retry" }).then((r) => {
          show(r ? "Ielasa datus" : "Neizdevās sākt. Mēģini vēlreiz.");
          // Automātika sākas fonā; pēc brīža statuss jau ir «ielasa», un lapa tālāk pārlādējas pati.
          window.setTimeout(() => {
            setBusy(false);
            router.refresh();
          }, 1500);
        });
      }}
    >
      {busy ? "Sāk…" : label}
    </button>
  );
}

function ScanView({ peekId, vin, scan, hasListing, show }: { peekId: string; vin: string; scan: QuickEvalPageProps["scan"]; hasListing: boolean; show: (t: string) => void }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <AdminVinScanV4
      vin={vin}
      title={scan.title}
      spec={scan.year}
      rows={scan.rows}
      busy={busy}
      scannedAt={scan.at}
      csdd={scan.csdd}
      csddNotLv={scan.csddNotLv}
      hasListing={hasListing}
      hideRecalls
      links={quickEvalNordicSearchLinks(vin)}
      onRetry={async () => {
        setBusy(true);
        const r = await postQuickEval(peekId, { action: "refresh", only: "vin_scan" });
        setBusy(false);
        if (r) router.refresh();
        else show("Neizdevās ielasīt. Mēģini vēlreiz.");
      }}
    />
  );
}

function SignalSheet({ sig, onSave, onReset, onDelete, onClose }: { sig: QuickEvalSignal | null; onSave: (title: string, text: string) => void; onReset: () => void; onDelete: () => void; onClose: () => void }) {
  const [title, setTitle] = useState(sig?.title ?? "");
  const [text, setText] = useState(sig?.text ?? "");
  return (
    <Sheet
      open
      title={sig ? "Signāls" : "Jauns signāls"}
      left="Atcelt"
      onClose={onClose}
      footer={
        <Btn disabled={!title.trim()} onClick={() => onSave(title.trim(), text.trim())}>
          Saglabāt
        </Btn>
      }
    >
      <Grp>
        <Field label="Nosaukums" value={title} onChange={setTitle} maxLength={160} />
        <label className={cx(q.area, q.line2)}>
          <span>Iekšēja piezīme</span>
          <textarea value={text} rows={3} maxLength={600} onChange={(e) => setText(e.target.value)} />
        </label>
      </Grp>
      {sig?.source === "manual" ? (
        <Grp>
          <Row tt="Dzēst" onClick={onDelete} data="dzest" />
        </Grp>
      ) : sig?.edited ? (
        <Grp>
          <Row tt="Atjaunot automātisko" onClick={onReset} data="atjaunot-signalu" />
        </Grp>
      ) : null}
    </Sheet>
  );
}
