import { parseEurInput } from "@/lib/iriss-autoparks-v2-format";

export type LogisticsPurchaseNumbers =
  | { ok: true; priceEur: number | null; mileageKm: number | null }
  | { ok: false; message: string };

/**
 * «Nopirkts» loga skaitļi. Agrāk «12 500» kļuva par 12 un «120.000» km par 120 (parseFloat/parseInt apstājas
 * pie atstarpes vai punkta). Nenolasāmu vērtību nesaglabā klusām kā tukšu.
 */
export function logisticsPurchaseNumbers(price: string, km: string): LogisticsPurchaseNumbers {
  const priceEur = price.trim() ? parseEurInput(price) : null;
  if (price.trim() && priceEur === null) return { ok: false, message: "Cenu neizdevās nolasīt - ievadi skaitli, piem., 12 500." };
  const digits = km.replace(/km$/i, "").replace(/[\s\u00a0]/g, "").replace(/^(\d{1,3})((?:[.,]\d{3})+)$/, (m) => m.replace(/[.,]/g, ""));
  if (digits && !/^\d+$/.test(digits)) return { ok: false, message: "Nobraukumu neizdevās nolasīt - ievadi skaitli, piem., 120 000." };
  return { ok: true, priceEur, mileageKm: digits ? Number(digits) : null };
}
