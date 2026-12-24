"use client";

import { createContext, useContext, useEffect, useState, useSyncExternalStore } from "react";
import { adminMobileThemeColor } from "@/lib/admin-mobile-collapse";
import { irissPwaThemeColor } from "@/lib/iriss-pwa";
import { useAdminIsPhone } from "@/lib/use-admin-is-phone";
import type { AdminWorkspaceId } from "@/lib/admin-chrome-attrs";

/**
 * Telefonu skats (<=767px; iOS slāņa lapās <=1023px). SSR un hidrācija = false, lai desktop koks paliek kā bija.
 * Pēc hidrācijas mobilajā kļūst true.
 */
export function useAdminMobileViewport(): boolean {
  return useAdminIsPhone();
}

/** True after first client effect, so mobile vs desktop ir zināms pirms sekundārajiem fetch. */
export function useAdminClientReady(): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setReady(true);
  }, []);
  return ready;
}

/** Krāsu režīms no iepriekšējās ielādes (sīkdatne `admin_cs`, nolasa serveris); `null` - nav zināms. */
export const AdminColorSchemeHintContext = createContext<"light" | "dark" | null>(null);

/**
 * Light/dark uz `.admin-m[data-theme]` / `[data-admin-theme]`.
 * Nav lietotāja slēdža: seko `prefers-color-scheme`. Serverī / hidratācijā - pēc norādes (nav - "light"), lai
 * tumšajā režīmā čaula tūlīt pēc ielādes nemainītu kontekstu un React nepārzīmētu straumēto lapas daļu.
 */
export function useAdminMobileColorScheme(): "light" | "dark" {
  const hint = useContext(AdminColorSchemeHintContext);
  return useSyncExternalStore(
    (onChange) => {
      const mq = window.matchMedia("(prefers-color-scheme: dark)");
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    },
    () => (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"),
    () => hint ?? "light",
  );
}

/** Safari theme-color seko admin tēmai (ne paliek pie pirmā meta). IRISS = --bg-base. */
export function useSyncAdminMobileThemeColor(
  theme: "light" | "dark",
  workspace: AdminWorkspaceId = "pro",
): void {
  useEffect(() => {
    const color = workspace === "iriss" ? irissPwaThemeColor(theme) : adminMobileThemeColor(theme);
    const metas = document.querySelectorAll('meta[name="theme-color"]');
    if (metas.length === 0) {
      const el = document.createElement("meta");
      el.setAttribute("name", "theme-color");
      el.setAttribute("content", color);
      document.head.appendChild(el);
      return;
    }
    metas.forEach((el) => el.setAttribute("content", color));
  }, [theme, workspace]);
}
