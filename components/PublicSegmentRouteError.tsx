"use client";

import { Link } from "@/i18n/navigation";
import { UI_ASYNC_RETRY_LABEL, UI_ROUTE_ERROR_LEAD_PUBLIC, UI_ROUTE_ERROR_TITLE_PUBLIC } from "@/lib/ui-async-retry";

const pill =
  "provin-press inline-flex min-h-[44px] items-center rounded-full border border-white/20 px-[18px] text-[14px] font-bold text-white no-underline transition hover:bg-white hover:text-[#0a0a0a]";

/** Publiskā `[locale]` segmenta `error.tsx` - stils kā 404 (tumšā virsma). */
export default function PublicSegmentRouteError({ reset }: { reset: () => void }) {
  return (
    <section className="mx-auto flex min-h-[50vh] max-w-2xl flex-col items-center justify-center px-6 py-16 text-center">
      <h1 className="text-[28px] font-extrabold leading-[1.15] tracking-[-0.03em] text-white">{UI_ROUTE_ERROR_TITLE_PUBLIC}</h1>
      <p className="mt-3 text-[16px] leading-relaxed text-zinc-400">{UI_ROUTE_ERROR_LEAD_PUBLIC}</p>
      <div className="mt-7 flex flex-wrap justify-center gap-2.5">
        <button type="button" onClick={reset} className={pill}>
          {UI_ASYNC_RETRY_LABEL}
        </button>
        <Link href="/" className={pill}>
          Sākums
        </Link>
      </div>
    </section>
  );
}