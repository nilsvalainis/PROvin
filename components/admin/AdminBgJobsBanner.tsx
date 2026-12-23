"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { canCancelBgJob, isBgJobActive, type BgJobView } from "@/lib/admin-bg-jobs-core";
import {
  adminOrderHref,
  BG_JOBS_CHANGED_EVENT,
  bgJobAction,
  fetchBgJobs,
  notifyDraftUpdatedOnce,
  readTrackedBgJobs,
  untrackBgJobs,
} from "@/lib/admin-bg-jobs-client";

type BgJobsViewModule = typeof import("@/lib/admin-bg-jobs-view");

const POLL_MS = 5_000;

/**
 * Fona darbu paziņojums apakšējā labajā stūrī (Nils 02.12) - redzams jebkurā admin lapā.
 * Aptaujā tikai, kamēr ir aktīvi darbi; gatavs/kļūda paliek, līdz admins aizver.
 */
export function AdminBgJobsBanner() {
  const [jobs, setJobs] = useState<BgJobView[]>([]);
  /**
   * Paziņojumu teksti (velk avotu un ziņu veidņu bibliotēkas) tikai, kad ir ko rādīt - josla ir katrā admin lapā.
   * Ja gabals neielādējas (tīkls), mēģina vēlreiz ar nākamo pārbaudi, jo `jobs` tad ir jauns masīvs.
   */
  const [view, setView] = useState<BgJobsViewModule | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const timer = useRef<number | null>(null);
  const seenActive = useRef(new Set<string>());
  /** Darbs, kas beidzās pēc lapas atvēršanas, bet pirms pirmās pārbaudes - arī jāielādē servera versija. */
  const mountedAt = useRef(Date.now());

  const refresh = useCallback(async () => {
    const refs = readTrackedBgJobs();
    if (refs.length === 0) {
      setJobs([]);
      return;
    }
    const r = await fetchBgJobs(refs);
    if (!r) return;
    if (r.missing.length > 0) {
      untrackBgJobs(r.missing.map((m) => ({ sessionId: m.split("~")[0] ?? "", id: m.split("~")[1] ?? "" })));
    }
    // Avota ielāde fonā pabeigta, kamēr lapa atvērta -> atvērtais pasūtījums ielādē servera versiju.
    for (const j of r.jobs) {
      const key = `${j.sessionId}~${j.id}`;
      if (isBgJobActive(j.status)) seenActive.current.add(key);
      else if (seenActive.current.has(key) || (j.finishedAt && Date.parse(j.finishedAt) > mountedAt.current)) {
        notifyDraftUpdatedOnce(j);
      }
    }
    const order = new Map(refs.map((ref, i) => [`${ref.sessionId}~${ref.id}`, i]));
    setJobs(
      r.jobs
        .filter((j) => !j.dismissedAt)
        .sort((a, b) => (order.get(`${a.sessionId}~${a.id}`) ?? 0) - (order.get(`${b.sessionId}~${b.id}`) ?? 0)),
    );
  }, []);

  useEffect(() => {
    void refresh();
    const onChange = () => void refresh();
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    window.addEventListener(BG_JOBS_CHANGED_EVENT, onChange);
    window.addEventListener("storage", onChange);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener(BG_JOBS_CHANGED_EVENT, onChange);
      window.removeEventListener("storage", onChange);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh]);

  useEffect(() => {
    if (view || jobs.length === 0) return;
    let cancelled = false;
    void import("@/lib/admin-bg-jobs-view")
      .then((m) => {
        if (!cancelled) setView(m);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [jobs, view]);

  const anyActive = jobs.some((j) => isBgJobActive(j.status));
  useEffect(() => {
    if (!anyActive) return;
    timer.current = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, POLL_MS);
    return () => {
      if (timer.current) window.clearInterval(timer.current);
    };
  }, [anyActive, refresh]);

  if (jobs.length === 0 || !view) return null;

  const close = (job: BgJobView) => {
    const ref = { sessionId: job.sessionId, id: job.id };
    untrackBgJobs([ref]);
    setJobs((cur) => cur.filter((j) => j.id !== job.id));
    if (!isBgJobActive(job.status)) void bgJobAction(ref, "dismiss");
  };

  const act = async (job: BgJobView, op: "cancel" | "retry") => {
    let confirmUncertain = false;
    const texts = view.bgJobConfirmTexts(job);
    // FlashMax «Turpināt no šī soļa» - vienmēr ar apstiprinājumu (AI tokeni).
    if (op === "retry" && texts.retry && !window.confirm(texts.retry)) return;
    if (op === "retry" && job.uncertain && !texts.retry) {
      if (!window.confirm(texts.retryUncertain)) return;
      confirmUncertain = true;
    }
    if (op === "cancel" && !window.confirm(texts.cancel)) return;
    setBusyId(job.id);
    const r = await bgJobAction({ sessionId: job.sessionId, id: job.id }, op, { confirmUncertain });
    setBusyId(null);
    if (!r.ok) window.alert(r.message);
    void refresh();
  };

  // max-h + ritināšana: līdz 20 darbiem saraksts neaiziet ārpus ekrāna (telefonā, 03.12 QA).
  return (
    <div
      className="fixed bottom-4 right-4 z-[90] flex max-h-[70dvh] w-[min(360px,calc(100vw-24px))] flex-col gap-2 overflow-y-auto overscroll-contain max-md:bottom-[calc(6rem+env(safe-area-inset-bottom,0px))] max-md:right-3"
      data-admin-bg-jobs
      aria-live="polite"
    >
      {jobs.map((job) => {
        const line = view.bgJobBannerLine(job);
        const red = job.status === "error";
        const busy = busyId === job.id;
        return (
          <div
            key={`${job.sessionId}~${job.id}`}
            data-bg-job-status={job.status}
            className={`shrink-0 rounded-lg border bg-white px-3 py-2 text-[12.5px] text-slate-900 shadow-sm ${red ? "border-rose-300" : "border-slate-200"}`}
          >
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <p className={`font-medium ${red ? "text-rose-700" : ""}`}>{line.title}</p>
                <Link href={adminOrderHref(job.sessionId)} className="block truncate text-slate-600 underline underline-offset-2">
                  {job.label}
                </Link>
                {line.detail ? <p className={`break-words text-[11.5px] ${red ? "text-rose-700" : "text-slate-500"}`}>{line.detail}</p> : null}
              </div>
              <button type="button" aria-label="Aizvērt" className="px-1 text-slate-400 hover:text-slate-900" onClick={() => close(job)}>
                ×
              </button>
            </div>
            {canCancelBgJob(job) || job.status === "error" ? (
              <div className="mt-1.5 flex gap-2">
                {canCancelBgJob(job) ? (
                  <button type="button" disabled={busy} className="rounded-md border border-slate-300 px-2 py-0.5 text-[12px]" onClick={() => void act(job, "cancel")}>
                    Atcelt
                  </button>
                ) : null}
                {job.status === "error" ? (
                  <button
                    type="button"
                    disabled={busy}
                    className="rounded-md border border-rose-300 px-2 py-0.5 text-[12px] text-rose-700"
                    onClick={() => void act(job, "retry")}
                  >
                    {view.bgJobRetryLabel(job)}
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
