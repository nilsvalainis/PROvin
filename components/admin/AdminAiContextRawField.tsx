"use client";

import { useLayoutEffect, useRef } from "react";

import { AdminFieldResetButton } from "@/components/admin/AdminFieldResetButton";
import {
  AI_CONTEXT_RAW_FIELD_LABEL,
  AI_CONTEXT_RAW_MAX_LEN,
} from "@/lib/admin-ai-context-raw";

const inp =
  "min-w-0 w-full rounded-md border border-slate-200 bg-white px-2 py-1.5 text-[11px] leading-snug text-[var(--color-apple-text)] placeholder:text-slate-400 focus:border-[var(--color-provin-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--color-provin-accent)]/25";

type Props = {
  value: string;
  onChange: (next: string) => void;
  readOnly?: boolean;
  disabled?: boolean;
  id?: string;
  ariaLabel?: string;
};

export function AdminAiContextRawField({
  value,
  onChange,
  readOnly = false,
  disabled = false,
  id,
  ariaLabel,
}: Props) {
  const taRef = useRef<HTMLTextAreaElement | null>(null);
  // Auto-augšana: lauks aug līdz ievadītā teksta augstumam, ievadīto tekstu nekad neslēpj.
  useLayoutEffect(() => {
    const el = taRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);

  // 03.12 (Nils, audita 5. punkts B): virsraksts un lauks vienā rindā (telefonā zem virsraksta).
  return (
    <div className="mt-2 flex min-w-0 flex-col gap-1 border-t border-slate-200/80 pt-2 md:flex-row md:items-start md:gap-3">
      <div className="flex items-center justify-between gap-2 md:w-[9.5rem] md:shrink-0 md:pt-2">
        <p className="text-[10px] font-medium uppercase leading-tight tracking-wide text-slate-500">
          {AI_CONTEXT_RAW_FIELD_LABEL}
        </p>
        {!readOnly ? (
          <AdminFieldResetButton
            className="md:hidden max-md:h-11 max-md:w-11"
            disabled={disabled || !value.trim()}
            title="Nodzēst AI kontekstu"
            onClick={() => onChange("")}
          />
        ) : null}
      </div>
      <div className="min-w-0 flex-1">
        {readOnly ? (
          <div className="whitespace-pre-wrap rounded-md border border-slate-200/90 bg-slate-50/70 px-2 py-1.5 text-[11px] text-[var(--color-apple-text)]">
            {value.trim() ? value : <span className="text-slate-400">-</span>}
          </div>
        ) : (
          <textarea
            ref={taRef}
            id={id}
            rows={1}
            className={`${inp} min-h-[34px] resize-none overflow-hidden max-md:min-h-[44px]`}
            value={value}
            disabled={disabled}
            maxLength={AI_CONTEXT_RAW_MAX_LEN}
            placeholder="Papildu piezīmes, fragmenti, avotu atšķirības - tikai AI kontekstam…"
            onChange={(e) => onChange(e.target.value.slice(0, AI_CONTEXT_RAW_MAX_LEN))}
            aria-label={ariaLabel ?? AI_CONTEXT_RAW_FIELD_LABEL}
          />
        )}
      </div>
      {!readOnly ? (
        <AdminFieldResetButton
          className="mt-1.5 max-md:hidden"
          disabled={disabled || !value.trim()}
          title="Nodzēst AI kontekstu"
          onClick={() => onChange("")}
        />
      ) : null}
    </div>
  );
}
