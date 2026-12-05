"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useCallback, useLayoutEffect, useRef } from "react";
import { ADMIN_MAIN_SCROLL_ID } from "@/lib/admin-mobile-shell";
import {
  applyListScrollSnapshot,
  buildListScrollRouteKey,
  clearListScrollRestore,
  readListScrollSnapshot,
  readAdminListScrollSnapshot,
  shouldRestoreListScroll,
  writeListScrollSnapshot,
  type ListScrollSnapshot,
} from "@/lib/list-scroll-restore";

/**
 * PRO / IRISS pasūtījumu saraksts: saglabā ritināšanu pirms ieiešanas detaļā;
 * atjauno tikai ar pārlūka Atpakaļ. Jauna ienākšana (nav back_forward) - augšā.
 */
export function useAdminListScrollRestore(listLimit?: number) {
  const pathname = usePathname() ?? "";
  const searchParams = useSearchParams();
  const routeKey = buildListScrollRouteKey(pathname, searchParams?.toString() ?? "");
  const listLimitRef = useRef(listLimit);
  listLimitRef.current = listLimit;
  const restoreSnapRef = useRef<ListScrollSnapshot | null>(null);
  const appliedRef = useRef(false);

  const persistBeforeOrderNavigation = useCallback(() => {
    writeListScrollSnapshot(routeKey, {
      ...readAdminListScrollSnapshot(),
      listLimit: listLimitRef.current,
    });
  }, [routeKey]);

  useLayoutEffect(() => {
    appliedRef.current = false;
    if (shouldRestoreListScroll(routeKey)) {
      restoreSnapRef.current = readListScrollSnapshot(routeKey);
      return;
    }
    restoreSnapRef.current = null;
    clearListScrollRestore(routeKey);
    if (typeof window !== "undefined") {
      window.scrollTo(0, 0);
      const main = document.getElementById(ADMIN_MAIN_SCROLL_ID);
      if (main) main.scrollTop = 0;
    }
  }, [routeKey]);

  useLayoutEffect(() => {
    const snap = restoreSnapRef.current;
    if (!snap || appliedRef.current) return;
    applyListScrollSnapshot(snap);
    clearListScrollRestore(routeKey);
    restoreSnapRef.current = null;
    appliedRef.current = true;
  }, [routeKey, listLimit]);

  return { persistBeforeOrderNavigation };
}