"use client";

import { AdminVinPurchaseWarning, useAdminVinHandoff } from "@/components/admin/AdminVinHandoffContext";
import { paidConfirmText } from "@/lib/vin-purchase-check";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { AdminVendorArchivePhotosButton } from "@/components/admin/AdminVendorArchivePhotosButton";
import { AdminVendorReportSummary } from "@/components/admin/AdminVendorReportSummary";
import type { CopilotSourceKey } from "@/lib/admin-copilot-types";
import type { VendorAvotuBlockState, WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";
import { insertedArchivePhotoCount, vendorReportSummary } from "@/lib/vendor-report-warnings";
import {
  autodnaAutoCanApply,
  autodnaAwaitsHuman,
  autodnaAwaitsPhone,
  autodnaLoginMessage,
  autodnaPrecheckLine,
  autodnaStatusIsStuck,
  autodnaVinPageUrl,
  isLowCredits,
} from "@/lib/autodna-auto-logic";
import {
  isAutodnaAutoActive,
  type AutodnaAutoStatus,
  type AutodnaBalance,
  type AutodnaSessionState,
} from "@/lib/autodna-auto-types";
import { AUTODNA_PURCHASE_CONFIRM_LV } from "@/lib/autodna-background-purchase";
import { AUTODNA_PRECHECK_BLOCK_LV, autodnaPrecheckCountsLabel, type AutodnaPrecheckGuard } from "@/lib/autodna-purchase-guard";
import { isValidVin, normalizeVin } from "@/lib/order-field-validation";

const AUTODNA_PRECHECK_AUTO_RETRY_MS = 30_000;

const btn =
  "inline-flex h-7 items-center rounded-md border border-slate-300 bg-white px-2.5 text-[11px] font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50";

function fmtWhen(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("lv-LV", { timeZone: "Europe/Riga", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).format(d);
}

function creditsLabel(n: number): string {
  return n % 10 === 1 && n % 100 !== 11 ? `${n} kredīts` : `${n} kredīti`;
}

type Props = {
  sessionId: string;
  /** Šī avota bloks (brīdinājumu un foto kopsavilkumam pēc atskaites ievietošanas). */
  block?: VendorAvotuBlockState;
  disabled?: boolean;
  readOnly?: boolean;
  getSourceBlocks: () => WorkspaceSourceBlocks;
  applyPatchedBlocks: (patched: Partial<WorkspaceSourceBlocks>, changedKeys: CopilotSourceKey[]) => void;
  /** Priekšpārbaudes skaiti (arhīva foto / vēsture) «Signāliem» (Nils 01.12, A7). */
  onPrecheck?: (precheck: AutodnaPrecheckGuard | null, vin: string) => void;
};

/**
 * AutoDNA bloks: "Pirkt AutoDNA (fonā)" (apstiprinājuma dialogs, 1 kredīts), atlikums, stāvoklis, "Ielādēt nopirkto",
 * "Pieslēgt AutoDNA". Saņemto atskaiti vienreiz automātiski ievieto blokā (sapludina, ar roku labotu nepārraksta).
 * Ja relejs nav pieslēgts un pieprasījumu nav bijis, neko nerāda.
 */
export function AdminAutodnaAutoPanel({ sessionId, block, disabled, readOnly, getSourceBlocks, applyPatchedBlocks, onPrecheck }: Props) {
  const vin = normalizeVin(useAdminVinHandoff()?.vin ?? "");
  const [status, setStatus] = useState<AutodnaAutoStatus | null>(null);
  const [balance, setBalance] = useState<AutodnaBalance | null>(null);
  const [session, setSession] = useState<AutodnaSessionState>("unknown");
  const [relayConfigured, setRelayConfigured] = useState(false);
  const [purchaseLive, setPurchaseLive] = useState(false);
  const [precheck, setPrecheck] = useState<AutodnaPrecheckGuard | null>(null);
  const [precheckBusy, setPrecheckBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [photosBusy, setPhotosBusy] = useState(false);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [autoRetry, setAutoRetry] = useState(false);
  const inFlight = useRef(false);
  const appliedFor = useRef("");
  const onPrecheckRef = useRef(onPrecheck);
  onPrecheckRef.current = onPrecheck;
  useEffect(() => {
    onPrecheckRef.current?.(precheck, vin);
  }, [precheck, vin]);

  const load = useCallback(
    async (refresh = false, livePrecheck = false) => {
      try {
        const q = new URLSearchParams({ sessionId });
        if (refresh) q.set("refresh", "1");
        if (isValidVin(vin)) q.set("vin", vin);
        if (livePrecheck && isValidVin(vin)) q.set("precheck", "live");
        const res = await fetch(`/api/admin/autodna/fona?${q.toString()}`, { cache: "no-store" });
        if (!res.ok) return null;
        const data = (await res.json()) as {
          status: AutodnaAutoStatus | null;
          balance: AutodnaBalance | null;
          session: AutodnaSessionState;
          relayConfigured: boolean;
          purchaseLive?: boolean;
          precheck?: AutodnaPrecheckGuard | null;
        };
        setStatus(data.status);
        setBalance(data.balance);
        setSession(data.session);
        setRelayConfigured(data.relayConfigured);
        setPurchaseLive(data.purchaseLive === true);
        if (data.precheck !== undefined) setPrecheck(data.precheck ?? null);
        return data;
      } catch {
        /* nākamajā reizē */
        return null;
      }
    },
    [sessionId, vin],
  );

  // Priekšpārbaude «pending» / nav pieejama: vienreiz automātiski mēģina vēlreiz pēc ~30 s (Nilam nav jāatver saite).
  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    setAutoRetry(false);
    void (async () => {
      const first = await load(false, true);
      if (cancelled || !first || first.relayConfigured !== true || !isValidVin(vin)) return;
      if (first.precheck?.code !== "precheck_unavailable") return;
      setAutoRetry(true);
      timer = setTimeout(async () => {
        if (cancelled) return;
        await load(false, true);
        if (!cancelled) setAutoRetry(false);
      }, AUTODNA_PRECHECK_AUTO_RETRY_MS);
    })();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [load, vin]);

  const recheck = async () => {
    setPrecheckBusy(true);
    await load(false, true);
    setPrecheckBusy(false);
  };

  const active = isAutodnaAutoActive(status);
  const stale = active && status != null && autodnaStatusIsStuck(status, Date.now());
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => void load(), 5000);
    return () => clearInterval(t);
  }, [active, load]);

  const apply = useCallback(async () => {
    setBusy(true);
    setApplying(true);
    setError("");
    try {
      const res = await fetch("/api/admin/autodna/fona/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId, sourceBlocks: getSourceBlocks() }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        patchedSourceBlocks?: Partial<WorkspaceSourceBlocks>;
        changedKeys?: CopilotSourceKey[];
        status?: AutodnaAutoStatus | null;
      };
      if (!res.ok || !data.ok || !data.patchedSourceBlocks) {
        setError("Neizdevās ievietot AutoDNA atskaiti - augšupielādē PDF ar roku");
        return;
      }
      applyPatchedBlocks(data.patchedSourceBlocks, data.changedKeys ?? []);
      if (data.status) setStatus(data.status);
    } catch {
      setError("Neizdevās ievietot AutoDNA atskaiti");
    } finally {
      setBusy(false);
      setApplying(false);
    }
  }, [applyPatchedBlocks, getSourceBlocks, sessionId]);

  useEffect(() => {
    if (readOnly || disabled || !autodnaAutoCanApply(status)) return;
    const key = `${status?.jobId ?? ""}:${status?.readyAt ?? ""}`;
    if (appliedFor.current === key) return;
    appliedFor.current = key;
    void apply();
  }, [status, readOnly, disabled, apply]);

  const post = async (body: Record<string, unknown>, failMsg: string) => {
    if (inFlight.current) return null;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/admin/autodna/fona", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json()) as {
        status?: AutodnaAutoStatus;
        session?: AutodnaSessionState;
        ok?: boolean;
        error?: string;
        message?: string;
        precheck?: AutodnaPrecheckGuard;
      };
      if (data.status) setStatus(data.status);
      if (data.session) setSession(data.session);
      if (data.precheck) setPrecheck(data.precheck);
      // Pieslēgšana (login) pati atgriež iemeslu (busy = 409); citām darbībām 409 = priekšpārbaudes teksts.
      if (!res.ok && body.action !== "login") setError(res.status === 409 && data.message ? data.message : failMsg);
      return data;
    } catch {
      setError(failMsg);
      return null;
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  const purchaseWarning = useAdminVinHandoff()?.purchaseWarning ?? "";
  const buy = async () => {
    if (!isValidVin(vin) || inFlight.current || precheck?.allowed !== true) return;
    if (!window.confirm(paidConfirmText(AUTODNA_PURCHASE_CONFIRM_LV, purchaseWarning))) return;
    const requestId = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}`;
    await post({ action: "purchase", sessionId, vin, confirm: true, requestId }, "AutoDNA pirkumu neizdevās sākt");
  };

  const fetchExisting = () => post({ action: "report", sessionId, vin }, "Neizdevās pieprasīt nopirkto atskaiti");

  const connect = async () => {
    setNote("");
    const data = await post({ action: "login" }, "Relejs nav sasniedzams - mēģini pēc brīža");
    if (!data) return;
    const msg = autodnaLoginMessage(data as { ok?: boolean; session?: string; error?: string; code?: string });
    if (msg.isError) setError(msg.text);
    else {
      setError("");
      setNote(msg.text);
    }
    void load(true);
  };

  const baseSummary = useMemo(
    () => (block ? vendorReportSummary({ source: "autodna", block, precheckPhotos: precheck?.photos ?? null }) : null),
    [block, precheck?.photos],
  );
  // Foto skaits katrā renderī (ievietošana / «Ielādēt arhīva foto» maina citus blokus).
  const summary = baseSummary
    ? { ...baseSummary, photos: { ...baseSummary.photos, inserted: insertedArchivePhotoCount(getSourceBlocks(), "autodna") } }
    : null;
  const showSummary = Boolean(summary?.hasReport);
  const summaryNode = showSummary && summary ? <AdminVendorReportSummary summary={summary} photosLoading={applying || photosBusy} /> : null;

  if (!status && !relayConfigured) {
    return summaryNode ? (
      <div className="mb-2 rounded-lg border border-slate-200 bg-slate-50/70 px-2 py-1.5 text-[11px] text-slate-700">
        <span className="font-semibold">AutoDNA</span>
        {summaryNode}
      </div>
    ) : null;
  }

  const credits = balance?.credits;
  const low = isLowCredits(credits);
  const ready = status?.state === "ready";
  const when = fmtWhen(status?.readyAt ?? status?.updatedAt);
  const canBuy = relayConfigured && purchaseLive && isValidVin(vin) && (!active || stale) && !(ready && status?.vin === vin);
  const awaitsHuman = autodnaAwaitsHuman(status);
  const awaitsPhone = autodnaAwaitsPhone(status) && !stale;
  const phoneCounts = awaitsPhone ? autodnaPrecheckLine(status?.precheck) : null;
  const humanHref = `/admin/autodna/cilveks?ref=${encodeURIComponent(sessionId)}`;
  const turnstile =
    status?.state === "error" && (status.code === "turnstile" || status.code === "precheck_unavailable") && isValidVin(status.vin ?? vin);
  // Nila likums 25.11: pirkt drīkst tikai, ja priekšpārbaude rāda >0 arhīva foto vai vēstures ierakstu.
  const precheckOk = precheck?.allowed === true;
  const precheckBlock = precheck && !precheck.allowed ? AUTODNA_PRECHECK_BLOCK_LV[precheck.code ?? "precheck_unavailable"] : "Priekšpārbaude nav pieejama";
  const precheckUnavailable = !precheck || precheck.code === "precheck_unavailable";

  return (
    <div className="mb-2 rounded-lg border border-slate-200 bg-slate-50/70 px-2 py-1.5 text-[11px] text-slate-700">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="font-semibold">AutoDNA fonā</span>
        {typeof credits === "number" ? (
          <span className={low ? "font-semibold text-red-600" : "text-slate-600"} title={balance?.checkedAt ? `Pārbaudīts ${fmtWhen(balance.checkedAt)}` : undefined}>
            Atlikums: {creditsLabel(credits)}
          </span>
        ) : relayConfigured ? (
          <span className="text-red-600">Atlikums: nav datu</span>
        ) : null}
        {status ? <span>· {status.message ?? ""}</span> : null}
        {when && status ? <span className="text-slate-500">· {when}</span> : null}
      </div>
      {phoneCounts ? <p className="mt-1 text-slate-600">{phoneCounts}</p> : null}
      {status?.pdf ? (
        <p className="mt-1 flex items-center gap-1.5">
          <a
            href={`/api/admin/autodna/fona/pdf?sessionId=${encodeURIComponent(sessionId)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-6 items-center rounded border border-slate-300 bg-white px-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-700 hover:bg-slate-50"
            title={status.pdf.dropboxPath ?? status.pdf.name}
          >
            PDF
          </a>
          <span className="truncate text-slate-600">{status.pdf.name}</span>
          {status.appliedAt ? <span className="text-slate-500">· ievietots blokā</span> : null}
        </p>
      ) : null}
      {canBuy ? (
        <p className="mt-1">
          {precheck && (precheck.photos != null || precheck.history != null) ? (
            <span className={precheckOk ? "text-slate-600" : "text-red-600"}>{autodnaPrecheckCountsLabel(precheck)}</span>
          ) : null}
          {!precheckOk && autoRetry && precheckUnavailable ? (
            <span className="text-slate-600">Pārbauda vēlreiz…</span>
          ) : null}
          {!precheckOk && !(autoRetry && precheckUnavailable) ? <span className="text-red-600">{precheck && (precheck.photos != null || precheck.history != null) ? " · " : ""}{precheckBlock}</span> : null}
        </p>
      ) : null}
      {summaryNode}
      {error ? <p className="mt-1 text-red-700">{error}</p> : null}
      {!error && note ? (
        <p className="mt-1 inline-flex items-center gap-1.5 rounded bg-emerald-50 px-1.5 py-0.5 text-slate-700">
          <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-500" />
          {note}
        </p>
      ) : null}
      {canBuy ? <AdminVinPurchaseWarning /> : null}
      {!readOnly ? (
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {awaitsPhone ? (
            <a className={btn} href={humanHref}>
              Pabeigt pirkumu telefonā
            </a>
          ) : null}
          {awaitsHuman ? (
            <a className={btn} href={humanHref}>
              Ielikt ķeksi
            </a>
          ) : null}
          {turnstile || (canBuy && precheckUnavailable) ? (
            <a className={btn} href={autodnaVinPageUrl(status?.vin ?? vin)} target="_blank" rel="noopener noreferrer">
              Atvērt AutoDNA
            </a>
          ) : null}
          {canBuy ? (
            <button type="button" className={btn} disabled={disabled || busy || !precheckOk} onClick={() => void buy()}>
              Pirkt AutoDNA (fonā)
            </button>
          ) : null}
          {canBuy && precheckUnavailable ? (
            <button type="button" className={btn} disabled={precheckBusy} onClick={() => void recheck()}>
              Pārbaudīt vēlreiz
            </button>
          ) : null}
          {relayConfigured && isValidVin(vin) && (!active || stale) ? (
            <button type="button" className={btn} disabled={disabled || busy} onClick={() => void fetchExisting()}>
              Ielādēt nopirkto
            </button>
          ) : null}
          {ready && status?.pdf && status.appliedAt ? (
            <button type="button" className={btn} disabled={disabled || busy} onClick={() => void apply()}>
              Ievietot vēlreiz
            </button>
          ) : null}
          {ready && status?.pdf && status.appliedAt ? (
            <AdminVendorArchivePhotosButton
              sessionId={sessionId}
              source="autodna"
              disabled={disabled || busy}
              onBusyChange={setPhotosBusy}
              getSourceBlocks={getSourceBlocks}
              applyPatchedBlocks={applyPatchedBlocks}
            />
          ) : null}
          {relayConfigured ? (
            <a className={btn} href={humanHref}>
              AutoDNA skats
            </a>
          ) : null}
          {relayConfigured && session !== "active" ? (
            <button type="button" className={btn} disabled={busy} onClick={() => void connect()}>
              Pieslēgt AutoDNA
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
