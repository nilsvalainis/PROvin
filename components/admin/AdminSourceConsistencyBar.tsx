"use client";

import { useEffect, useRef, useState } from "react";

import { ContradictionVerdictButtons } from "@/components/admin/ContradictionFeedbackContext";
import { feedbackDateLabel, type ContradictionVerdict } from "@/lib/contradiction-feedback";
import type { PreSendResult } from "@/lib/pre-send-check";
import { countSourceIssues, type SourceIssue, type SourceIssueSeverity } from "@/lib/source-consistency";

/** Brīdinājums ar operatora lēmumu (24.11 mācīšanās). */
type IssueWithVerdict = Pick<SourceIssue, "id" | "severity" | "title" | "values"> & { verdict?: ContradictionVerdict; verdictAt?: string; autoDowngraded?: boolean };

const DOT: Record<SourceIssueSeverity, string> = {
  critical: "bg-[#d70015]",
  warn: "bg-[#c77700]",
  info: "bg-[rgba(118,118,128,0.45)]",
};

const BTN: Record<SourceIssueSeverity | "none", string> = {
  critical: "bg-[rgba(255,59,48,0.10)] text-[#d70015] hover:bg-[rgba(255,59,48,0.16)]",
  warn: "bg-[rgba(255,149,0,0.14)] text-[#a35f00] hover:bg-[rgba(255,149,0,0.22)]",
  info: "bg-[rgba(118,118,128,0.12)] text-[var(--color-apple-text)] hover:bg-[rgba(118,118,128,0.2)]",
  none: "bg-[rgba(118,118,128,0.12)] text-[var(--color-apple-text-secondary,#6e6e73)] hover:bg-[rgba(118,118,128,0.2)]",
};

function topSeverity(issues: readonly Pick<SourceIssue, "severity">[]): SourceIssueSeverity | "none" {
  if (issues.some((i) => i.severity === "critical")) return "critical";
  if (issues.some((i) => i.severity === "warn")) return "warn";
  return issues.length ? "info" : "none";
}

/** Saraksts: punkts + avoti ar vērtībām (kopīgs joslai un sūtīšanas dialogam). */
export function SourceIssueList<T extends IssueWithVerdict>({
  issues,
  className = "",
  onVerdict,
  tone = "theme",
}: {
  issues: readonly T[];
  className?: string;
  /** Ja dots - pie katra punkta «Nav pretruna» / «Pareizi». */
  onVerdict?: (issue: T, verdict: ContradictionVerdict) => void;
  /** «light» - skaidras krāsas (gaišs fons) neatkarīgi no admin tēmas. */
  tone?: "theme" | "light";
}) {
  const light = tone === "light";
  return (
    <ul className={`space-y-1.5 ${className}`} style={light ? { color: "#1f2937" } : undefined}>
      {issues.map((i) => {
        const dismissed = i.verdict === "dismiss";
        return (
          <li key={i.id} className="flex gap-2 text-[12px] leading-snug">
            <span className={`mt-[5px] h-2 w-2 shrink-0 rounded-full ${DOT[i.severity]}`} aria-hidden />
            <span
              className={`min-w-0 flex-1 ${i.severity === "info" && !light ? "text-[var(--color-apple-text-secondary,#6e6e73)]" : ""}`}
              style={light ? { color: i.severity === "info" ? "#6b7280" : "#1f2937" } : undefined}
            >
              <span className="font-semibold">{i.title}</span>
              {dismissed ? <span className="ml-1 text-[11px]">(noraidīts {feedbackDateLabel(i.verdictAt)})</span> : null}
              <span className="block break-words">
                {i.values.map((v, n) => (
                  <span key={`${v.source}-${n}`}>
                    {n > 0 ? " · " : ""}
                    {v.source}: <span className="font-medium">{v.value}</span>
                  </span>
                ))}
              </span>
              {onVerdict ? (
                <ContradictionVerdictButtons className="mt-0.5" verdict={i.verdict} onVerdict={(v) => onVerdict(i, v)} />
              ) : null}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** Sūtīšanas dialogos: kritiskās pretrunas (brīdinājums, sūtīšanu nebloķē). */
export function CriticalSourceIssuesAlert({
  issues,
  title = "Kritiskas pretrunas",
}: {
  issues: readonly (IssueWithVerdict & Partial<Pick<SourceIssue, "kind">>)[] | null | undefined;
  title?: string;
}) {
  if (!issues?.length) return null;
  return (
    // 24.11 (Nils, prod): portālā uz body tumšā tēma mantoja baltu tekstu uz rozā fona - krāsas skaidri (kā #1122).
    <div
      className="rounded-lg border border-[#fca5a5] bg-[#fef2f2] px-3 py-2.5 text-[#1f2937] [color-scheme:light]"
      style={{ color: "#1f2937", backgroundColor: "#fef2f2" }}
      data-critical-source-issues
      role="alert"
    >
      <p className="mb-1.5 text-[12px] font-semibold" style={{ color: "#dc2626" }}>
        {title}: {issues.length}
      </p>
      <SourceIssueList issues={issues} tone="light" />
    </div>
  );
}

/**
 * Pārbaude pirms sūtīšanas (22.12): «gatavs / nav gatavs» ar iemesliem tajā pašā brīdinājumu sarakstā. Tikai brīdina.
 * Ja pārbaudes nav (vai tā neizdevās) - kritiskās pretrunas kā līdz šim.
 */
export function PreSendAlert({ result, criticalIssues }: { result: PreSendResult | null; criticalIssues?: readonly SourceIssue[] }) {
  if (!result) return <CriticalSourceIssuesAlert issues={criticalIssues} />;
  if (!result.ready) return <CriticalSourceIssuesAlert issues={result.reasons} title={result.reasons.some((r) => r.severity === "critical") ? "Nav gatavs sūtīšanai, jāpārbauda" : "Ieteicams pārskatīt"} />;
  return (
    <div data-pre-send="ready">
      <p className="text-[12px] text-[var(--color-provin-muted)]">Pārbaude: gatavs sūtīšanai</p>
      <SourceIssueList issues={result.reasons} className="mt-1" />
    </div>
  );
}

/** «Pretrunas: N» pie «Ģenerēt PDF»: klikšķis atver sarakstu (punkts, avoti, vērtības). */
export function AdminSourceConsistencyBar<T extends SourceIssue & IssueWithVerdict>({
  issues,
  onVerdict,
}: {
  issues: readonly T[];
  onVerdict?: (issue: T, verdict: ContradictionVerdict) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const n = countSourceIssues(issues);
  const sev = topSeverity(issues);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative mr-auto" data-source-consistency>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        disabled={issues.length === 0}
        aria-expanded={open}
        className={`inline-flex items-center gap-1.5 rounded-lg border border-transparent px-2.5 py-1.5 text-[12px] font-semibold transition disabled:cursor-default ${BTN[sev]}`}
      >
        {sev !== "none" ? <span className={`h-2 w-2 rounded-full ${DOT[sev === "info" ? "info" : sev]}`} aria-hidden /> : null}
        Pretrunas: {n}
      </button>
      {open && issues.length > 0 ? (
        <div
          className="absolute bottom-full left-0 z-50 mb-2 max-h-[60vh] w-[min(32rem,calc(100vw-2rem))] overflow-y-auto rounded-xl border border-[#e5e7eb] p-3 shadow-[0_8px_32px_rgba(15,23,42,0.18)]"
          style={{ backgroundColor: "#ffffff", color: "#1f2937" }}
        >
          <SourceIssueList issues={issues} onVerdict={onVerdict} tone="light" />
        </div>
      ) : null}
    </div>
  );
}
