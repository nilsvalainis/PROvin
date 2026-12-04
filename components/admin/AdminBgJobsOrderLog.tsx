"use client";

import { useCallback, useEffect, useState } from "react";
import { BG_JOB_STATUS_LV, isBgJobActive, type BgJobView } from "@/lib/admin-bg-jobs-core";
import { BG_JOBS_CHANGED_EVENT, fetchOrderBgJobs } from "@/lib/admin-bg-jobs-client";
import { bgJobLogLines } from "@/lib/admin-bg-jobs-view";
import { formatRigaDateTime } from "@/lib/order-client-marks";
import { ADMIN_BG_JOBS_POLL_MS } from "@/lib/admin-poll-intervals";

/** Pasūtījuma fona darbu žurnāls (kas, kad, statuss, kļūda). Nav darbu - nekas netiek rādīts. */
export function AdminBgJobsOrderLog({ sessionId }: { sessionId: string }) {
  const [jobs, setJobs] = useState<BgJobView[]>([]);
  const [open, setOpen] = useState(false);

  const refresh = useCallback(async () => {
    const r = await fetchOrderBgJobs(sessionId);
    if (r) setJobs(r);
  }, [sessionId]);

  useEffect(() => {
    void refresh();
    const onChange = () => void refresh();
    window.addEventListener(BG_JOBS_CHANGED_EVENT, onChange);
    return () => window.removeEventListener(BG_JOBS_CHANGED_EVENT, onChange);
  }, [refresh]);

  const anyActive = jobs.some((j) => isBgJobActive(j.status));
  useEffect(() => {
    if (!anyActive) return;
    const t = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, ADMIN_BG_JOBS_POLL_MS);
    return () => window.clearInterval(t);
  }, [anyActive, refresh]);

  if (jobs.length === 0) return null;

  return (
    <section className="mt-4 rounded-lg border border-[var(--admin-border-subtle)] px-3 py-2 text-[12.5px]" data-admin-bg-jobs-log>
      <button type="button" className="flex w-full items-center justify-between text-left font-medium" onClick={() => setOpen((v) => !v)}>
        <span>Fona darbi ({jobs.length})</span>
        <span className="text-slate-500">{open ? "-" : "+"}</span>
      </button>
      {open ? (
        <ul className="mt-2 space-y-2">
          {jobs.map((j) => (
            <li key={j.id} className="border-t border-[var(--admin-border-subtle)] pt-2">
              <p>
                <span className="tabular-nums">{formatRigaDateTime(j.createdAt)}</span> · {j.type === "report_send" ? "PDF sūtīšana" : j.type} ·{" "}
                <span className={j.status === "error" ? "text-rose-700" : ""}>{BG_JOB_STATUS_LV[j.status]}</span>
                {typeof j.result?.sentTo === "string" ? ` · ${j.result.sentTo}` : ""}
              </p>
              {j.error ? <p className="break-words text-rose-700">{j.error}</p> : null}
              <ul className="mt-1 text-[11.5px] text-slate-500">
                {bgJobLogLines(j).map((l, i) => (
                  <li key={i}>{l}</li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
