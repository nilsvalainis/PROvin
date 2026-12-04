"use client";

import { UI_ASYNC_RETRY_LABEL } from "@/lib/ui-async-retry";

const proRetryBtn =
  "inline-flex min-h-[40px] items-center justify-center rounded-xl border border-slate-200/90 bg-white px-4 py-2 text-[13px] font-semibold text-[var(--color-apple-text)] shadow-sm transition hover:border-slate-300 hover:bg-slate-50";

/** Kļūdas rinda ar «Mēģināt vēlreiz» - tikai esošie admin / IRISS / B2B stili. */
export function UiAsyncRetryAlert({
  message,
  onRetry,
  variant = "pro",
  className = "",
}: {
  message: string;
  onRetry: () => void;
  variant?: "pro" | "iriss" | "b2b";
  className?: string;
}) {
  if (variant === "iriss") {
    return (
      <div
        className={`flex flex-wrap items-center gap-3 px-4 py-4 text-[13px] text-[var(--iriss-ink-2)] ${className}`}
        role="alert"
      >
        <span>{message}</span>
        <button
          type="button"
          onClick={onRetry}
          className="min-h-[44px] rounded-full border border-[var(--iriss-line)] px-4 text-[13px] font-medium text-[var(--iriss-ink)]"
        >
          {UI_ASYNC_RETRY_LABEL}
        </button>
      </div>
    );
  }

  if (variant === "b2b") {
    return (
      <div
        className={`mt-8 flex flex-wrap items-center gap-3 text-[0.8125rem] text-zinc-400 sm:text-[0.875rem] ${className}`}
        role="alert"
      >
        <span>{message}</span>
        <button
          type="button"
          onClick={onRetry}
          className="min-h-[44px] rounded-full border border-white/15 px-4 text-[13px] font-medium text-zinc-200"
        >
          {UI_ASYNC_RETRY_LABEL}
        </button>
      </div>
    );
  }

  return (
    <div
      className={`flex flex-wrap items-center gap-3 rounded-xl border border-red-200/80 bg-red-50/80 px-4 py-3 text-[13px] text-red-900 ${className}`}
      role="alert"
    >
      <span className="min-w-0 flex-1">{message}</span>
      <button type="button" onClick={onRetry} className={proRetryBtn}>
        {UI_ASYNC_RETRY_LABEL}
      </button>
    </div>
  );
}