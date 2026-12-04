"use client";

import { useLayoutEffect, useRef, type ChangeEvent, type KeyboardEvent } from "react";

/**
 * Viena teksta lauks, kas aug līdz ar saturu (03.12, Nils: «uzspiežot laukam jāredz VISS teksts»):
 * garš teksts pārnesas nākamajā rindā, nevis slēpjas aiz lauka malas. Enter netiek ievadīts (lauks ir vienrindas dati).
 */
export function AdminAutoGrowField({
  value,
  onChange,
  onBlur,
  className = "",
  disabled,
  placeholder,
  id,
  name,
  "aria-label": ariaLabel,
}: {
  value: string;
  onChange: (next: string) => void;
  onBlur?: () => void;
  className?: string;
  disabled?: boolean;
  placeholder?: string;
  id?: string;
  name?: string;
  "aria-label"?: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);
  return (
    <textarea
      ref={ref}
      rows={1}
      id={id}
      name={name}
      value={value}
      disabled={disabled}
      placeholder={placeholder}
      aria-label={ariaLabel}
      spellCheck={false}
      onBlur={onBlur}
      className={`block resize-none overflow-hidden leading-snug ${className}`}
      onKeyDown={(e: KeyboardEvent<HTMLTextAreaElement>) => {
        if (e.key === "Enter") e.preventDefault();
      }}
      onChange={(e: ChangeEvent<HTMLTextAreaElement>) => onChange(e.target.value.replace(/[\r\n]+/g, " "))}
    />
  );
}

/**
 * Garās vērtības pēc noklusējuma aizņem vairāk kolonnu (prod dati: p50 ≈ 10, p90 ≈ 29, max 121 simbols).
 * `cols` - cik kolonnu režģī; atgriež Tailwind klasi.
 */
export function longValueSpanClass(value: string, cols: 4 | 6): string {
  const n = value.trim().length;
  if (cols === 4) {
    if (n > 60) return "col-span-2 @xl:col-span-4";
    if (n > 24) return "col-span-2";
    return "";
  }
  if (n > 60) return "col-span-2 @xl:col-span-6";
  if (n > 40) return "col-span-2 @xl:col-span-3";
  if (n > 20) return "col-span-2";
  return "";
}
