"use client";

import { ADMIN_SESSION_EXPIRED_TEXT } from "@/lib/admin-session-expired";
import { useEffect, useRef, useState } from "react";
import { runOrderTaskJob } from "@/lib/admin-bg-jobs-client";
import { THECARAPI_JOB_TYPE } from "@/lib/admin-bg-jobs-order-tasks";

import { normalizeVin } from "@/lib/order-field-validation";
import type { CcVinBlockState } from "@/lib/cc-vin-report";
import { thecarapiCacheLabel, thecarapiDetailMissing, thecarapiUsageLabel } from "@/lib/thecarapi-admin-copy";
import { runThecarapiIngest, THECARAPI_RECOVERED_NOTE_LV } from "@/lib/thecarapi-ingest-client";

type Status = {
  enabled: boolean;
  used: number;
  cap: number;
  cachedSummary: string;
  cachedAt: string;
  /** Saglabātās vēstures statuss: found / none (TheCarApi neatrada). */
  cachedStatus?: string;
  cacheHasDetail?: boolean;
};

type Props = {
  orderVin: string;
  sessionId?: string;
  editable: boolean;
  value: CcVinBlockState;
  onChange: (next: CcVinBlockState) => void;
  /** Testiem: bez GET. */
  preset?: Status;
};

const DISABLED = "TheCarApi izslēgts (nav apmaksāts / nav atslēgas)";

function errorLv(code: string, summary?: string): string {
  if (summary && code !== "unauthorized") return summary;
  switch (code) {
    case "invalid_vin":
      return "Nederīgs VIN.";
    case "missing_thecarapi_credentials":
    case "thecarapi_disabled":
      return DISABLED;
    case "monthly_cap":
      return "Šomēnes TheCarApi limits ir sasniegts. Jauns izsaukums netika sūtīts.";
    case "unauthorized":
      return ADMIN_SESSION_EXPIRED_TEXT;
    default:
      return summary || "TheCarApi neatbildēja. Mēģini vēlreiz.";
  }
}

export function AdminThecarapiIngestBar({
  orderVin,
  sessionId = "",
  editable,
  value,
  onChange,
  preset,
}: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [status, setStatus] = useState<Status | null>(preset ?? null);
  const vin = normalizeVin(orderVin);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    if (preset) {
      setStatus(preset);
      return;
    }
    if (!vin) return;
    let alive = true;
    void fetch(`/api/admin/sources/thecarapi?vin=${encodeURIComponent(vin)}`, { credentials: "include" })
      .then(async (res) => {
        const body = (await res.json().catch(() => null)) as {
          enabled?: boolean;
          used?: number;
          cap?: number;
          cache?: { summary?: string; cachedAt?: string; status?: string } | null;
          cacheHasDetail?: boolean;
        } | null;
        if (!alive || !body) return;
        setStatus({
          enabled: body.enabled === true,
          used: typeof body.used === "number" ? body.used : 0,
          cap: typeof body.cap === "number" ? body.cap : 0,
          cachedSummary: body.cache?.summary || "",
          cachedAt: body.cache?.cachedAt || "",
          cachedStatus: body.cache?.status || "",
          cacheHasDetail: body.cacheHasDetail === true,
        });
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [preset, vin]);

  const enabled = status?.enabled === true;
  const used = status?.used ?? 0;
  const cap = status?.cap ?? 0;
  const cached = Boolean(status?.cachedSummary);

  const load = async (skipCache: boolean) => {
    if (!editable || busy || !enabled || !vin) return;
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      // 02.12 (Nils): ielāde fonā serverī - drīkst pārslēgt lapu, serveris pats ieraksta pasūtījumā.
      if (sessionId) {
        const bg = await runOrderTaskJob({ type: THECARAPI_JOB_TYPE, sessionId, input: { vin, skipCache } }, { isAlive: () => alive.current });
        if (bg !== "unavailable") {
          if (!alive.current) return;
          const job = bg.job;
          if (bg.existing || !job) {
            setNote("Ielasa fonā - dati ierakstīsies pasūtījumā.");
            return;
          }
          if (job.status !== "done") {
            setError(job.error || errorLv("upstream_error"));
            return;
          }
          const r = job.result ?? {};
          const num = (v: unknown, d: number) => (typeof v === "number" ? v : d);
          const code = typeof r.errorCode === "string" ? r.errorCode : "";
          const summary = typeof r.summary === "string" ? r.summary : "";
          setStatus((prev) => ({
            enabled: code !== "thecarapi_disabled" && code !== "missing_thecarapi_credentials" && (prev?.enabled ?? true),
            used: num(r.used, prev?.used ?? used),
            cap: num(r.cap, prev?.cap ?? cap),
            cachedSummary: summary || prev?.cachedSummary || "",
            cachedAt: (typeof r.cachedAt === "string" && r.cachedAt) || prev?.cachedAt || "",
            cachedStatus: (typeof r.parseStatus === "string" && r.parseStatus) || prev?.cachedStatus || "",
            cacheHasDetail: r.cacheHasDetail === true,
          }));
          if (code) setError(errorLv(code, summary));
          else if (typeof r.draftError === "string") setError(typeof r.detail === "string" ? r.detail : errorLv("upstream_error"));
          else if (r.partial === true) setNote("Ielādēts daļēji (laika limits) - nospied vēlreiz, lai papildinātu.");
          return;
        }
      }
      const outcome = await runThecarapiIngest({ vin, sessionId, block: value, skipCache });
      const body = outcome.body;
      const resOk = outcome.status >= 200 && outcome.status < 300;
      if (typeof body.used === "number" || typeof body.cap === "number") {
        setStatus((prev) => ({
          enabled: prev?.enabled === true && body.error !== "thecarapi_disabled" && body.error !== "missing_thecarapi_credentials",
          used: typeof body.used === "number" ? body.used : prev?.used ?? 0,
          cap: typeof body.cap === "number" ? body.cap : prev?.cap ?? 0,
          cachedSummary: body.fromCache ? body.summary || prev?.cachedSummary || "" : prev?.cachedSummary || "",
          cachedAt: body.cachedAt || prev?.cachedAt || "",
          cachedStatus: body.fromCache ? body.parse?.status || prev?.cachedStatus || "" : prev?.cachedStatus || "",
          cacheHasDetail: body.cacheHasDetail === true,
        }));
      }
      if (!resOk || body.error) {
        setError(errorLv(body.error || "upstream_error", body.summary));
        if (body.block) onChange(body.block);
        return;
      }
      if (body.block) onChange(body.block);
      setStatus((prev) => ({
        enabled: true,
        used: typeof body.used === "number" ? body.used : prev?.used ?? used,
        cap: typeof body.cap === "number" ? body.cap : prev?.cap ?? cap,
        cachedSummary: body.summary || prev?.cachedSummary || "",
        cachedAt: body.cachedAt || prev?.cachedAt || new Date().toISOString(),
        cachedStatus: body.parse?.status || prev?.cachedStatus || "",
        cacheHasDetail: body.cacheHasDetail === true,
      }));
      if (outcome.recovered) setNote(THECARAPI_RECOVERED_NOTE_LV);
      else if (body.partial) setNote("Ielādēts daļēji (laika limits) - nospied vēlreiz, lai papildinātu.");
    } catch {
      setError(errorLv("upstream_error"));
    } finally {
      setBusy(false);
    }
  };

  const detailMissing = thecarapiDetailMissing({
    status: status?.cachedStatus,
    summary: status?.cachedSummary,
    cacheHasDetail: status?.cacheHasDetail,
  });
  const cacheLabel = thecarapiCacheLabel({
    status: status?.cachedStatus,
    summary: status?.cachedSummary,
    cachedAt: status?.cachedAt,
  });
  const onClick = () => {
    if (!enabled) return;
    if (cached && !detailMissing) {
      const ok = window.confirm(
        `Šim VIN jau ir TheCarApi kešs${status?.cachedAt ? ` (${status.cachedAt.slice(0, 10)})` : ""}. Pārbaudīt vēlreiz TheCarApi (paketē)?`,
      );
      if (!ok) return;
      void load(true);
      return;
    }
    void load(false);
  };
  const onForce = () => {
    if (!enabled || !vin) return;
    const ok = window.confirm("Pārbaudīt TheCarApi no jauna? Saglabātie dati tiks ignorēti un ielādēti vēlreiz.");
    if (!ok) return;
    void load(true);
  };

  return (
    <div className="mb-3 rounded-lg border border-slate-200/90 bg-slate-50/70 px-2 py-2">
      <p className="mb-1 text-[10px] font-medium uppercase tracking-wide text-slate-500">EU izsoles (TheCarApi)</p>
      <p className="mb-2 text-[10px] leading-snug text-slate-500">
        {enabled ? thecarapiUsageLabel(used) : DISABLED}
      </p>
      {cacheLabel ? <p className="mb-2 text-[11px] text-slate-600">{cacheLabel}</p> : null}
      <button
        type="button"
        data-admin-paid="thecarapi"
        className="admin-paid-load rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-[var(--color-apple-text)] disabled:opacity-50"
        disabled={!editable || busy || !vin || !enabled}
        onClick={onClick}
      >
        {busy ? "Ielādē…" : !enabled ? DISABLED : detailMissing ? "Ielādēt detaļas" : cached ? "Pārbaudīt vēlreiz" : "Ielādēt EU izsoles (TheCarApi)"}
      </button>
      {enabled ? (
        <button
          type="button"
          className="ml-2 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-[var(--color-apple-text)] disabled:opacity-50"
          disabled={!editable || busy || !vin}
          onClick={onForce}
        >
          Atjaunot no jauna
        </button>
      ) : null}
      {note && !error ? <p className="mt-1.5 text-[10px] text-slate-600">{note}</p> : null}
      {error ? <p className="mt-1.5 text-[10px] text-red-700">{error}</p> : null}
    </div>
  );
}
