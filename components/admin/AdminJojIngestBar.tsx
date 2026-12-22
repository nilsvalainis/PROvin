"use client";

import { ADMIN_SESSION_EXPIRED_TEXT } from "@/lib/admin-session-expired";
import { useEffect, useRef, useState } from "react";
import { runOrderTaskJob } from "@/lib/admin-bg-jobs-client";
import { JOJ_JOB_TYPE } from "@/lib/admin-bg-jobs-order-tasks";
import { normalizeVin } from "@/lib/order-field-validation";
import { emptyAsvJojIngest, type AsvBlockState, type AsvJojIngest, type AsvJojLotDomain } from "@/lib/asv-report";
import {
  asvBlockAfterJojIngest,
  formatJojAsvCostUsd,
  formatJojFetchedAtRiga,
  jojCacheHitLabel,
  jojCacheNoneConfirmMessage,
} from "@/lib/joj-asv-merge";

const inp =
  "min-w-0 w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] text-[var(--color-apple-text)] placeholder:text-slate-400 focus:border-[var(--color-provin-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--color-provin-accent)]/25";

function jojFetchErrorLv(code: string): string {
  switch (code) {
    case "invalid_vin":
      return "Nederīgs VIN.";
    case "missing_joj_credentials":
      return "Serverī nav JOJ_API_KEY.";
    case "unauthorized":
      return ADMIN_SESSION_EXPIRED_TEXT;
    default:
      return "JoJ API neatbildēja. Mēģini vēlreiz.";
  }
}

type JojTone = "ok" | "neutral" | "problem";

function jojIngestTone(ingest: AsvJojIngest | undefined): JojTone | null {
  if (!ingest?.lastFetchedVin) return null;
  if (ingest.status === "found") return "ok";
  if (ingest.status === "none") return "neutral";
  if (ingest.status === "skipped") return "problem";
  return "problem";
}

const STATUS_TEXT: Record<JojTone, string> = {
  ok: "text-emerald-700",
  neutral: "text-slate-600",
  problem: "text-rose-700",
};

const STATUS_DOT: Record<JojTone, string> = {
  ok: "bg-emerald-600",
  neutral: "bg-slate-400",
  problem: "bg-rose-600",
};

function jojStatusLabel(ingest: AsvJojIngest): string {
  if (ingest.status === "found") return ingest.summary || "Ir izsoles dati";
  if (ingest.status === "none") return ingest.summary || "Nav ierakstu";
  if (ingest.status === "skipped") return ingest.summary || "Nav konfigurēts";
  return ingest.summary || "Kļūda vai nezināms statuss";
}

type Props = {
  orderVin: string;
  listingUrl?: string;
  sessionId?: string;
  editable: boolean;
  value: AsvBlockState;
  onChange: (next: AsvBlockState) => void;
};

export function AdminJojIngestBar({
  orderVin,
  listingUrl = "",
  sessionId = "",
  editable,
  value,
  onChange,
}: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [vinOverride, setVinOverride] = useState("");
  const effectiveVin = normalizeVin(vinOverride || orderVin);
  const ingest = value.jojIngest;
  const estimatedCost = formatJojAsvCostUsd();
  const cachedForVin =
    Boolean(ingest?.lastFetchedVin) && normalizeVin(ingest?.lastFetchedVin ?? "") === effectiveVin;
  const cacheHoldsNone = cachedForVin && ingest?.fromCache === true && ingest.status === "none";
  const lot = ingest?.lot ?? "";
  const lotDomain: AsvJojLotDomain = ingest?.lotDomain === "iaai_com" ? "iaai_com" : "copart_com";
  const lotClean = lot.trim().replace(/[^\dA-Za-z-]/g, "").slice(0, 24);
  const knownLot = lotClean ? { lot: lotClean, domain: lotDomain } : undefined;
  const tone = jojIngestTone(ingest);
  const failedCount = (ingest?.failedPhotoGroups ?? []).reduce((n, g) => n + (g.urls?.length ?? 0), 0);

  const patchIngest = (partial: Partial<AsvJojIngest>) => {
    onChange({
      ...value,
      jojIngest: { ...(ingest ?? emptyAsvJojIngest()), ...partial },
    });
  };

  const applyJojBody = (
    body: {
      block?: AsvBlockState;
      jojIngest?: AsvJojIngest;
      storedPhotoGroups?: AsvBlockState["photoGroups"];
      failedPhotoGroups?: AsvJojIngest["failedPhotoGroups"];
    },
    prev: AsvBlockState,
  ) => {
    const next = asvBlockAfterJojIngest(prev, body);
    if (next) onChange(next);
  };

  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  /**
   * 02.12 (Nils): ielāde fonā serverī - drīkst pārslēgt lapu, serveris pats ieraksta ASV blokā.
   * `true` - apstrādāts (arī kļūda); `false` - fona darbi nav pieejami, jāiet vecais ceļš.
   */
  const runInBackground = async (input: Record<string, unknown>): Promise<boolean> => {
    if (!sessionId) return false;
    const bg = await runOrderTaskJob({ type: JOJ_JOB_TYPE, sessionId, input }, { isAlive: () => alive.current });
    if (bg === "unavailable") return false;
    if (!alive.current) return true;
    const job = bg.job;
    if (bg.existing || !job) {
      setError(null);
      return true;
    }
    if (job.status !== "done") {
      setError(job.uncertain ? "Nav zināms, vai JoJ ielāde notika - pārbaudi datus pirms jaunas ielādes." : job.error || jojFetchErrorLv("upstream_error"));
      return true;
    }
    const code = typeof job.result?.errorCode === "string" ? job.result.errorCode : "";
    const summary = typeof job.result?.summary === "string" ? job.result.summary : "";
    if (code === "missing_joj_credentials") setError(jojFetchErrorLv(code));
    else if (code) setError(summary || jojFetchErrorLv(code));
    else if (typeof job.result?.draftError === "string") setError(String(job.result.detail ?? jojFetchErrorLv("upstream_error")));
    return true;
  };

  const retryFailedPhotos = async () => {
    if (!editable || busy || failedCount === 0) return;
    setBusy(true);
    setError(null);
    try {
      if (
        await runInBackground({
          vin: effectiveVin,
          listingUrl,
          knownLot: knownLot ?? undefined,
          skipCache: false,
          retryPhotoGroups: ingest?.failedPhotoGroups ?? [],
        })
      ) {
        return;
      }
      const res = await fetch("/api/admin/sources/joj", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          vin: effectiveVin,
          sessionId: sessionId || undefined,
          listingUrl: listingUrl || undefined,
          knownLot: knownLot ?? undefined,
          block: value,
          retryPhotoGroups: ingest?.failedPhotoGroups ?? [],
        }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        error?: string;
        block?: AsvBlockState;
        jojIngest?: AsvJojIngest;
        storedPhotoGroups?: AsvBlockState["photoGroups"];
        failedPhotoGroups?: AsvJojIngest["failedPhotoGroups"];
        summary?: string;
      };
      if (!res.ok && !body.block) {
        setError(jojFetchErrorLv(body.error ?? "upstream_error"));
        return;
      }
      applyJojBody(body, value);
    } catch {
      setError(jojFetchErrorLv("upstream_error"));
    } finally {
      setBusy(false);
    }
  };

  const fetchData = async () => {
    if (!editable || busy) return;
    if (cacheHoldsNone) {
      const ok = window.confirm(
        jojCacheNoneConfirmMessage(ingest?.cachedAt || ingest?.fetchedAt || ""),
      );
      if (!ok) return;
    } else if (cachedForVin && ingest?.status === "found") {
      const ok = window.confirm(
        `Šim VIN jau ir ielādēti JoJ dati. Ielādēt no jauna? Tas atkārtoti iekasēs ${estimatedCost}.`,
      );
      if (!ok) return;
    }
    setBusy(true);
    setError(null);
    try {
      if (
        await runInBackground({
          vin: effectiveVin,
          listingUrl,
          knownLot: knownLot ?? undefined,
          skipCache: cacheHoldsNone || (cachedForVin && ingest?.status === "found"),
        })
      ) {
        return;
      }
      const res = await fetch("/api/admin/sources/joj", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          vin: effectiveVin,
          sessionId: sessionId || undefined,
          listingUrl: listingUrl || undefined,
          knownLot: knownLot ?? undefined,
          block: value,
          skipCache: cacheHoldsNone || (cachedForVin && ingest?.status === "found"),
        }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        error?: string;
        block?: AsvBlockState;
        jojIngest?: AsvJojIngest;
        storedPhotoGroups?: AsvBlockState["photoGroups"];
        failedPhotoGroups?: AsvJojIngest["failedPhotoGroups"];
        failedPhotoCount?: number;
        costUsd?: string;
        summary?: string;
      };
      if (body.error === "missing_joj_credentials") {
        setError(jojFetchErrorLv("missing_joj_credentials"));
        if (body.jojIngest) onChange({ ...value, jojIngest: body.jojIngest });
        return;
      }
      if (!res.ok && !body.block) {
        setError(jojFetchErrorLv(body.error ?? "upstream_error"));
        if (body.jojIngest) onChange({ ...value, jojIngest: body.jojIngest });
        return;
      }
      if (body.block) applyJojBody(body, value);
      if (body.error && res.status === 502) {
        setError(body.summary ? body.summary : jojFetchErrorLv("upstream_error"));
      }
    } catch {
      setError(jojFetchErrorLv("upstream_error"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mb-3 rounded-lg border border-slate-200/90 bg-slate-50/70 px-2 py-2">
      <p className="mb-1.5 text-[10px] font-medium uppercase tracking-wide text-slate-500">
        JoJ API (Copart / IAAI)
      </p>
      <p className="mb-2 text-[10px] leading-snug text-slate-500">
        Izsoļu lots, bojājumi, odometrs, cenas un foto. Apvienojas ar OneAuto VIN Audit tabulās zemāk.
        Cena par VIN meklēšanu: {estimatedCost} (ar kešu līdz 30 dienām).
      </p>
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex min-w-[140px] flex-1 flex-col gap-0.5">
          <span className="text-[9px] font-medium uppercase tracking-wide text-slate-500">VIN (ja cits)</span>
          <input
            type="text"
            className={inp}
            value={vinOverride}
            disabled={!editable || busy}
            placeholder={orderVin || "VIN no pasūtījuma"}
            onChange={(e) => setVinOverride(e.target.value)}
            data-provin-handoff-vin={effectiveVin || undefined}
            spellCheck={false}
            autoCapitalize="characters"
          />
        </label>
        <label className="flex min-w-[160px] flex-1 flex-col gap-0.5">
          <span className="text-[9px] font-medium uppercase tracking-wide text-slate-500">
            Lota nr. + Copart/IAAI
          </span>
          <span className="flex gap-1">
            <input
              type="text"
              className={inp}
              value={lot}
              disabled={!editable || busy}
              placeholder="Lota nr."
              onChange={(e) =>
                patchIngest({
                  lot: e.target.value,
                  lotDomain,
                })
              }
              spellCheck={false}
            />
            <select
              className={`${inp} w-[88px] shrink-0`}
              value={lotDomain}
              disabled={!editable || busy}
              onChange={(e) =>
                patchIngest({
                  lot,
                  lotDomain: e.target.value === "iaai_com" ? "iaai_com" : "copart_com",
                })
              }
            >
              <option value="copart_com">Copart</option>
              <option value="iaai_com">IAAI</option>
            </select>
          </span>
        </label>
        <button
          type="button"
          data-admin-paid="joj"
          className="admin-paid-load rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-[var(--color-apple-text)] disabled:opacity-50"
          disabled={!editable || busy || !effectiveVin}
          onClick={() => void fetchData()}
        >
          {busy ? "Ielādē…" : `Ielādēt ${estimatedCost}`}
        </button>
      </div>
      {ingest && tone ? (
        <p className={`mt-2 flex items-center gap-1.5 text-[11px] ${STATUS_TEXT[tone]}`}>
          <span className={`inline-block h-1.5 w-1.5 shrink-0 rounded-full ${STATUS_DOT[tone]}`} aria-hidden />
          <span>
            {jojStatusLabel(ingest)}
            {ingest.fromCache
              ? ` · ${jojCacheHitLabel(ingest.cachedAt || ingest.fetchedAt)}`
              : ingest.fetchedAt
                ? ` · ${formatJojFetchedAtRiga(ingest.fetchedAt)}`
                : ""}
            {ingest.fromCache ? " · 0,00 $" : ingest.lastCostUsd ? ` · ${ingest.lastCostUsd}` : ""}
          </span>
        </p>
      ) : null}
      {error ? <p className="mt-1.5 text-[10px] text-red-700">{error}</p> : null}
      {failedCount > 0 ? (
        <p className="mt-1.5 flex flex-wrap items-center gap-2 text-[10px] text-red-700">
          <span>
            {failedCount} foto neizdevās ielādēt.
          </span>
          <button
            type="button"
            className="rounded-md border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-semibold text-[var(--color-apple-text)] disabled:opacity-50"
            disabled={!editable || busy}
            onClick={() => void retryFailedPhotos()}
          >
            {busy ? "Atkārto…" : "Atkārtot"}
          </button>
        </p>
      ) : null}
    </div>
  );
}
