"use client";

import { useEffect, useMemo, useState } from "react";

import {
  DEALER_KB,
  dealerCoverageAdminSummary,
  dealerCoverageHint,
  type DealerCoverageKb,
} from "@/lib/dealer-coverage-kb";
import { isValidVin, normalizeVin } from "@/lib/order-field-validation";

/** Jaunākā bāze (ikmēneša Blob pārrēķins) - viens pieprasījums lapā, 10 min kešs; līdz tam repo fails. */
let cache: { at: number; promise: Promise<DealerCoverageKb | null> } | null = null;
const CACHE_MS = 10 * 60 * 1000;

function loadKb(): Promise<DealerCoverageKb | null> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.promise;
  const promise =
    typeof fetch === "function"
      ? fetch("/api/admin/dealer-coverage-kb", { credentials: "include" })
          .then((r) => (r.ok ? r.json() : null))
          .then((j: unknown) => {
            const kb = j as DealerCoverageKb | null;
            return kb && kb.v === 1 && kb.makes ? kb : null;
          })
          .catch(() => null)
      : Promise.resolve(null);
  cache = { at: Date.now(), promise };
  return promise;
}

function useDealerCoverageKb(): DealerCoverageKb {
  const [kb, setKb] = useState<DealerCoverageKb>(DEALER_KB);
  useEffect(() => {
    let alive = true;
    void loadKb().then((k) => {
      if (alive && k) setKb(k);
    });
    return () => {
      alive = false;
    };
  }, []);
  return kb;
}

/**
 * Dīlera datu pieredze pēc VIN (Nila uzdevums 02.12): klienta teksts + adminam detalizēti skaitļi
 * (VIN skaits, %, «labākais no», vecākais ieraksts, tipiskie ieraksti, pēdējās 90 dienas, piegādātāji).
 */
export function AdminDealerCoverageKbRow({
  vin,
  make,
  year,
  className = "",
  initialKb,
}: {
  vin?: string | null;
  /** CSDD marka / «Marka Modelis» (ja ir). */
  make?: string | null;
  /** CSDD gads (izlaiduma vai 1. reģ.). */
  year?: number | string | null;
  className?: string;
  /** Testiem / SSR: konkrēta bāze (citādi repo fails + Blob). */
  initialKb?: DealerCoverageKb;
}) {
  const live = useDealerCoverageKb();
  const kb = initialKb ?? live;
  const v = normalizeVin(vin ?? "");
  const ok = isValidVin(v) || Boolean(make?.trim());
  const hint = useMemo(
    () => (ok ? dealerCoverageHint({ vin: v, make, year, includeUnavailable: true }, kb) : null),
    [ok, v, make, year, kb],
  );
  if (!hint) return null;
  return (
    <div className={`text-[11.5px] leading-snug ${className}`} data-dealer-kb={hint.case} data-dealer-kb-level={hint.level}>
      <p className="text-[var(--color-apple-text,#111)]">
        <span className="font-medium">Pieredze:</span> {hint.text}
      </p>
      {/* 24.12 (Nils): sīkā statistika telefonā nav vajadzīga - tikai datorā (lēmums, vai pirkt OneAuto). */}
      <p className="mt-0.5 text-[10.5px] text-[var(--color-provin-muted,#6e6e73)] [overflow-wrap:anywhere] max-lg:hidden" data-dealer-kb-stats>
        {dealerCoverageAdminSummary(hint)}
        {hint.year ? ` · šis auto ${hint.year}` : ""}
        {` · bāze ${kb.generatedAt.slice(0, 10)}`}
      </p>
    </div>
  );
}
