"use client";

import Link from "next/link";
import { UI_ASYNC_RETRY_LABEL, UI_ROUTE_ERROR_LEAD_ADMIN, UI_ROUTE_ERROR_TITLE_ADMIN } from "@/lib/ui-async-retry";

/** Admin / IRISS segmenta `error.tsx` - bez stack un bez tehniskām detaļām. */
export default function AdminSegmentRouteError({ reset }: { reset: () => void }) {
  return (
    <div className="mx-auto max-w-md px-4 py-12 text-center">
      <h1 className="text-xl font-semibold text-[var(--color-apple-text)]">{UI_ROUTE_ERROR_TITLE_ADMIN}</h1>
      <p className="mt-2 text-sm text-[var(--color-provin-muted)]">{UI_ROUTE_ERROR_LEAD_ADMIN}</p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={reset}
          className="inline-flex min-h-[44px] items-center rounded-xl border border-slate-200/90 bg-white px-4 text-sm font-semibold text-[var(--color-apple-text)] shadow-sm hover:bg-slate-50"
        >
          {UI_ASYNC_RETRY_LABEL}
        </button>
        <Link
          href="/admin/dashboard"
          className="inline-flex min-h-[44px] items-center text-sm font-medium text-[var(--color-provin-accent)] hover:underline"
        >
          Uz PRO sarakstu
        </Link>
      </div>
    </div>
  );
}