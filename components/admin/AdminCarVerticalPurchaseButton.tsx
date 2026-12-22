"use client";

import { adminProBtn } from "@/lib/admin-pro-tones";
import { paidConfirmText } from "@/lib/vin-purchase-check";
import { useAdminVinHandoff } from "@/components/admin/AdminVinHandoffContext";
import {
  CARVERTICAL_PURCHASE_CONFIRM_LV,
  purchaseCarVerticalReport,
} from "@/lib/carvertical-purchase";
import { isValidVin, normalizeVin } from "@/lib/order-field-validation";

type Props = {
  disabled?: boolean;
  readOnly?: boolean;
};

/**
 * Pēc `confirm` atver CarVertical pirkuma cilni ar userscript karogu.
 * Bez apstiprinājuma nenotiek. Pēc apstiprinājuma skripts iziet checkout
 * soļus (mērķa aptauja, uznirstošie, saglabātā apmaksa). 3-D Secure paliek operatoram.
 */
export function openCarVerticalPurchaseTab(vin: string, vinWarning = ""): boolean {
  const clean = normalizeVin(vin);
  if (!isValidVin(clean)) return false;
  if (!window.confirm(paidConfirmText(CARVERTICAL_PURCHASE_CONFIRM_LV, vinWarning))) return false;
  const result = purchaseCarVerticalReport({ vin: clean, explicitOperatorConfirm: true });
  if (!result.ok) return false;
  const a = document.createElement("a");
  a.href = result.href;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  a.dataset.provinHandoffVin = result.vin;
  a.dataset.provinCarverticalPurchase = "1";
  document.body.appendChild(a);
  a.click();
  a.remove();
  return true;
}

/**
 * Vienīgā admin poga, kas pēc apstiprinājuma atver CarVertical pirkumu.
 * MENU / VIN scan priekšskatījums / AutoDNA virsraksts vairs nespied pirkuma pogu.
 */
export function AdminCarVerticalPurchaseButton({ disabled, readOnly }: Props) {
  const handoff = useAdminVinHandoff();
  const vin = normalizeVin(handoff?.vin ?? "");
  const ready = isValidVin(vin);

  const onBuy = () => {
    if (disabled || readOnly || !ready) return;
    openCarVerticalPurchaseTab(vin, handoff?.purchaseWarning);
  };

  return (
    <div className="mb-2">
      <button
        type="button"
        disabled={disabled || readOnly || !ready}
        onClick={onBuy}
        className={adminProBtn("money")}
      >
        Pirkt CarVertical atskaiti
      </button>
      <p className="mt-1 text-[10px] leading-snug text-slate-500">
        Maksas. Tikai pēc apstiprinājuma. Bezmaksas paliek jau nopirktās atskaites
        pārbaude; VIN scan un AutoDNA to vairs nepērk.
      </p>
    </div>
  );
}
