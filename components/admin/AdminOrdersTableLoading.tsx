/** Kamēr pasūtījumu / konsultāciju tabula ielādējas tikai klientā (ssr: false). */
export function AdminOrdersTableLoading() {
  return (
    <div className="mt-2 min-h-[12rem]" aria-busy="true" aria-live="polite">
      <p className="sr-only" role="status">
        Ielādē sarakstu…
      </p>
      <div className="admin-skel mx-4 h-10 max-w-md rounded-xl md:mx-0" aria-hidden />
      <div className="admin-skel mx-4 mt-3 h-32 rounded-[14px] md:mx-0" aria-hidden />
    </div>
  );
}