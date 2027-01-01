"use client";

import { Lock } from "lucide-react";
import Link from "next/link";
import { useMemo, useState, type FormEvent } from "react";
import { ClientPageTitle } from "@/components/client-pages/ClientPageShell";
import styles from "@/components/client-pages/client-pages.module.css";
import { clientProductPitch } from "@/lib/client-page-copy";
import { formatClientLinkAmount, formatClientLinkExpiryLong } from "@/lib/client-link";
import type { BusinessLinkPublicView } from "@/lib/business-link";
import {
  VIN_INCOMPLETE_LENGTH_ERROR_LV,
  getVinOrPlateErrorKind,
  isValidVin,
  normalizeVin,
  sanitizeVinInput,
} from "@/lib/order-field-validation";
import { followStripeCheckoutUrl, trackMetaLead } from "@/lib/meta-pixel";

const fieldError: Record<string, string> = {
  email: "Lauks nav aizpildīts pareizi.",
  vin: "Lūdzu, ievadiet derīgu VIN kodu (17 zīmes) vai valsts numurzīmi (3-6 zīmes).",
  vin_length: VIN_INCOMPLETE_LENGTH_ERROR_LV,
  vin_locked: "Šī saite ir paredzēta tikai norādītajam auto.",
  listing: "Lūdzu, ievadiet derīgu saiti uz sludinājumu.",
  phone: "Lūdzu, ievadiet tālruņa numuru ar vismaz 8 cipariem.",
  consent: "Lai turpinātu uz apmaksu, atzīmējiet apstiprinājumu (noteikumi, privātuma politika, pilnvarojums un atteikuma tiesības).",
  rate_limited: "Pārāk daudz pieprasījumu. Uzgaidiet īsu brīdi un mēģiniet vēlreiz.",
  not_found: "Saite nav derīga.",
  stripe_config: "Apmaksa šobrīd nav pieejama. Mēģiniet vēlāk.",
  session_failed: "Neizdevās sagatavot apmaksu. Mēģiniet vēlreiz.",
  network: "Tīkla kļūda. Mēģiniet vēlreiz.",
};

export function BusinessLinkForm({ token, view }: { token: string; view: BusinessLinkPublicView }) {
  const [email, setEmail] = useState(view.prefillEmail);
  /** Ja saitē ir VIN, tas ir fiksēts: šo saiti nevar izmantot citam auto. */
  const vinLocked = Boolean(view.prefillVin);
  const [vin, setVin] = useState(view.prefillVin);
  const [listingUrl, setListingUrl] = useState("");
  const [phone, setPhone] = useState(view.prefillPhone);
  const [companyName, setCompanyName] = useState("");
  const [companyReg, setCompanyReg] = useState("");
  const [companyAddress, setCompanyAddress] = useState("");
  const [consent, setConsent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sample = clientProductPitch("business", view.productName, "lv");
  const until = formatClientLinkExpiryLong(view.expiresAt);
  const amount = formatClientLinkAmount(view.amountCents);
  const vinHint = useMemo(() => {
    const n = normalizeVin(vin);
    return `${Math.min(n.length, 17)}/17`;
  }, [vin]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const n = sanitizeVinInput(vin);
    const kind = getVinOrPlateErrorKind(n);
    if (kind) {
      setError(kind === "vinLength" ? VIN_INCOMPLETE_LENGTH_ERROR_LV : fieldError.vin);
      return;
    }
    setLoading(true);
    try {
      if (isValidVin(n) || n.length >= 3) trackMetaLead();
      const res = await fetch("/api/business-link/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          email,
          vin: n,
          listingUrl,
          phone,
          companyName,
          companyReg,
          companyAddress,
          withdrawalConsent: consent,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        url?: string;
        eventId?: string;
        value?: number;
        error?: string;
      };
      if (!res.ok || !followStripeCheckoutUrl(data)) {
        setError(fieldError[data.error ?? ""] ?? fieldError.session_failed);
      }
    } catch {
      setError(fieldError.network);
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={(e) => void onSubmit(e)} className={`${styles.split} ${styles.splitTop}`}>
      <div>
        <ClientPageTitle text={view.productName} />
        <p className={styles.rating}>
          <i aria-hidden>★</i> <b>5,0</b> Google
        </p>
      </div>
      <div>
        <div className={styles.card}>
          <div className={styles.product}>
            <b>{view.productName}</b>
            <span className={styles.price}>
              <span className={styles.srOnly}>Kopā apmaksai </span>
              {amount}
            </span>
          </div>
          <label className={styles.field}>
            <span className={styles.label}>
              E-pasts
            </span>
            <input
              className={styles.input}
              type="email"
              autoComplete="email"
              inputMode="email"
              placeholder="epasts@piemers.lv"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <label className={styles.field}>
            <span className={styles.label}>
              VIN kods
              <span className={styles.hint}>{vinLocked ? "Saite ir piesaistīta šim auto" : vinHint}</span>
            </span>
            <input
              className={`${styles.input} ${styles.upper}`}
              type="text"
              autoComplete="off"
              spellCheck={false}
              placeholder="WVWZZZ3CZJE123456"
              value={vin}
              readOnly={vinLocked}
              onChange={(e) => {
                if (!vinLocked) setVin(sanitizeVinInput(e.target.value));
              }}
              onPaste={(e) => {
                e.preventDefault();
                if (!vinLocked) setVin(sanitizeVinInput(e.clipboardData.getData("text")));
              }}
            />
          </label>
          <label className={styles.field}>
            <span className={styles.label}>
              Sludinājuma saite (neobligāti)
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
          <label className={styles.field}>
            <span className={styles.label}>
              Tālrunis (neobligāti)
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
          <p className={styles.groupTitle}>Rēķina rekvizīti (neobligāti)</p>
          <label className={styles.field}>
            <span className={styles.label}>
              Uzņēmums
            </span>
            <input
              className={styles.input}
              autoComplete="organization"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
            />
          </label>
          <label className={styles.field}>
            <span className={styles.label}>
              Reģ. nr.
            </span>
            <input
              className={styles.input}
              autoComplete="off"
              value={companyReg}
              onChange={(e) => setCompanyReg(e.target.value)}
            />
          </label>
          <label className={styles.field}>
            <span className={styles.label}>
              Juridiskā adrese
            </span>
            <input
              className={styles.input}
              autoComplete="street-address"
              value={companyAddress}
              onChange={(e) => setCompanyAddress(e.target.value)}
            />
          </label>
          <label className={styles.consent}>
            <input type="checkbox" className={styles.box} checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            <span>
              Apstiprinu, ka esmu iepazinies ar{" "}
              <Link href="/lv/lietosanas-noteikumi" target="_blank">
                Lietošanas noteikumiem
              </Link>{" "}
              un{" "}
              <Link href="/lv/privatuma-politika" target="_blank">
                Privātuma politiku
              </Link>
              , pilnvaroju PROVIN iegūt transportlīdzekļa datus manā vārdā, piekrītu digitālā pakalpojuma tūlītējai izpildei un apzinos, ka zaudēju atteikuma tiesības, kad izpilde ir sākusies.
            </span>
          </label>
          {error ? (
            <p className={styles.error} role="alert">
              {error}
            </p>
          ) : null}
          <button type="submit" disabled={loading} className={styles.cta}>
            {loading ? "Sagatavo…" : `Maksāt ${amount}`}
          </button>
          <p className={styles.secure}>
            <Lock aria-hidden />
            Droša apmaksa ar Stripe
          </p>
          {sample ? (
            <a className={styles.link} href={sample.sampleHref} target="_blank" rel="noopener">
              {sample.sampleLabel} (PDF)
            </a>
          ) : null}
        </div>
        <p className={styles.fine}>Personīga, vienreizēja saite. Derīga līdz {until}.</p>
      </div>
    </form>
  );
}
