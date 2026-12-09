/** Kamēr B2B demo modulis ielādējas tikai klientā (ssr: false). */
export function B2bDemoLazyLoading() {
  return (
    <div className="space-y-3" aria-busy="true" aria-live="polite">
      <span className="sr-only">Ielādē…</span>
      <div className="h-24 animate-pulse rounded-2xl border border-slate-200 bg-white" aria-hidden />
      <div className="h-40 animate-pulse rounded-2xl border border-slate-200 bg-white" aria-hidden />
      <div className="h-32 animate-pulse rounded-2xl border border-slate-200 bg-white" aria-hidden />
    </div>
  );
}