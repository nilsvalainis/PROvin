"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

type AdminVinHandoffValue = {
  vin: string;
  setVin: (next: string) => void;
  /** 22.12: «Pārbaudi VIN pirms pirkuma…» (`lib/vin-purchase-check.ts`); tukšs - nav ko brīdināt. */
  purchaseWarning: string;
  setPurchaseWarning: (next: string) => void;
};

const AdminVinHandoffContext = createContext<AdminVinHandoffValue | null>(null);

export function AdminVinHandoffProvider({ children }: { children: ReactNode }) {
  const [vin, setVinState] = useState("");
  const setVin = useCallback((next: string) => {
    setVinState(next.replace(/[\s-]/g, "").toUpperCase());
  }, []);
  const [purchaseWarning, setPurchaseWarning] = useState("");
  const value = useMemo(() => ({ vin, setVin, purchaseWarning, setPurchaseWarning }), [vin, setVin, purchaseWarning]);
  return <AdminVinHandoffContext.Provider value={value}>{children}</AdminVinHandoffContext.Provider>;
}

export function useAdminVinHandoff(): AdminVinHandoffValue | null {
  return useContext(AdminVinHandoffContext);
}

/** VIN brīdinājums pie maksas pogām (tikai, ja ir pretruna). */
export function AdminVinPurchaseWarning() {
  const text = useAdminVinHandoff()?.purchaseWarning ?? "";
  if (!text) return null;
  return (
    <p
      role="alert"
      data-vin-purchase-warning
      className="mb-2 rounded-md border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] font-medium text-amber-950"
    >
      {text}
    </p>
  );
}
