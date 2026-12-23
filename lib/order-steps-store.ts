import "server-only";

import { readDayCounts, writeDayCounts } from "@/lib/day-counts-store";
import { addOrderSteps, orderStepWeekDates, sumOrderSteps, type OrderStep, type OrderStepCounts } from "@/lib/order-steps";
import { rigaDate } from "@/lib/vin-check-stats";

/** Pieraksta soļus; nekad nemet kļūdu. Vercel preview statistiku nepiesārņo. */
export async function recordOrderSteps(steps: readonly OrderStep[], now: Date = new Date()): Promise<void> {
  if (!steps.length || process.env.VERCEL_ENV === "preview") return;
  try {
    await writeDayCounts("order-steps", addOrderSteps(await readDayCounts("order-steps", rigaDate(now)), steps));
  } catch (err) {
    console.warn("[order-steps] neizdevās pierakstīt", err instanceof Error ? err.message : err);
  }
}

export type OrderStepWeek = { from: string; to: string; counts: OrderStepCounts };

export async function readOrderStepWeeks(now: Date = new Date()): Promise<{ current: OrderStepWeek; previous: OrderStepWeek }> {
  const week = async (dates: string[]): Promise<OrderStepWeek> => ({
    from: dates[0]!,
    to: dates[dates.length - 1]!,
    counts: sumOrderSteps(await Promise.all(dates.map((d) => readDayCounts("order-steps", d)))),
  });
  const dates = orderStepWeekDates(now);
  const [current, previous] = await Promise.all([week(dates.current), week(dates.previous)]);
  return { current, previous };
}
