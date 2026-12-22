"use client";

import { useEffect, useRef } from "react";
import { IRISS_UNSAVED_CHANGES_LEAVE, IRISS_UNSAVED_CHANGES_TITLE, irissInternalAdminHref } from "@/lib/iriss-unsaved-changes";

/** Kā IRISS adminā: ar nesaglabātām izmaiņām pirms iziešanas (saite, cilnes aizvēršana) pajautā. */
export function useB2bDemoUnsavedGuard(dirty: boolean): void {
  const ref = useRef(dirty);
  ref.current = dirty;
  useEffect(() => {
    const onUnload = (e: BeforeUnloadEvent) => {
      if (!ref.current) return;
      e.preventDefault();
      e.returnValue = IRISS_UNSAVED_CHANGES_TITLE;
    };
    const onClick = (e: MouseEvent) => {
      if (!ref.current || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target instanceof Element ? e.target.closest("a") : null;
      if (!a || a.target === "_blank" || !irissInternalAdminHref(a.getAttribute("href") ?? "")) return;
      if (window.confirm(`${IRISS_UNSAVED_CHANGES_TITLE} ${IRISS_UNSAVED_CHANGES_LEAVE}?`)) return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener("beforeunload", onUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, []);
}
