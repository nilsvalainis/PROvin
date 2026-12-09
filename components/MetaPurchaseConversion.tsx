"use client";

import { useEffect } from "react";
import { PROVIN_CONSENT_UPDATED_EVENT } from "@/lib/cookie-consent";
import {
  hasPurchaseConversionFired,
  markPurchaseConversionFired,
} from "@/lib/browser-purchase-dedupe";
import { metaPurchaseStorageKey, trackMetaPurchase } from "@/lib/meta-pixel";
import { applyThanksSessionUrlCleanup, thanksUrlIsSafeForPixels } from "@/lib/thanks-session";

type Props = {
  transactionId: string;
  value: number;
};

/**
 * /paldies: one Purchase with eventID = Stripe checkout session id.
 * Only mounted when Stripe confirms paid. No UI.
 */
export function MetaPurchaseConversion({ transactionId, value }: Props) {
  useEffect(() => {
    if (!transactionId || !Number.isFinite(value) || value <= 0) return;

    const key = metaPurchaseStorageKey(transactionId);
    const tryFire = () => {
      if (typeof window === "undefined") return false;
      applyThanksSessionUrlCleanup(window.location.href);
      if (!thanksUrlIsSafeForPixels(window.location.href)) return false;
      const storage = typeof localStorage !== "undefined" ? localStorage : null;
      if (hasPurchaseConversionFired(storage, key)) return true;
      const ok = trackMetaPurchase({ eventId: transactionId, value });
      if (ok) markPurchaseConversionFired(storage, key);
      return ok;
    };

    if (tryFire()) return;

    const onConsent = () => {
      tryFire();
    };
    const interval = window.setInterval(() => {
      if (tryFire()) window.clearInterval(interval);
    }, 400);
    const stop = window.setTimeout(() => window.clearInterval(interval), 12_000);
    window.addEventListener(PROVIN_CONSENT_UPDATED_EVENT, onConsent);
    return () => {
      window.clearInterval(interval);
      window.clearTimeout(stop);
      window.removeEventListener(PROVIN_CONSENT_UPDATED_EVENT, onConsent);
    };
  }, [transactionId, value]);

  return null;
}
