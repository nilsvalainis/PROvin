"use client";

import { useEffect, useId, useRef, useState } from "react";
import styles from "./dealer-consent.module.css";

/**
 * Dīlera datu piekrišanas ķeksis ar kļūdas stāvokli (Nils 03.12, Baymard / NN-g / GOV.UK error pattern).
 * Pasūtīšanas poga paliek klikšķināma; klikšķis bez ķekša palielina `errorTick` -> sarkana apmale un fons,
 * kļūdas rinda ar mierīgu bultiņu uz augšu (norāda uz rūtiņu; teksts un bultiņa nav krāsaini), viegls «shake»,
 * fokuss un ritināšana uz ķeksi.
 * Atzīmējot ķeksi, kļūda pazūd uzreiz.
 */
export function DealerConsentField({
  tone,
  className,
  checkedClassName,
  checked,
  text,
  errorText,
  errorTick,
  onChange,
}: {
  /** dark - mājas lapas hero kartīte; light - piepirkuma lapa. */
  tone: "dark" | "light";
  /** Esošās kartītes klase (izskats bez kļūdas paliek kā bija). */
  className?: string;
  checkedClassName?: string;
  checked: boolean;
  text: string;
  errorText: string;
  /** 0 - nav kļūdas; katrs klikšķis bez ķekša +1 (atkārto animāciju un fokusu). */
  errorTick: number;
  onChange: (checked: boolean) => void;
}) {
  const errId = useId();
  const labelRef = useRef<HTMLLabelElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [shaking, setShaking] = useState(false);
  const showError = errorTick > 0 && !checked;

  useEffect(() => {
    if (errorTick <= 0) return;
    const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    inputRef.current?.focus({ preventScroll: true });
    labelRef.current?.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
    if (reduce) return;
    setShaking(false);
    const raf = window.requestAnimationFrame(() => setShaking(true));
    const t = window.setTimeout(() => setShaking(false), 450);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(t);
    };
  }, [errorTick]);

  const cls = [
    className,
    styles.field,
    tone === "dark" ? styles.dark : styles.light,
    checked ? checkedClassName : null,
    showError ? styles.error : null,
    showError && shaking ? styles.shake : null,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <>
      <label ref={labelRef} className={cls} data-dealer-consent data-consent-error={showError ? "1" : undefined}>
        <input
          ref={inputRef}
          type="checkbox"
          className={styles.box}
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          aria-invalid={showError ? true : undefined}
          aria-describedby={showError ? errId : undefined}
        />
        <span>{text}</span>
      </label>
      {showError ? (
        <p id={errId} role="alert" className={`${styles.errLine} ${tone === "dark" ? styles.dark : styles.light}`} data-consent-error-line>
          <svg
            className={styles.errIcon}
            viewBox="0 0 16 16"
            width="14"
            height="14"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden
            focusable="false"
            data-consent-error-arrow
          >
            <path d="M8 13.5V3M3.5 7.5 8 3l4.5 4.5" />
          </svg>
          <span>{errorText}</span>
        </p>
      ) : null}
    </>
  );
}
