"use client";

import { Check, Lock } from "lucide-react";
import Link from "next/link";
import { useMemo, useState, type FormEvent } from "react";
import {
  formatClientLinkAmount,
  formatClientLinkExpiryLong,
  type ClientLinkPublicView,
} from "@/lib/client-link";
import { ClientPageTitle } from "@/components/client-pages/ClientPageShell";
import styles from "@/components/client-pages/client-pages.module.css";
import { clientLinkCopy, clientLinkLegalHrefs } from "@/lib/client-link-i18n";
import { clientProductPitch } from "@/lib/client-page-copy";
import {
  getVinOrPlateErrorKind,
  isValidVin,
  normalizeVin,
  sanitizeVinInput,
} from "@/lib/order-field-validation";
import { DEALER_CONSENT_TEXT } from "@/lib/dealer-data-consent";
import { followStripeCheckoutUrl, trackMetaLead } from "@/lib/meta-pixel";


export function ClientLinkForm({ token, view }: { token: string; view: ClientLinkPublicView }) {
  const [email, setEmail] = useState(view.prefillEmail);
  const [vin, setVin] = useState(view.prefillVin);
  const [listingUrl, setListingUrl] = useState(view.prefillListingUrl);
  const [phone, setPhone] = useState(view.prefillPhone);
  const [consent, setConsent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const c = clientLinkCopy(view.lang);
  const fieldError: Record<string, string> = c.errors;
  const legal = clientLinkLegalHrefs(view.lang);
  const pitch = clientProductPitch(view.product, view.productName, view.lang);
  const until = formatClientLinkExpiryLong(view.expiresAt);
  const amount = formatClientLinkAmount(view.amountCents);
  const vinHint = useMemo(() => {
    const n = normalizeVin(vin);
    if (!n) return c.vinHint(0);
    if (isValidVin(n) && n.length === 17) return c.vinHint(17);
    return c.vinHint(Math.min(n.length, 17));
  }, [vin, c]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const n = sanitizeVinInput(vin);
      if (view.require.vin || n) {
        const kind = getVinOrPlateErrorKind(n);
        if (kind === "vinLength") {
          setError(fieldError.vin_length);
          setLoading(false);
          return;
        }
        if (kind) {
          setError(fieldError.vin);
          setLoading(false);
          return;
        }
      }
      if (isValidVin(n) || n.length >= 3) trackMetaLead();
      const res = await fetch("/api/client-link/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          email,
          vin: n,
          listingUrl,
          phone,
          withdrawalConsent: consent,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        url?: string;
        eventId?: string;
        value?: number;
        error?: string;
        message?: string;
      };
      if (!res.ok || !followStripeCheckoutUrl(data)) {
        setError(data.message || (fieldError[data.error ?? ""] ?? fieldError.session_failed));
        return;
      }
    } catch {
      setError(fieldError.network);
    } finally {
      setLoading(false);
    }
  }

  return (
    <form lang={view.lang} onSubmit={(e) => void onSubmit(e)} className={styles.split}>
      <div>
        <ClientPageTitle text={view.productName} />
        {pitch ? (
          <>
            <p className={styles.lead}>{pitch.lead}</p>
            <ul className={styles.points}>
              {pitch.points.map((p) => (
                <li key={p}>
                  <Check strokeWidth={2.4} aria-hidden />
                  {p}
                </li>
              ))}
            </ul>
          </>
        ) : null}
        <p className={styles.rating}>
          <i aria-hidden>★</i> <b>5,0</b> Google
        </p>
      </div>
      <div>
        <div className={styles.card}>
          <div className={styles.product}>
            <span>
              <b>{view.productName}</b>
              {pitch?.sub ? <small>{pitch.sub}</small> : null}
            </span>
            <span className={styles.price}>
              <span className={styles.srOnly}>{c.total} </span>
              {amount}
            </span>
          </div>
          {view.require.email ? (
            <label className={styles.field}>
              <span className={styles.label}>
                {c.email}
              </span>
              <input
                className={styles.input}
                type="email"
                autoComplete="email"
                inputMode="email"
                placeholder={c.emailPlaceholder}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
          ) : null}
          {view.require.phone ? (
            <label className={styles.field}>
              <span className={styles.label}>
                {c.phone}
              </span>
              <input
                className={styles.input}
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="+371 ..."
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </label>
          ) : null}
          {view.require.vin ? (
            <label className={styles.field}>
              <span className={styles.label}>
                {c.vin}
                <span className={styles.hint}>{vinHint}</span>
              </span>
              <input
                className={`${styles.input} ${styles.upper}`}
                type="text"
                autoComplete="off"
                spellCheck={false}
                placeholder="WVWZZZ3CZJE123456"
                value={vin}
                onChange={(e) => setVin(sanitizeVinInput(e.target.value))}
                onPaste={(e) => {
                  e.preventDefault();
                  setVin(sanitizeVinInput(e.clipboardData.getData("text")));
                }}
              />
            </label>
          ) : null}
          {view.require.listingUrl ? (
            <label className={styles.field}>
              <span className={styles.label}>
                {c.listing}
              </span>
              <input
                className={styles.input}
                type="url"
                inputMode="url"
                autoComplete="off"
                placeholder="https://..."
                value={listingUrl}
                onChange={(e) => setListingUrl(e.target.value)}
              />
            </label>
          ) : null}
          <label className={styles.consent}>
            <input type="checkbox" className={styles.box} checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            <span>
              {c.consent[0]}
              <Link href={legal.terms} target="_blank">
                {c.consent[1]}
              </Link>
              {c.consent[2]}
              <Link href={legal.privacy} target="_blank">
                {c.consent[3]}
              </Link>
              {c.consent[4]}
              {view.product === "dealer" ? <span className={styles.consentMore}>{DEALER_CONSENT_TEXT[view.lang]}</span> : null}
            </span>
          </label>
          {error ? (
            <p className={styles.error} role="alert">
              {error}
            </p>
          ) : null}
          <button type="submit" disabled={loading} className={styles.cta}>
            {loading ? c.submitting : `${c.submit} ${amount}`}
          </button>
          <p className={styles.secure}>
            <Lock aria-hidden />
            {c.secure}
          </p>
          {pitch ? (
            <a className={styles.link} href={pitch.sampleHref} target="_blank" rel="noopener">
              {pitch.sampleLabel} (PDF)
            </a>
          ) : null}
        </div>
        <p className={styles.fine}>{c.validUntil(until)}</p>
      </div>
    </form>
  );
}
