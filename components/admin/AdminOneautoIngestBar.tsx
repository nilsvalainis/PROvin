"use client";

import { AdminVinPurchaseWarning, useAdminVinHandoff } from "@/components/admin/AdminVinHandoffContext";
import { paidConfirmText } from "@/lib/vin-purchase-check";
import { ADMIN_SESSION_EXPIRED_TEXT } from "@/lib/admin-session-expired";
import { formatRigaIsoShort } from "@/lib/riga-datetime";
import { useEffect, useMemo, useRef, useState } from "react";
import { startSourceIngestJob, waitForBgJob } from "@/lib/admin-bg-jobs-client";
import { useActiveBgJob } from "@/components/admin/useActiveBgJob";
import { ONEAUTO_INGEST_JOB_TYPE } from "@/lib/admin-bg-jobs-source-ingest";
import { bgSourceJobErrorText } from "@/lib/admin-bg-jobs-view";
import { oneautoIngestOutcome, type OneautoIngestResponseBody } from "@/lib/oneauto-ingest-apply";
import { normalizeVin } from "@/lib/order-field-validation";
import {
  ONEAUTO_PRODUCTS,
  formatOneautoCostEur,
  oneautoChargedCostCents,
  oneautoProductStatusLabel,
  oneautoProductsCostCents,
  oneautoResultIsPending,
  oneautoResultTone,
  oneautoResultIsEmptyNoCharge,
  oneautoSelectedHaveError,
  oneautoServiceHistoryIsEmpty,
  type OneautoDisplaySections,
  type OneautoProductId,
} from "@/lib/oneauto-catalog";
import { ONEAUTO_REGION_BLOCKED_ERROR, ONEAUTO_REGION_BLOCKED_LABEL } from "@/lib/oneauto-region";
import {
  emptyOneautoIngest,
  oneautoIngestHasMeta,
  type AutoRecordsOneautoIngest,
} from "@/lib/oneauto-to-auto-records";

const inp =
  "min-w-0 w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] text-[var(--color-apple-text)] placeholder:text-slate-400 focus:border-[var(--color-provin-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--color-provin-accent)]/25";

function oneautoFetchErrorLv(code: string): string {
  switch (code) {
    case "insufficient_balance":
      return "Nepietiekams OneAutoAPI konta atlikums.";
    case "invalid_vin":
      return "Nederīgs VIN.";
    case "missing_oneauto_credentials":
      return "Serverī nav ONEAUTO_API_KEY.";
    case "no_products_selected":
      return "Atzīmē vismaz vienu produktu.";
    case "unauthorized":
      return ADMIN_SESSION_EXPIRED_TEXT;
    case "pending":
      return "OEM vēl apstrādā pieprasījumu. Pagaidi un spied Ielādēt datus vēlreiz. Atkārtota pārbaude parasti neiekasē jaunu maksu.";
    case "no_data":
      return "OEM atbilde: šim VIN nav datu. Maksa nav iekasēta.";
    case "api_unavailable":
      return "Šis OneAuto produkts šobrīd nav pieejams. Raksti help@oneautoapi.com.";
    case ONEAUTO_REGION_BLOCKED_ERROR:
      return `${ONEAUTO_REGION_BLOCKED_LABEL}.`;
    case "upstream_error":
    case "upstream_down":
      return "OneAuto serveris īslaicīgi nepieejams (503) - atkārtosim automātiski.";
    default:
      return "OneAutoAPI neatbildēja. Mēģini vēlreiz.";
  }
}

const STATUS_TEXT: Record<ReturnType<typeof oneautoResultTone>, string> = {
  ok: "text-emerald-700",
  pending: "text-amber-700",
  problem: "text-rose-700",
};

const STATUS_DOT: Record<ReturnType<typeof oneautoResultTone>, string> = {
  ok: "bg-emerald-600",
  pending: "bg-amber-500",
  problem: "bg-rose-600",
};

type Props = {
  ingest: AutoRecordsOneautoIngest;
  orderVin: string;
  sessionId?: string;
  /** OneAuto licences 9. p.: RU/BY klients - neviens OneAuto produkts netiek izsaukts. */
  regionBlocked?: "RU" | "BY" | null;
  editable: boolean;
  hasMappedData: boolean;
  onIngestChange: (next: AutoRecordsOneautoIngest) => void;
  onFetched: (ingest: AutoRecordsOneautoIngest, display: OneautoDisplaySections) => void;
  /** 03.12: tukšos transporta laukus un komplektāciju aizpilda no jau ielādētā (bez jauna pieprasījuma). */
  onFillFromSaved?: () => void;
};

export function AdminOneautoIngestBar({
  ingest,
  orderVin,
  sessionId = "",
  regionBlocked = null,
  editable: editableProp,
  hasMappedData,
  onIngestChange,
  onFetched,
  onFillFromSaved,
}: Props) {
  const purchaseWarning = useAdminVinHandoff()?.purchaseWarning ?? "";
  const editable = editableProp && !regionBlocked;
  const [ownBusy, setBusy] = useState(false);
  /** 03.12: šī avota fona darbs jau notiek (sākts pirms sadaļas maiņas / pārlādes) - josla rāda «notiek». */
  const resumedJob = useActiveBgJob(sessionId, ONEAUTO_INGEST_JOB_TYPE, { onFinished: (job) => setError(bgSourceJobErrorText(job, oneautoFetchErrorLv)) });
  const busy = ownBusy || resumedJob != null;
  /** Dubultklikšķa aizsardzība: state atjaunojas tikai pēc renderēšanas, ref - uzreiz. */
  const inFlight = useRef(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const [error, setError] = useState<string | null>(null);
  const value = ingest.lastFetchedVin || ingest.selectedProducts.length ? ingest : emptyOneautoIngest();
  const effectiveVin = normalizeVin(value.vinOverride || orderVin);
  const estimatedCost = formatOneautoCostEur(oneautoProductsCostCents(value.selectedProducts));
  const chargedCost = formatOneautoCostEur(
    oneautoChargedCostCents(value.selectedProducts, value.results),
  );
  const selectedSet = useMemo(() => new Set(value.selectedProducts), [value.selectedProducts]);
  const cachedForVin =
    Boolean(value.lastFetchedVin) && normalizeVin(value.lastFetchedVin) === effectiveVin;
  const historyResult = value.results.oe_service_history;
  const historyPending = Boolean(historyResult && oneautoResultIsPending(historyResult));
  const historyEmpty = Boolean(
    historyResult && oneautoServiceHistoryIsEmpty(historyResult.payload),
  );
  /** 03.12: «nav datu» (204/206) nav kļūda - sarkanais brīdinājums tikai īstām kļūdām. */
  const selectedHaveProblem = oneautoSelectedHaveError(value.selectedProducts, value.results);

  const toggleProduct = (id: OneautoProductId, checked: boolean) => {
    const next = checked
      ? [...ONEAUTO_PRODUCTS.map((p) => p.id).filter((pid) => pid === id || selectedSet.has(pid))]
      : value.selectedProducts.filter((pid) => pid !== id);
    onIngestChange({ ...value, selectedProducts: next });
  };

  /**
   * Nila lēmums 20.11: poga vienmēr ielasa uzreiz no OneAuto (bez «jau ielādēts» bloķēšanas).
   * Dubultklikšķa aizsardzība: viena poga = viens pieprasījums.
   */
  const fetchData = async (): Promise<void> => {
    if (!editable || busy || inFlight.current) return;
    if (value.selectedProducts.length === 0) {
      setError(oneautoFetchErrorLv("no_products_selected"));
      return;
    }
    // Bez pretrunas ielasa uzreiz (Nils 20.11); VIN pretrunas gadījumā - viens apstiprinājums pirms maksas.
    const warning = effectiveVin === normalizeVin(orderVin) ? purchaseWarning : "";
    if (warning && !window.confirm(paidConfirmText(`Ielādēt no OneAuto (${estimatedCost})?`, warning))) return;
    const productsToFetch = [...value.selectedProducts];
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      // 02.12: fonā serverī - admins drīkst pārslēgt lapu; serveris pats ieraksta pasūtījumā.
      if (sessionId) {
        const started = await startSourceIngestJob({
          type: ONEAUTO_INGEST_JOB_TYPE,
          sessionId,
          input: { vin: effectiveVin, products: productsToFetch, vinOverride: value.vinOverride },
          allowRepeat: false,
        });
        if (started === "stopped") return;
        if (started) {
          const job = await waitForBgJob({ sessionId, id: started.job.id }, { isAlive: () => alive.current });
          if (!job) return;
          setError(bgSourceJobErrorText(job, oneautoFetchErrorLv));
          return;
        }
      }
      const res = await fetch("/api/admin/sources/oneautoapi", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          vin: effectiveVin,
          products: productsToFetch,
          ...(sessionId ? { sessionId } : {}),
        }),
      });
      const body = (await res.json().catch(() => ({}))) as OneautoIngestResponseBody;
      const outcome = oneautoIngestOutcome({
        value,
        status: res.status,
        body,
        effectiveVin,
        nowIso: new Date().toISOString(),
      });
      setError(outcome.errorCode ? oneautoFetchErrorLv(outcome.errorCode) : null);
      if (outcome.apply) onFetched(outcome.ingest, outcome.display);
    } catch (e) {
      setError(oneautoFetchErrorLv(e instanceof Error ? e.message : "upstream_error"));
    } finally {
      setBusy(false);
      inFlight.current = false;
    }
  };

  return (
    <section className="mb-3 rounded-lg border border-slate-200/90 bg-slate-50/70 px-2 py-2">
      <p className="mb-1.5 text-[10px] font-medium uppercase tracking-wide text-slate-500">
        OneAuto API
      </p>
      {regionBlocked ? (
        <p className="mb-2 rounded-md border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-medium text-rose-800">
          {ONEAUTO_REGION_BLOCKED_LABEL}
        </p>
      ) : null}
      <label className="mb-2 block">
        <span className="mb-0.5 block text-[10px] font-medium uppercase tracking-wide text-slate-500">
          VIN
        </span>
        <input
          className={inp}
          value={value.vinOverride || orderVin}
          disabled={!editable}
          data-provin-handoff-vin={effectiveVin || undefined}
          spellCheck={false}
          autoCapitalize="characters"
          onChange={(e) => onIngestChange({ ...value, vinOverride: e.target.value.toUpperCase() })}
          aria-label="OneAuto VIN"
        />
      </label>
      <fieldset className="grid grid-cols-1 gap-x-4 gap-y-1.5 md:grid-cols-2">
        <legend className="sr-only">OneAuto produkti</legend>
        {ONEAUTO_PRODUCTS.map((p) => {
          const result = value.results[p.id];
          const empty = Boolean(result && oneautoResultIsEmptyNoCharge(result));
          const tone = result ? oneautoResultTone(result) : null;
          const detail =
            result && tone === "problem" && !empty
              ? [result.httpStatus ? `HTTP ${result.httpStatus}` : "", result.message ?? ""]
                  .filter(Boolean)
                  .join(" · ")
              : "";
          return (
            <label
              key={p.id}
              className="flex items-start gap-2 text-[11px] text-[var(--color-apple-text)] max-md:min-h-[44px] max-md:items-center"
            >
              <input
                type="checkbox"
                className="mt-0.5"
                checked={selectedSet.has(p.id)}
                disabled={!editable || busy}
                onChange={(e) => toggleProduct(p.id, e.target.checked)}
              />
              <span className="min-w-0">
                <span className="font-medium">
                  {p.label} ({formatOneautoCostEur(p.priceCents)})
                </span>
                {p.hint ? (
                  <span className="ml-1 text-[var(--color-provin-muted)]">- {p.hint}</span>
                ) : null}
                {result && tone ? (
                  <span className={`ml-1 inline-flex items-center gap-1 ${empty ? "text-slate-500" : STATUS_TEXT[tone]}`}>
                    <span
                      className={`inline-block h-1.5 w-1.5 shrink-0 rounded-full ${empty ? "bg-slate-400" : STATUS_DOT[tone]}`}
                      aria-hidden
                    />
                    {oneautoProductStatusLabel(result)}
                  </span>
                ) : null}
                {detail ? (
                  <span className="ml-1 text-[10px] leading-snug text-rose-700">{detail}</span>
                ) : null}
              </span>
            </label>
          );
        })}
      </fieldset>
      <AdminVinPurchaseWarning />
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-slate-200/80 pt-2">
        <p className="text-[11px] font-medium text-[var(--color-apple-text)]">
          Paredzamās izmaksas: {estimatedCost}
        </p>
        {error ? <p className="min-w-0 flex-1 text-[11px] text-rose-700">{error}</p> : <span className="flex-1" />}
        {onFillFromSaved ? (
          <button
            type="button"
            disabled={!editable || busy}
            onClick={onFillFromSaved}
            title="Bez maksas - no jau saglabātās OneAuto atbildes"
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-[var(--color-apple-text)] disabled:opacity-50 max-md:min-h-[44px]"
          >
            Aizpildīt no ielādētā
          </button>
        ) : null}
        <button
          type="button"
          disabled={!editable || busy || !effectiveVin}
          onClick={() => void fetchData()}
          data-admin-paid="oneauto"
          className="admin-paid-load rounded-md bg-[var(--color-provin-accent)] px-2.5 py-1 text-[11px] font-semibold text-white disabled:opacity-50 max-md:min-h-[44px]"
        >
          {busy ? "Ielādē…" : "Ielādēt datus"}
        </button>
      </div>
      {cachedForVin && value.decoderModelConflict ? (
        <p className="mt-2 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] text-slate-600">
          {value.decoderModelConflict}
        </p>
      ) : null}
      {cachedForVin && selectedHaveProblem ? (
        <p className="mt-2 rounded-md border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] text-rose-800">
          VIN {value.lastFetchedVin}
          {value.fetchedAt ? ` · ${formatRigaIsoShort(value.fetchedAt)}` : ""}
          {` · ${chargedCost}`}. Daļai produktu nav datu vai ir kļūda. Atkārtota ielāde ir
          iespējama.
        </p>
      ) : cachedForVin && hasMappedData ? (
        <p className="mt-2 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] text-emerald-900">
          Saglabāti dati VIN {value.lastFetchedVin}
          {value.fetchedAt ? ` · ${formatRigaIsoShort(value.fetchedAt)}` : ""}
          {` · ${chargedCost}`}. Atkārtota ielāde nav nepieciešama.
        </p>
      ) : null}
      {cachedForVin && historyPending ? (
        <p className="mt-2 rounded-md border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] text-amber-950">
          OEM vēl nav atgriezis servisa vēsturi. Spied Ielādēt datus, lai pārbaudītu (parasti bez
          jaunas maksas).
        </p>
      ) : null}
      {cachedForVin && historyEmpty && !hasMappedData && oneautoIngestHasMeta(value) ? (
        <p className="mt-2 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] text-slate-700">
          Ielādēts. OEM atbilde šim VIN ir tukša: servisa ierakstu nav.
        </p>
      ) : null}
    </section>
  );
}
