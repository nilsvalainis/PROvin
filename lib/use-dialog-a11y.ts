"use client";

import { useEffect, useRef, type RefObject } from "react";
import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import { acquireAdminScrollLock } from "@/lib/admin-scroll-lock";
import { trapTabKeyInContainer } from "@/lib/dialog-focus-trap";
import {
  handleDialogA11yEscapeKey,
  popDialogA11yStack,
  pushDialogA11yStack,
} from "@/lib/dialog-a11y-stack";

export type UseDialogA11yOptions = {
  open: boolean;
  panelRef: RefObject<HTMLElement | null>;
  onEscape: () => void;
  /** Ja `false`, Esc neizsauc `onEscape` (piem. `busy`). */
  escapeEnabled?: boolean;
  scrollLock?: boolean;
  initialFocusSelector?: string;
  restoreFocus?: boolean;
};

/**
 * Vieglais dialogs: Esc (tikai stack augšdaļā), Tab slazds, admin scroll lock, fokusa atgriešana.
 */
export function useDialogA11y({
  open,
  panelRef,
  onEscape,
  escapeEnabled = true,
  scrollLock = true,
  initialFocusSelector,
  restoreFocus = true,
}: UseDialogA11yOptions): { onKeyDownTrap: (e: ReactKeyboardEvent<HTMLElement>) => void } {
  const stackIdRef = useRef<symbol | null>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const escapeEnabledRef = useRef(escapeEnabled);
  const onEscapeRef = useRef(onEscape);
  escapeEnabledRef.current = escapeEnabled;
  onEscapeRef.current = onEscape;

  useEffect(() => {
    if (!open) return;

    if (restoreFocus && typeof document !== "undefined") {
      const active = document.activeElement;
      returnFocusRef.current = active instanceof HTMLElement ? active : null;
    }

    const stackId = Symbol("dialog-a11y");
    stackIdRef.current = stackId;
    pushDialogA11yStack(stackId, () => {
      if (!escapeEnabledRef.current) return false;
      onEscapeRef.current();
      return true;
    });

    const releaseScroll = scrollLock ? acquireAdminScrollLock() : undefined;

    const onDocKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (!handleDialogA11yEscapeKey()) return;
      event.preventDefault();
      event.stopPropagation();
    };
    window.addEventListener("keydown", onDocKey, true);

    const focusTimer = window.setTimeout(() => {
      const root = panelRef.current;
      if (!root) return;
      const target =
        (initialFocusSelector ? root.querySelector<HTMLElement>(initialFocusSelector) : null) ??
        root.querySelector<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        );
      target?.focus({ preventScroll: true });
    }, 0);

    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener("keydown", onDocKey, true);
      popDialogA11yStack(stackId);
      stackIdRef.current = null;
      releaseScroll?.();
      const prev = returnFocusRef.current;
      returnFocusRef.current = null;
      if (restoreFocus && prev?.focus) {
        requestAnimationFrame(() => prev.focus({ preventScroll: true }));
      }
    };
  }, [open, initialFocusSelector, panelRef, restoreFocus, scrollLock]);

  const onKeyDownTrap = (e: ReactKeyboardEvent<HTMLElement>) => {
    if (e.key !== "Tab") return;
    const panel = panelRef.current;
    if (!panel) return;
    trapTabKeyInContainer(e.nativeEvent, panel);
  };

  return { onKeyDownTrap };
}