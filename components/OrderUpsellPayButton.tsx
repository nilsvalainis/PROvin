"use client";

import { useState } from "react";
import { followStripeCheckoutUrl } from "@/lib/meta-pixel";
import { upsellPageCopy } from "@/lib/order-upsell-i18n";
import { dealerConsentText } from "@/lib/dealer-data-consent";

export function OrderUpsellPayButton({
  token,
  label,
  lang = "lv",
  requireDealerConsent = false,
}: {
  token: string;
  label: string;
  lang?: string;
  /** MINI -> dīlera dati (Nils 02.12, «A»): bez ķekša poga neaktīva. */
  requireDealerConsent?: boolean;
}) {
  const c = upsellPageCopy(lang);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);

  return (
    <div>
      {requireDealerConsent ? (
        <label
          data-dealer-consent
          className={`mb-4 flex cursor-pointer items-start gap-2.5 rounded-xl border px-3 py-2.5 text-sm leading-relaxed text-neutral-700 ${consent ? "border-emerald-400" : "border-neutral-300"}`}
        >
          <input
            type="checkbox"
            className="mt-0.5 h-[18px] w-[18px] flex-none accent-[#0061D2]"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
          />
          <span>{dealerConsentText(lang)}</span>
        </label>
      ) : null}
      <button
        type="button"
        disabled={busy || (requireDealerConsent && !consent)}
        className="inline-flex rounded-full bg-[#0061D2] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
        onClick={() => {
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
