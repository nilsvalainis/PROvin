"use client";

import { ADMIN_SESSION_EXPIRED_TEXT } from "@/lib/admin-session-expired";
import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { adminActionPillBase } from "@/components/admin/adminActionPill";
import { runOrderTaskJob } from "@/lib/admin-bg-jobs-client";
import { CSDD_TECH_JOB_TYPE } from "@/lib/admin-bg-jobs-order-tasks";
import type { CsddFormFields } from "@/lib/admin-source-blocks";
import {
  applyCsddTechDataToBlock,
  csddTechLookupNr1,
  csddVinMatchesOrder,
} from "@/lib/csdd-tech-data-apply";
import type { CsddTechDataResult } from "@/lib/csdd-tech-data";

const pillClass = `${adminActionPillBase} bg-emerald-800 hover:bg-emerald-900 focus-visible:ring-emerald-700`;

type Props = {
  /** Pasūtījums - ielase notiek fonā serverī un ierakstās pasūtījumā (Nils 02.12). */
  sessionId?: string;
  value: CsddFormFields;
  orderVin?: string;
  disabled?: boolean;
  onChange: (next: CsddFormFields) => void;
};

export function AdminCsddTechFetchButton({ sessionId = "", value, orderVin = "", disabled, onChange }: Props) {
  const nr1 = csddTechLookupNr1(value.registrationNumber, orderVin);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const load = async () => {
    if (!nr1 || disabled || busy) return;
    setBusy(true);
    setError(null);
    setStatus(null);
    try {
      // 02.12: fonā serverī - drīkst pārslēgt lapu, serveris pats ieraksta CSDD blokā.
      if (sessionId) {
        const bg = await runOrderTaskJob(
          { type: CSDD_TECH_JOB_TYPE, sessionId, input: { nr1, orderVin } },
          { isAlive: () => alive.current, intervalMs: 2_000 },
        );
        if (bg !== "unavailable") {
          if (!alive.current) return;
          const job = bg.job;
          const detail = typeof job?.result?.detail === "string" ? job.result.detail : "";
          if (bg.existing || !job) setStatus("Ielasa reģistru fonā - dati ierakstīsies pasūtījumā.");
          else if (job.status !== "done") setError(job.error || "Neizdevās ielādēt CSDD reģistra datus");
          else if (job.result?.errorCode || typeof job.result?.draftError === "string") setError(detail || "Neizdevās ielādēt CSDD reģistra datus");
          else setStatus(detail || "Reģistra dati ielasīti.");
          return;
        }
      }
      const res = await fetch("/api/admin/csdd-tech-data", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nr1 }),
      });
      const data = (await res.json().catch(() => ({}))) as CsddTechDataResult & { error?: string };
      if (!res.ok) {
        setError(
          data.error === "unauthorized"
            ? ADMIN_SESSION_EXPIRED_TEXT
            : data.error === "invalid_nr1"
              ? "Nav derīga VIN vai numurzīmes"
              : "Neizdevās ielādēt CSDD reģistra datus",
        );
        return;
      }
      if (!data.found) {
        setError(data.message || "CSDD reģistrā šāds numurs netika atrasts");
        return;
      }
      const next = applyCsddTechDataToBlock(value, data.data, { nr1 });
      const mismatch = csddVinMatchesOrder(data.data.vin, orderVin);
      if (!next) {
        setStatus(
          mismatch === false
            ? `${data.message}. Reģistra dati nav mainījušies. Reģistra VIN (${data.data.vin}) atšķiras no pasūtījuma.`
            : `${data.message}. Reģistra dati nav mainījušies.`,
        );
        return;
      }
      onChange(next);
      const conflictN = Object.keys(next.conflicts ?? {}).length;
      const conflictNote =
        conflictN > 0 ? ` ${conflictN} laukos RAW/PDF vērtība atšķiras no reģistra (skat. dzeltenās atzīmes).` : "";
      setStatus(
        mismatch === false
          ? `${data.message}. Reģistra VIN (${data.data.vin}) atšķiras no pasūtījuma.${conflictNote}`
          : `${data.message}.${conflictNote}`,
      );
    } catch {
      setError("Neizdevās savienoties ar CSDD releju");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mb-2 flex flex-wrap items-center gap-2">
      <button
        type="button"
        className={pillClass}
        disabled={disabled || busy || !nr1}
        title={
          nr1
            ? `Ielasīt tehniskos datus no CSDD reģistra (${nr1})`
            : "Nav VIN vai reģistrācijas numura"
        }
        onClick={() => void load()}
      >
        {busy ? <Loader2 className="mr-1 h-3 w-3 animate-spin" aria-hidden /> : null}
        {busy ? "Ielasa reģistru…" : "Ielasīt no reģistra"}
      </button>
      {status ? (
        <p className="text-[9px] text-emerald-800/90" role="status">
          {status}
        </p>
      ) : null}
      {error ? (
        <p className="text-[9px] text-rose-800" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
