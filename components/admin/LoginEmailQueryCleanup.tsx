"use client";

import { useEffect } from "react";

/** Noņem `?email=` no adreses joslas pēc prefilla (sensitive query netiek vēsturē). */
export function LoginEmailQueryCleanup({ active }: { active: boolean }) {
  useEffect(() => {
    if (!active || typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if (!url.searchParams.has("email")) return;
    url.searchParams.delete("email");
    const next = `${url.pathname}${url.search}${url.hash}`;
    window.history.replaceState(window.history.state, "", next);
  }, [active]);
  return null;
}