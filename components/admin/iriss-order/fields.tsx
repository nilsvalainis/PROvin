"use client";

/** IRISS pasūtījuma lauki iOS slāņa izskatā (components/admin/ios). Etiķete ir arī aria-label: pēc tās pēc izveides atjauno fokusu. */

import { useId, useState, type HTMLAttributes, type InputHTMLAttributes, type ReactNode } from "react";
import { cx, iosStyles as s } from "@/components/admin/ios/ui";
import o from "./order.module.css";

function Label({ children, missing, htmlFor }: { children: ReactNode; missing?: boolean; htmlFor?: string }) {
  const body = (
    <>
      {children}
      {missing ? <b> - trūkst</b> : null}
    </>
  );
  return htmlFor ? (
    <label className={o.lab} htmlFor={htmlFor}>
      {body}
    </label>
  ) : (
    <span className={o.lab}>{body}</span>
  );
}

export function TextField({
  label,
  value,
  onChange,
  missing,
  warning,
  field,
  end,
  ...input
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  missing?: boolean;
  warning?: string | null;
  field?: string;
  end?: ReactNode;
} & Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange">) {
  const id = useId();
  // Kamēr raksta, vēl nav kļūda.
  const [typing, setTyping] = useState(false);
  const note = typing ? null : warning;
  return (
    <div className={s.field} data-field={field}>
      <div className={s.main}>
        <Label htmlFor={id} missing={missing}>
          {label}
        </Label>
        <input id={id} aria-label={label} autoComplete="off" className={s.fieldIn} value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={note ? true : undefined} onFocus={() => setTyping(true)} onBlur={() => setTyping(false)} {...input} />
        {note ? <p className={o.warn}>{note}</p> : null}
      </div>
      {end}
    </div>
  );
}

export function AreaField({ label, value, onChange, field, rows = 3 }: { label: string; value: string; onChange: (value: string) => void; field?: string; rows?: number }) {
  const id = useId();
  return (
    <div className={cx(s.field, o.fieldCol)} data-field={field}>
      <Label htmlFor={id}>{label}</Label>
      <textarea id={id} aria-label={label} rows={rows} className={cx(s.fieldIn, o.area)} value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

export function RangeField({
  label,
  name,
  from,
  to,
  onFrom,
  onTo,
  missing,
  error,
  field,
  inputMode = "numeric",
}: {
  /** Ar mērvienību: «Nobraukums, km». */
  label: string;
  /** Ekrāna lasītājam un fokusa atjaunošanai: «Nobraukums no» / «Nobraukums līdz». */
  name: string;
  from: string;
  to: string;
  onFrom: (value: string) => void;
  onTo: (value: string) => void;
  missing?: boolean;
  error?: string | null;
  field?: string;
  inputMode?: HTMLAttributes<HTMLInputElement>["inputMode"];
}) {
  const a = useId();
  const b = useId();
  // Kamēr raksta («20» ceļā uz «2018»), vēl nav kļūda.
  const [typing, setTyping] = useState(false);
  const note = typing ? null : error;
  return (
    <div className={s.field} data-field={field} onFocus={() => setTyping(true)} onBlur={() => setTyping(false)}>
      <div className={o.pair}>
        <div className={s.main}>
          <Label htmlFor={a} missing={missing}>
            {label}, no
          </Label>
          <input id={a} aria-label={`${name} no`} autoComplete="off" inputMode={inputMode} className={s.fieldIn} value={from} aria-invalid={note ? true : undefined} onChange={(e) => onFrom(e.target.value)} />
        </div>
        <div className={s.main}>
          <Label htmlFor={b}>līdz</Label>
          <input id={b} aria-label={`${name} līdz`} autoComplete="off" inputMode={inputMode} className={s.fieldIn} value={to} aria-invalid={note ? true : undefined} onChange={(e) => onTo(e.target.value)} />
        </div>
        {note ? <p className={o.warn}>{note}</p> : null}
      </div>
    </div>
  );
}

export type Choice = { value: string; label: string; on: boolean };

/** Izvēles pogas: viena vai vairākas (stāvokli nosaka `on`). Vecais teksts, ko pogas nesaprot, paliek redzams. */
export function ChoiceField({
  label,
  options,
  onPick,
  missing,
  custom,
  field,
}: {
  label: string;
  options: readonly Choice[];
  onPick: (option: Choice) => void;
  missing?: boolean;
  custom?: string;
  field?: string;
}) {
  return (
    <div className={cx(s.field, o.fieldCol)} role="group" aria-label={label} data-field={field}>
      <Label missing={missing}>{label}</Label>
      <div className={o.opts}>
        {options.map((opt) => (
          <button key={opt.value || "none"} type="button" aria-pressed={opt.on} className={cx(o.opt, opt.on && o.optOn)} onClick={() => onPick(opt)}>
            {opt.label}
          </button>
        ))}
      </div>
      {custom ? <p className={o.warn}>Ierakstīts: {custom}</p> : null}
    </div>
  );
}
