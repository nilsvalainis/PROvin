"use client";

import { useState } from "react";
import { useUrgentAvailability } from "@/hooks/useUrgentAvailability";
import type { UrgentProduct, UrgentQuote } from "@/lib/urgent-order";
import { formatUrgentEur, getUrgentCopy, urgentWhen } from "@/lib/urgent-order-copy";
import styles from "./urgent-addon.module.css";

type Props = {
  product: UrgentProduct;
  initialQuote: UrgentQuote;
  initialNowMs: number;
  /** Vēlāks termiņš vairs nav ātrāks par parasto - tad nepiedāvā. */
  usefulUntilMs: number;
  locale: string;
};

export function UrgentAddonCard({ product, initialQuote, initialNowMs, usefulUntilMs, locale }: Props) {
  const copy = getUrgentCopy(locale);
  const { availability, nowMs, refresh } = useUrgentAvailability();
  const [closed, setClosed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const quote = availability ? availability[product] : initialQuote;
  const refMs = availability ? nowMs : initialNowMs;
  if (closed || !quote || Date.parse(quote.deadlineIso) >= usefulUntilMs) {
    // Kļūdas teksts («vairs nepieņemam») paliek redzams arī tad, kad piedāvājuma vairs nav.
    return error && !closed ? (
      <p className={styles.error} role="alert">
        {error}
      </p>
    ) : null;
  }

  const order = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/checkout/urgent-addon", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locale, urgentDeadline: quote.deadlineIso }),
      });
      const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string; code?: string };
      if (res.ok && data.url) {
        window.location.href = data.url;
        return;
      }
      if (data.code === "already_paid") {
        window.location.reload();
        return;
      }
      setError(data.error ?? copy.addon.error);
      await refresh();
    } catch {
      setError(copy.addon.error);
    }
    setBusy(false);
  };

  return (
    <section className={styles.card} data-urgent-addon="offer">
      <h2 className={styles.title}>{copy.addon.title}</h2>
      <p className={styles.line} aria-live="polite">
        {copy.addon.line[product](urgentWhen(quote.deadlineIso, refMs, locale))}
      </p>
      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
      <button type="button" className={`${styles.cta} provin-press`} onClick={() => void order()} disabled={busy}>
        {copy.addon.button(formatUrgentEur(quote.priceCents, locale))}
      </button>
      <button type="button" className={styles.decline} onClick={() => setClosed(true)}>
        {copy.addon.decline}
      </button>
    </section>
  );
}
