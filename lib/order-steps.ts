/**
 * Pasūtīšanas soļu skaitītājs (Nils 23.12.2026): cik apmeklējumos tikts līdz katram solim.
 * Tikai skaits pa dienām - bez VIN, e-pasta, IP, sīkdatnēm vai apmeklētāja ID.
 * Klients: `lib/order-steps-client.ts`; krātuve: `lib/order-steps-store.ts`; admins: `AdminOrderStepsCard`.
 */
import { rigaDate, type VinCheckDay } from "@/lib/vin-check-stats";

export const ORDER_STEPS = ["open", "vin", "submit", "thanks"] as const;
export type OrderStep = (typeof ORDER_STEPS)[number];
export type OrderStepCounts = Record<OrderStep, number>;

export const ORDER_STEP_LABEL_LV: Record<OrderStep, string> = {
  open: "Atvēra pasūtīšanas bloku",
  vin: "Ievadīja derīgu VIN vai numuru",
  submit: "Nospieda «Pasūtīt»",
  thanks: "Nonāca «Paldies»",
};

/** Soļi, kas šajā apmeklējumā vēl nav skaitīti. VIN un «Pasūtīt» bez atvērta bloka nav iespējams. */
export function newOrderSteps(step: OrderStep, seen: ReadonlySet<string>): OrderStep[] {
  const steps: OrderStep[] = step === "vin" || step === "submit" ? ["open", step] : [step];
  return steps.filter((s) => !seen.has(s));
}

/** Pieprasījuma ķermenis -> zināmie soļi, katrs vienreiz. */
export function parseOrderSteps(raw: unknown): OrderStep[] {
  const steps = (raw as { steps?: unknown } | null)?.steps;
  return Array.isArray(steps) ? ORDER_STEPS.filter((s) => steps.includes(s)) : [];
}

export function addOrderSteps(day: VinCheckDay, steps: readonly OrderStep[]): VinCheckDay {
  const counts = { ...day.counts };
  for (const s of steps) counts[`step:${s}`] = (counts[`step:${s}`] ?? 0) + 1;
  return { date: day.date, counts };
}

export function sumOrderSteps(days: readonly VinCheckDay[]): OrderStepCounts {
  const out: OrderStepCounts = { open: 0, vin: 0, submit: 0, thanks: 0 };
  for (const d of days) for (const s of ORDER_STEPS) out[s] += d.counts[`step:${s}`] ?? 0;
  return out;
}

/** Katra soļa daļa (%) no iepriekšējā soļa. Pirmajam solim un solim pēc tukša soļa daļas nav (`null`). */
export function stepShares(counts: OrderStepCounts): Record<OrderStep, number | null> {
  const out = { open: null } as Record<OrderStep, number | null>;
  ORDER_STEPS.forEach((s, i) => {
    if (i === 0) return;
    const prev = counts[ORDER_STEPS[i - 1]!];
    out[s] = prev > 0 ? Math.round((counts[s] / prev) * 100) : null;
  });
  return out;
}

/** Rīgas nedēļa no pirmdienas: šī (līdz šodienai) un visa iepriekšējā. */
export function orderStepWeekDates(now: Date = new Date()): { current: string[]; previous: string[] } {
  const today = new Date(`${rigaDate(now)}T00:00:00Z`);
  const sinceMonday = (today.getUTCDay() + 6) % 7;
  const day = (offset: number) => new Date(today.getTime() + offset * 86_400_000).toISOString().slice(0, 10);
  return {
    current: Array.from({ length: sinceMonday + 1 }, (_, i) => day(i - sinceMonday)),
    previous: Array.from({ length: 7 }, (_, i) => day(i - sinceMonday - 7)),
  };
}
