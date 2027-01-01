"use client";

import { Lock } from "lucide-react";
import { useState } from "react";
import styles from "@/components/client-pages/client-pages.module.css";
import { clientLinkCopy } from "@/lib/client-link-i18n";
import { followStripeCheckoutUrl } from "@/lib/meta-pixel";
import { upsellPageCopy } from "@/lib/order-upsell-i18n";
import { dealerConsentErrorText, dealerConsentText, guardDealerConsent } from "@/lib/dealer-data-consent";
import { DealerConsentField } from "@/components/dealer-consent/DealerConsentField";

export function OrderUpsellPayButton({
  token,
  label,
  lang = "lv",
  requireDealerConsent = false,
}: {
  token: string;
  label: string;
  lang?: string;
  /** MINI -> dīlera dati (Nils 02.12, «A»): ķeksis obligāts; poga klikšķināma, bez ķekša rāda kļūdu (03.12). */
  requireDealerConsent?: boolean;
}) {
  const c = upsellPageCopy(lang);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);
  /** Klikšķi bez ķekša (Nils 03.12): >0 - kļūdas stāvoklis; atzīmējot - 0. */
  const [consentErrorTick, setConsentErrorTick] = useState(0);

  return (
    <div>
      {requireDealerConsent ? (
        <div>
          <DealerConsentField
            tone="dark"
            className={styles.dealerConsent}
            checked={consent}
            text={dealerConsentText(lang)}
            errorText={dealerConsentErrorText(lang)}
            errorTick={consentErrorTick}
            onChange={(checked) => {
              setConsent(checked);
              if (checked) setConsentErrorTick(0);
            }}
          />
        </div>
      ) : null}
      <button
        type="button"
        disabled={busy}
        className={`${styles.cta}${requireDealerConsent && !consent ? " opacity-80" : ""}`}
        onClick={() => {
          const ok = guardDealerConsent({
            required: requireDealerConsent,
            checked: consent,
            onMissing: () => setConsentErrorTick((t) => t + 1),
            proceed: () => undefined,
          });
          if (!ok) return;
          setBusy(true);
          setError(null);
          void fetch("/api/checkout/upsell", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ token, lang, ...(requireDealerConsent && consent ? { dealerConsent: 1 } : {}) }),
          })
            .then(async (res) => {
              const data = (await res.json().catch(() => ({}))) as {
                url?: string;
                eventId?: string;
                value?: number;
                error?: string;
              };
              if (!res.ok || !followStripeCheckoutUrl(data)) {
                setError(c.errOpen);
                setBusy(false);
                return;
              }
            })
            .catch(() => {
              setError(c.errNetwork);
              setBusy(false);
            });
        }}
      >
        {busy ? c.opening : label}
      </button>
      <p className={styles.secure}>
        <Lock aria-hidden />
        {clientLinkCopy(lang).secure}
      </p>
      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
