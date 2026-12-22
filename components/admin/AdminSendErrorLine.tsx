"use client";

import { useState } from "react";
import { STALE_REPORT_MESSAGE } from "@/lib/report-send-freshness";

/** Sūtīšanas logu kļūdas rinda; ja pasūtījums serverī ir jaunāks - ar pogu «Atsvaidzini». */
export function AdminSendErrorLine({
  error,
  className,
  onRefresh,
}: {
  error: string | null;
  className: string;
  /** Ielādē servera versiju (šīs cilnes nesaglabātie labojumi paliek). `true` - izdevās. */
  onRefresh?: () => Promise<boolean>;
}) {
  const [busy, setBusy] = useState(false);
  if (!error) return null;
  return (
    <div className={className} role="alert">
      {error}
      {onRefresh && error === STALE_REPORT_MESSAGE ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            void onRefresh().finally(() => setBusy(false));
          }}
          className="ml-2 inline-flex h-7 items-center rounded-lg border border-current px-2 font-semibold disabled:opacity-50"
        >
          Atsvaidzini
        </button>
      ) : null}
    </div>
  );
}
