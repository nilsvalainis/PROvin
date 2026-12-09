"use client";

import { useEffect, useState } from "react";
import { fetchOrderBgJobs, notifyDraftUpdatedOnce, trackBgJob } from "@/lib/admin-bg-jobs-client";
import { isBgJobActive, type BgJobView } from "@/lib/admin-bg-jobs-core";
import { followActiveBgJobStep } from "@/lib/admin-bg-jobs-view";

/**
 * 03.12 (Nils prod: «Ielasīt datus» -> pārslēdz sadaļu -> izskatās atcelts): avota josla, kas atkal tiek
 * parādīta (cits bloks / cilne / pārlāde), pārbauda serverī, vai šī veida fona darbs šim pasūtījumam vēl notiek.
 * Ja notiek - josla rāda «notiek» (poga aizņemta, otrs klikšķis nemaksā vēlreiz), līdz darbs beidzas; tad
 * darba zona ielādē servera versiju (`notifyDraftUpdatedOnce`), un `onFinished` var parādīt kļūdu.
 */
export function useActiveBgJob(
  sessionId: string | undefined,
  type: string,
  opts: { enabled?: boolean; intervalMs?: number; onFinished?: (job: BgJobView) => void } = {},
): BgJobView | null {
  const { enabled = true, intervalMs = 3_000, onFinished } = opts;
  const [active, setActive] = useState<BgJobView | null>(null);
  const onFinishedRef = useLatest(onFinished);

  useEffect(() => {
    if (!enabled || !sessionId) return;
    let alive = true;
    let timer: number | null = null;
    let followed: string | null = null;
    let onVis: (() => void) | null = null;

    const clearVis = () => {
      if (onVis) {
        document.removeEventListener("visibilitychange", onVis);
        onVis = null;
      }
    };

    const scheduleNext = () => {
      if (!alive || !followed) return;
      if (timer) window.clearTimeout(timer);
      clearVis();
      if (document.visibilityState === "hidden") {
        onVis = () => {
          if (!alive || !followed || document.visibilityState !== "visible") return;
          clearVis();
          timer = window.setTimeout(() => void tick(), intervalMs);
        };
        document.addEventListener("visibilitychange", onVis);
        return;
      }
      timer = window.setTimeout(() => void tick(), intervalMs);
    };

    const tick = async () => {
      const jobs = await fetchOrderBgJobs(sessionId);
      if (!alive) return;
      if (jobs) {
        const { running, finished } = followActiveBgJobStep(jobs, type, followed, (st) => isBgJobActive(st as BgJobView["status"]));
        if (running) {
          if (followed !== running.id) trackBgJob({ sessionId, id: running.id });
          followed = running.id;
          setActive(running);
        } else {
          setActive(null);
          followed = null;
          if (finished) {
            notifyDraftUpdatedOnce(finished);
            onFinishedRef.current?.(finished);
          }
        }
      }
      scheduleNext();
    };
    void tick();
    return () => {
      alive = false;
      if (timer) window.clearTimeout(timer);
      clearVis();
    };
  }, [enabled, sessionId, type, intervalMs, onFinishedRef]);

  return active;
}

function useLatest<T>(value: T): { current: T } {
  const [ref] = useState(() => ({ current: value }));
  ref.current = value;
  return ref;
}
