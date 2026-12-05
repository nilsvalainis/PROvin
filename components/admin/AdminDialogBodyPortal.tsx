"use client";

import { createPortal } from "react-dom";
import type { ReactNode } from "react";
import { useClientMounted } from "@/lib/use-client-mounted";

/** Portāls uz `body` tikai pēc mount (SSR drošs). Vitest `renderToStaticMarkup` renderē inline (nav DOM). */
export function AdminDialogBodyPortal({ children }: { children: ReactNode }) {
  const mounted = useClientMounted();
  if (typeof document === "undefined") {
    return process.env.VITEST ? children : null;
  }
  if (!mounted) return null;
  return createPortal(children, document.body);
}