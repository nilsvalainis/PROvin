"use client";

import { adminErrorLv } from "@/lib/admin-error-lv";
import { useCallback, useEffect, useState } from "react";

type LearningsSummary = {
  keyCount: number;
  snippetTotal: number;
  updatedAt: string;
  engineKeys: Array<{ key: string; label: string; snippets: number }>;
  topKeys: Array<{ key: string; label: string; snippets: number; status?: string }>;
};

type BackfillResult = {
  scanned?: number;
  recorded?: number;
  skipped?: number;
  errors?: number;
  summary?: LearningsSummary;
};

type PromoteResult = {
  candidateCount?: number;
  markdownChars?: number;
};

const btnClass =
  "inline-flex min-h-[40px] items-center justify-center rounded-xl border border-slate-200/90 bg-white px-4 py-2 text-[13px] font-semibold text-[var(--color-apple-text)] shadow-sm transition hover:border-slate-300 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50";

async function postAction(
  action: "status" | "backfill" | "promote" | "approve",
  extra?: Record<string, unknown>,
) {
  const res = await fetch("/api/admin/audit-knowledge", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, ...extra }),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new Error(
      typeof data.error === "string" ? data.error : `HTTP ${res.status}`,
    );
  }
  return data;
}

function formatWhen(iso: string): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t) || t <= 0) return "nav";
  try {
    return new Date(t).toLocaleString("lv-LV", { timeZone: "Europe/Riga" });
  } catch {
    return iso;
  }
}

const STATUS_LV: Record<string, string> = { approved: "apstiprināts", candidate: "gaida", rejected: "noraidīts" };

/** Operatora panelis: agregātu atmiņas statuss + backfill / promote ar vienu klikšķi. */
export function AdminAuditKnowledgePanel() {
  const [summary, setSummary] = useState<LearningsSummary | null>(null);
  const [busy, setBusy] = useState<"status" | "backfill" | "promote" | "approve" | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [lastBackfill, setLastBackfill] = useState<BackfillResult | null>(null);
  const [lastPromote, setLastPromote] = useState<PromoteResult | null>(null);

  const loadStatus = useCallback(async () => {
    setBusy("status");
    setErr(null);
    try {
      const data = (await postAction("status")) as LearningsSummary & { ok?: boolean };
      setSummary({
        keyCount: data.keyCount ?? 0,
        snippetTotal: data.snippetTotal ?? 0,
        updatedAt: data.updatedAt ?? "",
        engineKeys: data.engineKeys ?? [],
        topKeys: (data.topKeys ?? []).map((k) => ({
          key: k.key,
          label: k.label,
          snippets: k.snippets,
          ...(k.status ? { status: k.status } : {}),
        })),
      });
      setNotice("Statuss atjaunināts.");
    } catch (e) {
      setErr(adminErrorLv(e, "Neizdevās ielādēt statusu"));
    } finally {
      setBusy(null);
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const runBackfill = async () => {
    setBusy("backfill");
    setErr(null);
    setNotice(null);
    try {
      const data = (await postAction("backfill", { limit: 120 })) as BackfillResult & {
        ok?: boolean;
      };
      setLastBackfill(data);
      if (data.summary) setSummary(data.summary);
      else await loadStatus();
      setNotice(
        `Vecās atskaites izlasītas: apskatītas ${data.scanned ?? "?"}, ierakstītas ${data.recorded ?? "?"}, izlaistas ${data.skipped ?? "?"}${
          data.errors ? `, kļūdas ${data.errors}` : ""
        }.`,
      );
    } catch (e) {
      setErr(adminErrorLv(e, "Neizdevās izlasīt vecās atskaites"));
    } finally {
      setBusy(null);
    }
  };

  const runApprove = async (key: string) => {
    setBusy("approve");
    setErr(null);
    setNotice(null);
    try {
      const data = (await postAction("approve", { key })) as {
        ok?: boolean;
        key?: string;
        summary?: LearningsSummary;
      };
      if (data.summary) setSummary(data.summary);
      else await loadStatus();
      setNotice(`Apstiprināts: ${data.key ?? key}.`);
    } catch (e) {
      setErr(adminErrorLv(e, "Apstiprināšana neizdevās"));
    } finally {
      setBusy(null);
    }
  };

  const runPromote = async () => {
    setBusy("promote");
    setErr(null);
    setNotice(null);
    try {
      const data = (await postAction("promote")) as PromoteResult & { ok?: boolean };
      setLastPromote(data);
      setNotice(
        `Ieteikumi sagatavoti: ${data.candidateCount ?? 0}.`,
      );
    } catch (e) {
      setErr(adminErrorLv(e, "Neizdevās sagatavot ieteikumus"));
    } finally {
      setBusy(null);
    }
  };

  const engineOm654 = summary?.engineKeys.find((k) => /OM654/i.test(k.key) || /OM654/i.test(k.label));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <button type="button" className={btnClass} disabled={busy !== null} onClick={() => void loadStatus()}>
          {busy === "status" ? "Ielādē…" : "Atsvaidzināt statusu"}
        </button>
        <button type="button" className={btnClass} disabled={busy !== null} onClick={() => void runBackfill()}>
          {busy === "backfill" ? "Lasa atskaites…" : "1. Iemācīties no vēstures"}
        </button>
        <button type="button" className={btnClass} disabled={busy !== null} onClick={() => void runPromote()}>
          {busy === "promote" ? "Veido sarakstu…" : "2. Sagatavot ieteikumus"}
        </button>
      </div>

      {notice ? (
        <p className="rounded-xl border border-emerald-200/80 bg-emerald-50/80 px-4 py-3 text-[13px] text-emerald-950">
          {notice}
        </p>
      ) : null}
      {err ? (
        <p className="rounded-xl border border-red-200/80 bg-red-50/80 px-4 py-3 text-[13px] text-red-900">
          {err}
        </p>
      ) : null}

      <div className="rounded-2xl border border-slate-200/90 bg-white px-4 py-4 shadow-sm">
        <h2 className="text-[14px] font-semibold text-[var(--color-apple-text)]">Atmiņas stāvoklis</h2>
        {summary ? (
          <dl className="mt-3 grid gap-2 text-[13px] sm:grid-cols-2">
            <div>
              <dt className="text-[var(--color-provin-muted)]">Agregāti</dt>
              <dd className="font-semibold tabular-nums">{summary.keyCount}</dd>
            </div>
            <div>
              <dt className="text-[var(--color-provin-muted)]">Fragmenti kopā</dt>
              <dd className="font-semibold tabular-nums">{summary.snippetTotal}</dd>
            </div>
            <div>
              <dt className="text-[var(--color-provin-muted)]">Dzinēju kodi</dt>
              <dd className="font-semibold tabular-nums">{summary.engineKeys.length}</dd>
            </div>
            <div>
              <dt className="text-[var(--color-provin-muted)]">Pēdējā atjaunināšana</dt>
              <dd className="font-medium">{formatWhen(summary.updatedAt)}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-[var(--color-provin-muted)]">OM654</dt>
              <dd className="font-medium">
                {engineOm654
                  ? `${engineOm654.key}: ${engineOm654.snippets} fragmenti`
                  : "vēl nav ieraksta"}
              </dd>
            </div>
          </dl>
        ) : (
          <p className="mt-2 text-[13px] text-[var(--color-provin-muted)]">Ielādē…</p>
        )}
      </div>

      {summary && summary.topKeys.length > 0 ? (
        <div className="rounded-2xl border border-slate-200/90 bg-white px-4 py-4 shadow-sm">
          <h2 className="text-[14px] font-semibold text-[var(--color-apple-text)]">Biežākie</h2>
          <ul className="mt-3 space-y-1.5 text-[12px]">
            {summary.topKeys.map((k) => (
              <li key={k.key} className="flex items-center justify-between gap-3 border-b border-slate-100 py-1.5 last:border-0">
                <span className="min-w-0 truncate font-mono text-[11px]" title={k.key}>
                  {k.label || k.key}
                  {k.status ? ` (${STATUS_LV[k.status] ?? k.status})` : ""}
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  <span className="tabular-nums text-[var(--color-provin-muted)]">{k.snippets}</span>
                  {k.status !== "approved" ? (
                    <button
                      type="button"
                      className="rounded-lg border border-slate-200 px-2 py-0.5 text-[11px] font-semibold"
                      disabled={busy !== null}
                      onClick={() => void runApprove(k.key)}
                    >
                      Apstiprināt
                    </button>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {lastBackfill || lastPromote ? (
        <p className="text-[11px] text-[var(--color-provin-muted)]">
          {lastBackfill
            ? `Pēdējā lasīšana: apskatītas ${lastBackfill.scanned ?? "?"}, ierakstītas ${lastBackfill.recorded ?? "?"}. `
            : null}
          {lastPromote ? `Pēdējie ieteikumi: ${lastPromote.candidateCount ?? 0}.` : null}
        </p>
      ) : null}
    </div>
  );
}
