"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { CsddFormFields } from "@/lib/admin-source-blocks";
import type { EcsddRelaySession } from "@/lib/ecsdd-auto-types";
import {
  applyCsddPaidReportToForm,
  ecsddPaidErrorLv,
  isEcsddPlate,
  PAID_POLL_INTERVAL_MS,
    paidAutoCommandStale,
  paidAutoResendId,
  paidPendingExpired,
  paidPendingRemainingMs,
  paidPlateFallbackNoteLv,
  resolvePaidQueryCandidates,
  smsPlatformFromUserAgent,
} from "@/lib/ecsdd-paid-logic";
import { encodeQr, qrSvgPath } from "@/lib/qr-code";

const btn =
  "inline-flex h-7 items-center rounded-md border border-slate-300 bg-white px-2.5 text-[11px] font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50";

type Pending = { plate: string; fallbackFrom?: string; since: string; href: string; hrefOther: string; number: string; body: string; price?: string; autoSend?: boolean; autoSent?: boolean; autoSentAt?: string; resends?: number };

type Phase =
  | { kind: "idle" }
  | { kind: "busy" }
  | { kind: "login"; code?: string; startedAt: number }
  | { kind: "sms"; pending: Pending }
  | { kind: "done"; at: string }
  | { kind: "error"; message: string };

const LOGIN_WAIT_MS = 3 * 60_000;

type AutoInfo = {
  job: { state: string; label: string; plate: string; plateFallbackFrom?: string | null; appliedAt: string | null; manual?: boolean; rawText?: string; fields?: CsddFormFields } | null;
  dropbox: { state: "ok" | "error" | "pending"; path: string | null; error: string | null } | null;
};
const storeKey = (sessionId: string) => `provin:ecsdd-paid:${sessionId}`;

function readPending(sessionId: string): Pending | null {
  try {
    const raw = window.localStorage.getItem(storeKey(sessionId));
    if (!raw) return null;
    const p = JSON.parse(raw) as Pending;
    if (!p?.plate || !p.since || paidPendingExpired(p, Date.now())) return null;
    return p;
  } catch {
    return null;
  }
}

function writePending(sessionId: string, p: Pending | null) {
  try {
    if (p) window.localStorage.setItem(storeKey(sessionId), JSON.stringify(p));
    else window.localStorage.removeItem(storeKey(sessionId));
  } catch {
    /* privātais režīms - turpinām bez atmiņas */
  }
}

function QrSvg({ text, size }: { text: string; size: number }) {
  const qr = useMemo(() => {
    try {
      return qrSvgPath(encodeQr(text, { ecc: "M" }).modules);
    } catch {
      return null;
    }
  }, [text]);
  if (!qr) return null;
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${qr.viewBox} ${qr.viewBox}`}
      shapeRendering="crispEdges"
      role="img"
      aria-label="QR kods SMS"
      className="rounded-md border border-slate-200 bg-white"
    >
      <rect width={qr.viewBox} height={qr.viewBox} fill="#fff" />
      <path d={qr.d} fill="#0f172a" />
    </svg>
  );
}

/** Servera izziņas gaidīšana (pogas SMS). Kļūda nav kritiska - lapa aptauja pati. */
async function postAutoStatus(body: { sessionId: string; action: "watch" | "watch_done"; plate?: string }): Promise<void> {
  try {
    await fetch("/api/admin/ecsdd/paid/auto-status", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    /* lapa aptauja pati */
  }
}

function mmss(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

type Props = {
  sessionId: string;
  orderVin: string;
  value: CsddFormFields;
  disabled?: boolean;
  onChange: (next: CsddFormFields) => void;
};

/**
 * CSDD maksas izziņa (1,50 € ar SMS): relejs nolasa e.csdd "Sagatavot īsziņu" saiti; datorā liels QR (skenē ar iPhone),
 * telefonā poga atver Ziņas. SMS sūta un maksā Nils. Pēc tam ik 20 s (līdz 10 min) prasa apmaksāto izziņu un ievieto
 * CSDD blokā caur to pašu ceļu kā PDF (ar roku labotie lauki paliek).
 */
export function AdminCsddPaidReportButton({ sessionId, orderVin, value, disabled, onChange }: Props) {
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [now, setNow] = useState(() => Date.now());
  const [platform, setPlatform] = useState<"apple" | "other">("apple");
  const valueRef = useRef(value);
  valueRef.current = value;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const polling = useRef(false);
  const linkInFlight = useRef(false);
  const autoInFlight = useRef(false);
  const [autoState, setAutoState] = useState<"" | "busy" | "sent" | "error">("");

  // Automātiskā izziņa (pēc apmaksas) + pasūtījuma Dropbox mape.
  const [autoInfo, setAutoInfo] = useState<AutoInfo | null>(null);
  const autoAppliedRef = useRef(false);
  const loadAuto = useCallback(async () => {
    try {
      const res = await fetch(`/api/admin/ecsdd/paid/auto-status?sessionId=${encodeURIComponent(sessionId)}`, { cache: "no-store" });
      if (res.ok) setAutoInfo((await res.json()) as AutoInfo);
    } catch {
      /* nākamajā reizē */
    }
  }, [sessionId]);
  useEffect(() => {
    void loadAuto();
  }, [loadAuto]);
  const autoJobState = autoInfo?.job?.state;
  useEffect(() => {
    if (autoJobState !== "queued" && autoJobState !== "sms_sent") return;
    const t = setInterval(() => void loadAuto(), 20_000);
    return () => clearInterval(t);
  }, [autoJobState, loadAuto]);
  // Servera ielasīšana neizdevās (piem. melnraksts tikko mainīts): ievieto šeit, tas pats ceļš kā pogai.
  useEffect(() => {
    const job = autoInfo?.job;
    if (disabled || autoAppliedRef.current || !job?.rawText || !job.fields || job.appliedAt) return;
    autoAppliedRef.current = true;
    onChangeRef.current(applyCsddPaidReportToForm(valueRef.current, job.fields, job.rawText));
    void fetch("/api/admin/ecsdd/paid/auto-status", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId, action: "applied" }),
    }).then(() => loadAuto(), () => undefined);
  }, [autoInfo, disabled, sessionId, loadAuto]);
  const queryCandidates = resolvePaidQueryCandidates(value, orderVin);
  const query = queryCandidates[0] ?? null;
  // Atslēga (ne masīvs) - stabila `useCallback` atkarība.
  const queryFallbacksKey = queryCandidates.slice(1).join(",");
  // Saite jau parādīta (arī pēc lapas pārlādes), bet servera gaidīšanas darba nav (piem. ar roku izveidots pasūtījums) - izveido.
  const watchEnsured = useRef(false);
  useEffect(() => {
    if (!autoInfo || autoInfo.job || watchEnsured.current || disabled) return;
    const p = phase.kind === "sms" ? phase.pending : null;
    if (!p) return;
    watchEnsured.current = true;
    void postAutoStatus({ sessionId, action: "watch", plate: p.plate }).then(() => loadAuto());
  }, [autoInfo, phase, disabled, sessionId, loadAuto]);
  const [fetchState, setFetchState] = useState<"" | "busy" | "none" | "error">("");
  /** «Ielasīt izziņu»: SMS nosūtīta ar roku - izveido servera gaidīšanu un uzreiz pārbauda (bez e-pasta pogas). */
  const fetchReport = async () => {
    const plate = phase.kind === "sms" ? phase.pending.plate : isEcsddPlate(query) ? query : "";
    if (!plate || polling.current) return;
    polling.current = true;
    setFetchState("busy");
    try {
      await postAutoStatus({ sessionId, action: "watch", plate });
      const since = new Date(Date.now() - 30 * 60_000).toISOString();
      const res = await fetch("/api/admin/ecsdd/paid/report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plate, since }),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (data.status === "found" && typeof data.rawText === "string" && data.fields) {
        onChangeRef.current(applyCsddPaidReportToForm(valueRef.current, data.fields as CsddFormFields, data.rawText));
        writePending(sessionId, null);
        setPhase({ kind: "done", at: new Date().toISOString() });
        setFetchState("");
        void postAutoStatus({ sessionId, action: "watch_done" });
      } else if (data.status === "needs_login") {
        setFetchState("error");
        setPhase({ kind: "error", message: "e.csdd sesija beigusies - spied \"Pieslēgt e.csdd\"" });
      } else {
        setFetchState("none");
      }
    } catch {
      setFetchState("error");
    } finally {
      polling.current = false;
      void loadAuto();
    }
  };
  const fetchButton = (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        className={`${btn} max-md:h-11 max-md:justify-center max-md:text-[14px]`}
        disabled={disabled || fetchState === "busy" || !(phase.kind === "sms" || isEcsddPlate(query))}
        onClick={() => void fetchReport()}
        data-testid="csdd-paid-fetch"
      >
        {fetchState === "busy" ? "Meklē izziņu…" : "Ielasīt izziņu"}
      </button>
      {fetchState === "none" ? <span className="text-slate-600 dark:text-slate-300">Izziņas vēl nav. Serveris gaidīs 30 min un ielasīs pats.</span> : null}
      {fetchState === "error" ? <span className="text-slate-600 dark:text-slate-300">Neizdevās pārbaudīt. Mēģini vēlreiz.</span> : null}
    </div>
  );

  const [recheckState, setRecheckState] = useState<"" | "busy" | "error">("");
  const recheckAuto = async () => {
    setRecheckState("busy");
    try {
      const res = await fetch("/api/admin/ecsdd/paid/auto-status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId, action: "recheck" }),
      });
      setRecheckState(res.ok ? "" : "error");
    } catch {
      setRecheckState("error");
    } finally {
      void loadAuto();
    }
  };

  useEffect(() => {
    setPlatform(smsPlatformFromUserAgent(navigator.userAgent));
    const p = readPending(sessionId);
    if (p) setPhase({ kind: "sms", pending: p });
  }, [sessionId]);


  const requestLink = useCallback(
    async (login: boolean) => {
      if (!query) {
        setPhase({ kind: "error", message: ecsddPaidErrorLv("invalid_query") });
        return;
      }
      if (linkInFlight.current) return;
      linkInFlight.current = true;
      setPhase((p) => (p.kind === "login" ? p : { kind: "busy" }));
      try {
        const res = await fetch("/api/admin/ecsdd/paid/sms-link", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ query, login, fallbacks: queryFallbacksKey ? queryFallbacksKey.split(",") : [] }),
        });
        const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
        if (data.status === "ok" && typeof data.href === "string") {
          const usedQuery = typeof data.usedQuery === "string" && data.usedQuery ? data.usedQuery : query;
          const plate = typeof data.plate === "string" && isEcsddPlate(data.plate) ? data.plate : isEcsddPlate(usedQuery) ? usedQuery : "";
          if (!plate) {
            setPhase({ kind: "error", message: ecsddPaidErrorLv("not_found") });
            return;
          }
          const pending: Pending = {
            plate,
            ...(typeof data.fallbackFrom === "string" && data.fallbackFrom ? { fallbackFrom: data.fallbackFrom } : {}),
            since: new Date().toISOString(),
            href: data.href,
            hrefOther: typeof data.hrefOther === "string" ? data.hrefOther : data.href,
            number: typeof data.number === "string" ? data.number : "",
            body: typeof data.body === "string" ? data.body : "",
            price: typeof data.price === "string" ? data.price : undefined,
            autoSend: data.autoSend === true,
          };
          writePending(sessionId, pending);
          setPhase({ kind: "sms", pending });
          // Serveris gaida izziņu arī tad, ja šī lapa tiek aizvērta (SMS serveris nesūta).
          void postAutoStatus({ sessionId, action: "watch", plate }).then(() => loadAuto());
          return;
        }
        if (data.status === "needs_login") {
          const code = typeof data.verificationCode === "string" ? data.verificationCode : undefined;
          setPhase((p) => (p.kind === "login" ? { ...p, code: code ?? p.code } : { kind: "login", code, startedAt: Date.now() }));
          return;
        }
        setPhase({ kind: "error", message: ecsddPaidErrorLv(typeof data.code === "string" ? data.code : String(data.status ?? "")) });
      } catch {
        setPhase({ kind: "error", message: ecsddPaidErrorLv("unreachable") });
      } finally {
        linkInFlight.current = false;
      }
    },
    [query, queryFallbacksKey, sessionId, loadAuto],
  );

  // Smart-ID: gaida, kamēr releja sesija aktīva, tad vēlreiz prasa saiti (bez jauna Smart-ID).
  useEffect(() => {
    if (phase.kind !== "login") return;
    const t = setInterval(async () => {
      if (Date.now() - phase.startedAt > LOGIN_WAIT_MS) {
        setPhase({ kind: "error", message: "Smart-ID netika apstiprināts" });
        return;
      }
      try {
        const res = await fetch(`/api/admin/ecsdd?sessionId=${encodeURIComponent(sessionId)}`, { cache: "no-store" });
        const data = (await res.json()) as { session?: EcsddRelaySession | null };
        const s = data.session;
        if (s?.state === "awaiting_smartid" && s.verificationCode) setPhase((p) => (p.kind === "login" ? { ...p, code: s.verificationCode } : p));
        if (s?.state === "active") void requestLink(false);
        if (s && s.state !== "active" && s.lastError && Date.parse(s.updatedAt ?? "") > phase.startedAt && s.state !== "logging_in" && s.state !== "awaiting_smartid") {
          setPhase({ kind: "error", message: "Smart-ID netika apstiprināts" });
        }
      } catch {
        /* nākamajā reizē */
      }
    }, 4000);
    return () => clearInterval(t);
  }, [phase, sessionId, requestLink]);

  // Gaida apmaksāto izziņu.
  const pending = phase.kind === "sms" ? phase.pending : null;
  useEffect(() => {
    if (!pending) return;
    let stop = false;
    const tick = async () => {
      if (stop || polling.current) return;
      if (paidPendingExpired(pending, Date.now())) {
        writePending(sessionId, null);
        setPhase({ kind: "error", message: "Izziņa 30 min laikā neparādījās. Spied CSDD maksas izziņas pogu un sūti ar QR kodu." });
        void loadAuto();
        return;
      }
      polling.current = true;
      try {
        const res = await fetch("/api/admin/ecsdd/paid/report", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ plate: pending.plate, since: pending.since }),
        });
        const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
        if (stop) return;
        if (data.status === "found" && typeof data.rawText === "string" && data.fields) {
          onChangeRef.current(applyCsddPaidReportToForm(valueRef.current, data.fields as CsddFormFields, data.rawText));
          writePending(sessionId, null);
          setPhase({ kind: "done", at: new Date().toISOString() });
          void postAutoStatus({ sessionId, action: "watch_done" }).then(() => loadAuto());
        } else if (data.status === "needs_login") {
          writePending(sessionId, null);
          setPhase({ kind: "error", message: "e.csdd sesija beigusies - spied \"Pieslēgt e.csdd\"" });
        }
      } catch {
        /* nākamajā reizē */
      } finally {
        polling.current = false;
      }
    };
    const first = setTimeout(() => void tick(), 15_000);
    const t = setInterval(() => void tick(), PAID_POLL_INTERVAL_MS);
    const clock = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      stop = true;
      clearTimeout(first);
      clearInterval(t);
      clearInterval(clock);
    };
  }, [pending, sessionId, loadAuto]);

  /** "Sūtīt automātiski": e-pasts Nila iPhone Īsceļam (viens pieprasījums = viena SMS; dubultklikšķis bloķēts). */
  const autoSend = async () => {
    if (!pending || (pending.autoSent && !paidAutoCommandStale(pending, Date.now())) || autoInFlight.current) return;
    autoInFlight.current = true;
    setAutoState("busy");
    const resends = pending.autoSent ? (pending.resends ?? 0) + 1 : 0;
    try {
      const res = await fetch("/api/admin/ecsdd/paid/auto-send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: paidAutoResendId(pending.plate, pending.since, resends), number: pending.number, body: pending.body, plate: pending.plate }),
      });
      if (!res.ok) {
        setAutoState("error");
        return;
      }
      const sentAt = new Date().toISOString();
      const next = { ...pending, autoSent: true, autoSentAt: sentAt, resends };
      writePending(sessionId, next);
      setPhase({ kind: "sms", pending: next });
      setAutoState("sent");
      // Serveris gaida izziņu no jauna 30 min (komanda aizgāja tikko).
      void postAutoStatus({ sessionId, action: "watch", plate: pending.plate }).then(() => loadAuto());
    } catch {
      setAutoState("error");
    } finally {
      autoInFlight.current = false;
    }
  };

  const stale = pending ? paidAutoCommandStale(pending, now) : false;
  const autoButton = pending?.autoSend ? (
    <div className="flex flex-col gap-1.5">
      <button
        type="button"
        className={`${btn} max-md:h-11 max-md:justify-center max-md:text-[14px]`}
        disabled={disabled || (pending.autoSent && !stale) || autoState === "busy" || !pending.number || !pending.body}
        onClick={() => void autoSend()}
      >
        {autoState === "busy"
          ? "Sūta…"
          : stale
            ? "Sūtīt vēlreiz"
            : pending.autoSent || autoState === "sent"
              ? "Komanda nosūtīta uz telefonu"
              : "Sūtīt automātiski"}
      </button>
      {stale ? (
        <div
          className="rounded-md border border-slate-300 bg-slate-100 p-2 text-[12px] text-slate-800 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
          data-testid="csdd-paid-no-report"
        >
          Izziņa nav atnākusi - iespējams, SMS netika nosūtīta. Nosūti ar QR kodu.
        </div>
      ) : null}
    </div>
  ) : null;

  const cancel = () => {
    writePending(sessionId, null);
    setAutoState("");
    setPhase({ kind: "idle" });
  };

  const label = `CSDD maksas izziņa (${pending?.price || "1,50"} €)`;
  const busy = phase.kind === "busy" || phase.kind === "login";
  const fallbackNote = pending ? paidPlateFallbackNoteLv(pending.plate, pending.fallbackFrom) : "";

  const autoLine =
    autoInfo?.job || autoInfo?.dropbox ? (
      <div className="mt-1 flex flex-col gap-0.5" data-testid="csdd-paid-auto-status">
        {autoInfo.job ? (
          <span className={autoInfo.job.state === "error" || autoInfo.job.state === "needs_login" ? "text-red-700" : "text-slate-600"}>
            {autoInfo.job.manual ? "Izziņas gaidīšana" : "Automātiskā izziņa"}
            {autoInfo.job.plate ? ` (${autoInfo.job.plate})` : ""}: {autoInfo.job.label}
            {autoInfo.job.plateFallbackFrom ? (
              <span className="block text-slate-600" data-testid="csdd-paid-auto-fallback">
                {paidPlateFallbackNoteLv(autoInfo.job.plate, autoInfo.job.plateFallbackFrom)}
              </span>
            ) : null}
            {autoInfo.job.state === "awaiting_payment" || autoInfo.job.state === "needs_login" ? (
              <button type="button" className="ml-2 text-slate-500 underline max-md:min-h-11 disabled:opacity-50" disabled={recheckState === "busy"} onClick={() => void recheckAuto()}>
                {recheckState === "busy" ? "Pārbauda…" : recheckState === "error" ? "Neizdevās, pārbaudīt vēlreiz" : "Pārbaudīt vēlreiz"}
              </button>
            ) : null}
          </span>
        ) : null}
        {autoInfo.dropbox && autoInfo.dropbox.state !== "pending" ? (
          autoInfo.dropbox.state === "ok" && autoInfo.dropbox.path ? (
            <span className="break-all text-slate-500">Dropbox: {autoInfo.dropbox.path}</span>
          ) : (
            <span className="text-red-700">Dropbox mape nav izveidota{autoInfo.dropbox.error ? ` (${autoInfo.dropbox.error})` : ""}</span>
          )
        ) : null}
      </div>
    ) : null;

  return (
    <div className="mb-2 text-[11px] text-slate-700" data-testid="csdd-paid-report">
      {phase.kind !== "sms" ? (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <button type="button" className={btn} disabled={disabled || busy || !query} onClick={() => void requestLink(true)}>
            {phase.kind === "busy" ? "Gatavo SMS…" : label}
          </button>
          {phase.kind === "idle" || phase.kind === "error" ? fetchButton : null}
          {phase.kind === "login" ? (
            <span className="font-semibold text-slate-900">{phase.code ? `Smart-ID kods ${phase.code}` : "Apstiprini Smart-ID"}</span>
          ) : null}
          {phase.kind === "done" ? <span className="text-emerald-700">Izziņa ievietota</span> : null}
          {phase.kind === "error" ? <span className="text-red-700">{phase.message}</span> : null}
        </div>
      ) : (
        <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-2">
          {/* Dators: liels QR (skenē ar iPhone kameru); saite sekundāra. */}
          <div className="hidden items-start gap-3 md:flex">
            <QrSvg text={phase.pending.href} size={208} />
            <div className="flex min-w-0 flex-col gap-1.5 pt-1">
              <span className="text-[12px] font-semibold text-slate-900">{label}</span>
              {fallbackNote ? <span data-testid="csdd-paid-fallback">{fallbackNote}</span> : null}
              <span>Gaida apmaksu · {mmss(paidPendingRemainingMs(phase.pending, now))}</span>
              <div>{autoButton}</div>
              {fetchButton}
              {autoState === "error" ? <span className="text-red-700">Neizdevās nosūtīt</span> : null}
              <a className="text-slate-500 underline" onClick={() => void postAutoStatus({ sessionId, action: "watch", plate: phase.pending.plate })} href={platform === "apple" ? phase.pending.href : phase.pending.hrefOther}>
                Atvērt Ziņās
              </a>
              <button type="button" className="self-start text-slate-500 underline" onClick={cancel}>
                Pārtraukt
              </button>
            </div>
          </div>
          {/* Telefons: tikai poga, kas atver Ziņas. */}
          <div className="flex flex-col gap-1.5 md:hidden">
            <a
              onClick={() => void postAutoStatus({ sessionId, action: "watch", plate: phase.pending.plate })}
              className="inline-flex h-11 items-center justify-center rounded-md bg-emerald-700 px-3 text-[14px] font-semibold text-white"
              href={platform === "apple" ? phase.pending.href : phase.pending.hrefOther}
            >
              Atvērt Ziņas
            </a>
            {fallbackNote ? <span data-testid="csdd-paid-fallback-mobile">{fallbackNote}</span> : null}
            {autoButton}
            {fetchButton}
            <div className="flex items-center justify-between">
              <span>Gaida apmaksu · {mmss(paidPendingRemainingMs(phase.pending, now))}</span>
              <button type="button" className="inline-flex min-h-11 items-center px-2 text-slate-500 underline" onClick={cancel}>
                Pārtraukt
              </button>
            </div>
          </div>
        </div>
      )}
      {autoLine}
    </div>
  );
}
