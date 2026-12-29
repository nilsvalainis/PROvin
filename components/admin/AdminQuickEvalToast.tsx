"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cx, iosStyles as s } from "@/components/admin/ios/ui";
import q from "./quick-eval.module.css";

type ToastState = { text: string; action?: { label: string; run: () => void } };

/** Īss paziņojums, vajadzības gadījumā ar «Atsaukt». Jauns aizstāj iepriekšējo. */
export function useQuickEvalToast() {
  const [toast, setToast] = useState<ToastState | null>(null);
  const timer = useRef(0);
  const show = useCallback((text: string, action?: ToastState["action"]) => {
    window.clearTimeout(timer.current);
    setToast({ text, action });
    timer.current = window.setTimeout(() => setToast(null), action ? 6000 : 2600);
  }, []);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const node =
    toast && typeof document !== "undefined"
      ? createPortal(
          <div className="ios-t">
            <div className={cx(s.undo, q.toast)} role="status" data-qe-toast="">
              <span style={toast.action ? undefined : { padding: "14px 0" }}>{toast.text}</span>
              {toast.action ? (
                <button
                  type="button"
                  onClick={() => {
                    window.clearTimeout(timer.current);
                    setToast(null);
                    toast.action?.run();
                  }}
                >
                  {toast.action.label}
                </button>
              ) : null}
            </div>
          </div>,
          document.body,
        )
      : null;
  return { show, node };
}
