"use client";

import { useId, useState } from "react";
import type { UrgentProduct, UrgentQuote } from "@/lib/urgent-order";
import { formatUrgentEur, getUrgentCopy, urgentWhen } from "@/lib/urgent-order-copy";
import styles from "./urgent-addon-row.module.css";

type Props = {
  product: UrgentProduct;
  /** `null` - šobrīd nepieejams (izslēgts, limits, nakts): paliek tikai parastais termiņš. */
  quote: Pick<UrgentQuote, "priceCents" | "deadlineIso"> | null;
  nowMs: number;
  selected: boolean;
  onSelect: (selected: boolean) => void;
  locale: string;
};

/**
 * Izvēlētā produkta termiņš un «Steidzami» piemaksa (Nils 30.12, makets v7).
 * Tikai izskats: cenu un termiņu dod `quote`, izvēli tur vecāks - izkārtojumu var mainīt, neaiztiekot loģiku.
 */
export function UrgentAddonRow({ product, quote, nowMs, selected, onSelect, locale }: Props) {
  const copy = getUrgentCopy(locale);
  const uid = useId();
  const [infoOpen, setInfoOpen] = useState(false);
  const standard = (
    <p className={styles.term} data-urgent-standard>
      {copy.standard[product]}
    </p>
  );
  if (!quote) return <div className={styles.box}>{standard}</div>;
  return (
    <div className={styles.box} data-urgent-row data-selected={selected || undefined}>
      {standard}
      <div className={styles.row}>
        <label className={styles.pick}>
          <input
            type="checkbox"
            name="urgent"
            className={styles.input}
            checked={selected}
            onChange={(e) => onSelect(e.target.checked)}
            aria-describedby={`${uid}-when`}
          />
          <span className={styles.name}>{copy.name}</span>
        </label>
        <button
          type="button"
          className={styles.info}
          aria-label={copy.infoAria}
          aria-expanded={infoOpen}
          aria-controls={`${uid}-info`}
          onClick={() => setInfoOpen((v) => !v)}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
            <circle cx="12" cy="12" r="9" />
            <path d="M12 11v5M12 7.8v.1" />
          </svg>
        </button>
        <span className={styles.price}>+{formatUrgentEur(quote.priceCents, locale)}</span>
      </div>
      <p id={`${uid}-when`} className={styles.when} aria-live="polite">
        {copy.receive(urgentWhen(quote.deadlineIso, nowMs, locale))}
      </p>
      <p id={`${uid}-info`} className={styles.when} hidden={!infoOpen}>
        {copy.info[product]}
      </p>
    </div>
  );
}
