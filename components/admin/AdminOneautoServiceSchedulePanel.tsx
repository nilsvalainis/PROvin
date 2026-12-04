"use client";

import { useMemo } from "react";
import {
  formatOneautoScheduleInterval,
  oneautoScheduleWorkLines,
  type OneautoScheduleService,
  type OneautoServiceSchedule,
} from "@/lib/oneauto-service-schedule";

type Props = {
  schedule: OneautoServiceSchedule;
};

function ScheduleTable({ title, rows }: { title: string; rows: OneautoScheduleService[] }) {
  if (rows.length === 0) return null;
  return (
    <div className="min-w-0">
      <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">{title}</p>
      <div className="overflow-x-auto rounded-lg border border-slate-200/80">
        <table className="w-full min-w-[420px] border-collapse text-[11px]">
          <thead>
            <tr className="text-left text-[9px] font-semibold uppercase tracking-wide text-slate-500">
              <th className="w-36 px-1.5 py-1">Intervāls</th>
              <th className="px-1.5 py-1">Darbi</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => {
              const works = oneautoScheduleWorkLines(r);
              return (
                <tr key={`${r.id}-${i}`} className="border-t border-slate-200/70 align-top">
                  <td className="px-1.5 py-1 font-medium text-[var(--color-apple-text)]">
                    {formatOneautoScheduleInterval(r) || "-"}
                    {r.intervalDesc && formatOneautoScheduleInterval(r) !== r.intervalDesc ? (
                      <span className="block text-[10px] font-normal text-slate-500">{r.intervalDesc}</span>
                    ) : null}
                  </td>
                  <td className="px-1.5 py-1 text-[var(--color-apple-text)]">
                    {works.length > 0 ? (
                      <ul className="space-y-0.5">
                        {works.map((w, j) => (
                          <li key={j}>{w}</li>
                        ))}
                      </ul>
                    ) : (
                      "-"
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** OneAuto «OE Service Schedule» - ražotāja apkopju grafiks (tikai adminā). */
export function AdminOneautoServiceSchedulePanel({ schedule }: Props) {
  const normal = useMemo(
    () => [...schedule.normal].sort((a, b) => (a.km ?? Number.MAX_SAFE_INTEGER) - (b.km ?? Number.MAX_SAFE_INTEGER)),
    [schedule.normal],
  );
  const extra = useMemo(
    () => [...schedule.extra].sort((a, b) => (a.km ?? Number.MAX_SAFE_INTEGER) - (b.km ?? Number.MAX_SAFE_INTEGER)),
    [schedule.extra],
  );
  return (
    <details className="mb-3 rounded-lg border border-slate-200/90 bg-white p-2.5" open>
      <summary className="cursor-pointer text-[11px] font-semibold text-[#1d1d1f]">
        Ražotāja apkopju grafiks (OneAuto)
      </summary>
      <div className="mt-2 space-y-2">
        <ScheduleTable title="Apkopes" rows={normal} />
        <ScheduleTable title="Papildu apkopes" rows={extra} />
      </div>
    </details>
  );
}
