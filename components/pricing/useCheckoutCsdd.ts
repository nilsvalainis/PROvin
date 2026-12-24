"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  CHECKOUT_CSDD_UNKNOWN,
  checkoutCsddDelayMs,
  parseCheckoutCsddResponse,
  type CheckoutCsddInfo,
} from "@/lib/checkout-vin-notice";
import {
  MINI_CSDD_LOOKUP_TIMEOUT_MS,
  parseMiniCsddVariantResponse,
  type MiniCsddModalVariant,
} from "@/lib/mini-csdd-eligibility";
import { isValidVinOrPlate, normalizeVin } from "@/lib/order-field-validation";

type Lookup = { variant: MiniCsddModalVariant; csdd: CheckoutCsddInfo };
const SILENT: Lookup = { variant: "normal", csdd: CHECKOUT_CSDD_UNKNOWN };

async function requestLookup(vin: string, hint: boolean): Promise<Lookup> {
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), MINI_CSDD_LOOKUP_TIMEOUT_MS + 500);
  try {
    const res = await fetch("/api/checkout/mini-csdd", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ vin, ...(hint ? { hint: true } : {}) }),
      signal: ctrl.signal,
    });
    const data: unknown = await res.json().catch(() => ({}));
    return { variant: parseMiniCsddVariantResponse(data), csdd: parseCheckoutCsddResponse(data) };
  } catch {
    return SILENT;
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * CSDD atbilde par ievadīto VIN / numurzīmi. Fonā: pasūtīšanu nekad neaiztur, kļūda vai noildze = klusums.
 * MINI apstiprinājuma logs lieto to pašu pieprasījumu (viens VIN - viens zvans).
 */
export function useCheckoutCsdd(vinInput: string) {
  const vin = normalizeVin(vinInput);
  const cache = useRef(new Map<string, Promise<Lookup>>());
  const [shown, setShown] = useState<{ vin: string; csdd: CheckoutCsddInfo } | null>(null);

  const lookup = useCallback((v: string, hint: boolean): Promise<Lookup> => {
    const hit = cache.current.get(v);
    if (hit) return hit;
    const p = requestLookup(v, hint).then((r) => {
      if (r.csdd.status === "unknown") cache.current.delete(v);
      return r;
    });
    cache.current.set(v, p);
    return p;
  }, []);

  useEffect(() => {
    if (!isValidVinOrPlate(vin)) return;
    let alive = true;
    const timer = window.setTimeout(() => {
      void lookup(vin, true).then((r) => {
        if (alive) setShown({ vin, csdd: r.csdd });
      });
    }, checkoutCsddDelayMs(vin));
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [lookup, vin]);

  /** MINI loga variants; ja fona pieprasījums neko neuzzināja, prasa vēlreiz. */
  const miniVariant = useCallback(async (): Promise<MiniCsddModalVariant> => {
    const pending = cache.current.get(vin);
    if (pending) {
      const r = await pending;
      if (r.csdd.status !== "unknown") return r.variant;
    }
    return (await lookup(vin, false)).variant;
  }, [lookup, vin]);

  return { csdd: shown && shown.vin === vin ? shown.csdd : null, miniVariant };
}
