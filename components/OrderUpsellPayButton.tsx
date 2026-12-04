"use client";

import { useState } from "react";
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
        <div className="mb-4">
          <DealerConsentField
            tone="light"
            className={`flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-sm leading-relaxed text-neutral-700 ${consent ? "border-neutral-400" : "border-neutral-300"}`}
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
        className={`inline-flex rounded-full bg-[#0061D2] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60 ${requireDealerConsent && !consent ? "opacity-80" : ""}`}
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
      {error ? <p className="mt-3 text-sm text-red-700">{error}</p> : null}
    </div>
  );
}
