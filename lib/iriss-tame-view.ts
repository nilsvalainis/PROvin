/**
 * Izmaksu tāmes ievade no saglabātā melnraksta - viena vieta tāmes formai, PDF un pasūtījuma kartītei «Kopā klientam».
 * Aprēķins paliek `computeDzintarzemeTame`.
 */

import type { DzintarzemeTameInput } from "@/lib/dzintarzeme-tame-calculator";
import { parsePriceLike } from "@/lib/iriss-price-format";
import { defaultIrissDzintarzemeTameDraft, type IrissDzintarzemeTameDraft } from "@/lib/iriss-pasutijumi-types";

export function mergeIrissTameDraft(d: IrissDzintarzemeTameDraft | undefined): IrissDzintarzemeTameDraft {
  return { ...defaultIrissDzintarzemeTameDraft(), ...d };
}

export function parseTameEuro(s: string): number {
  return Math.max(0, parsePriceLike(s));
}

/** "1 078,00 €" - tūkstošu atstarpe arī 4 ciparu summām (lv-LV Intl to nedara). */
export function formatTameEur(n: number): string {
  const v = Number.isFinite(n) ? n : 0;
  const [int, dec] = Math.abs(v).toFixed(2).split(".");
  return `${v < 0 ? "-" : ""}${int!.replace(/\B(?=(\d{3})+(?!\d))/g, " ")},${dec} €`;
}

export function irissTameInputFromDraft(draft: IrissDzintarzemeTameDraft | undefined, orderBrandModel: string): DzintarzemeTameInput {
  const d = mergeIrissTameDraft(draft);
  const manualPctRaw = parseTameEuro(d.tameCommissionManualPercentStr.replace(",", "."));
  return {
    brandModel: (d.tameBrandModel.trim() !== "" ? d.tameBrandModel : orderBrandModel).trim(),
    vin: d.tameVin.trim(),
    autoPrice: parseTameEuro(d.tameAutoPriceStr),
    applyVatToAutoPrice: d.tameApplyVatAuto,
    commissionVariant: d.tameCommissionVariant,
    depositPercent: d.tameCommissionVariant === "A" ? 20 : d.tameDepositPercent,
    commissionManualNet: parseTameEuro(d.tameCommissionManualEurStr),
    commissionManualPercent: Number.isFinite(manualPctRaw) ? Math.min(100, Math.max(0, manualPctRaw)) : 0,
    transportNet: parseTameEuro(d.tameTransportStr),
    chemicalCleaningNet: parseTameEuro(d.tameChemicalStr),
    polishingNet: parseTameEuro(d.tamePolishingStr),
    paintingNet: parseTameEuro(d.tamePaintingStr),
    leasingValuationNet: parseTameEuro(d.tameLeasingValuationStr),
    extraServices: d.tameExtras
      .map((e) => ({ label: e.label.trim(), net: parseTameEuro(e.netStr) }))
      .filter((e) => e.label.length > 0 && e.net > 0),
  };
}
