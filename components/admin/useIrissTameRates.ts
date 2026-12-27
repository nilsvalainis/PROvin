"use client";

import { useEffect, useState } from "react";
import { defaultIrissTameCommissionSettings, parseIrissTameCommissionSettings, type IrissTameCommissionRates } from "@/lib/iriss-tame-commission";

/** Tāmes komisijas likmes no IRISS iestatījumiem; līdz ielādei un kļūdas gadījumā - noklusējums (1190 / 990 + 3,5 %). */
export function useIrissTameRates(): IrissTameCommissionRates {
  const [rates, setRates] = useState<IrissTameCommissionRates>(() => defaultIrissTameCommissionSettings());
  useEffect(() => {
    let cancel = false;
    void fetch("/api/admin/iriss-settings", { credentials: "include", cache: "no-store" })
      .then(async (res) => (res.ok ? res.json() : null))
      .then((body: unknown) => {
        if (cancel || !body) return;
        setRates(parseIrissTameCommissionSettings(body));
      })
      .catch(() => undefined);
    return () => {
      cancel = true;
    };
  }, []);
  return rates;
}
