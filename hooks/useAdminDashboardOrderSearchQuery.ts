"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import {
  ADMIN_DASHBOARD_QUERY_DEBOUNCE_MS,
  buildAdminDashboardOrderSearchHref,
  type AdminDashboardOrderSort,
} from "@/lib/admin-dashboard-order-search-url";

/**
 * PRO pasūtījumu `?q=` un `sort=` URL sinhronizācija ar 300 ms debounce tikai `q` maiņām.
 */
export function useAdminDashboardOrderSearchQuery(defaultPathname = "/admin/dashboard") {
  const router = useRouter();
  const pathname = usePathname() || defaultPathname;
  const sp = useSearchParams();
  const [q, setQ] = useState(sp.get("q") ?? "");
  const [pending, startTransition] = useTransition();
  const firstQ = useRef(true);
  const qRef = useRef(q);
  qRef.current = q;

  const sort: AdminDashboardOrderSort = sp.get("sort") === "oldest" ? "oldest" : "newest";

  const replaceHref = useCallback(
    (next: { q?: string; sort?: AdminDashboardOrderSort }) => {
      const href = buildAdminDashboardOrderSearchHref(pathname, new URLSearchParams(sp.toString()), next, {
        q: qRef.current,
        sort,
      });
      startTransition(() => router.replace(href, { scroll: false }));
    },
    [pathname, router, sort, sp],
  );

  useEffect(() => {
    if (firstQ.current) {
      firstQ.current = false;
      return;
    }
    const t = window.setTimeout(() => replaceHref({ q }), ADMIN_DASHBOARD_QUERY_DEBOUNCE_MS);
    return () => window.clearTimeout(t);
  }, [q, replaceHref]);

  return { q, setQ, sort, pending, replaceHref };
}