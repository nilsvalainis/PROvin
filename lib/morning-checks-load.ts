import "server-only";

import { refreshDealerOutcomeIndex } from "@/lib/dealer-data-groups-load";
import { INVOICE_CHECK_FAILED_LINE, loadInvoiceNumberLine } from "@/lib/invoice-number-check";
import type { MorningSummaryLoad } from "@/lib/admin-morning-summary-load";
import { moneyReconcileLine } from "@/lib/money-reconcile";
import { findMoneyMismatches } from "@/lib/money-reconcile-load";
import type { MorningCheckLine } from "@/lib/morning-check-line";
import { isRigaMonday } from "@/lib/weekly-numbers";
import { loadWeeklyNumberLines } from "@/lib/weekly-numbers-load";

/** Rīta e-pasta maršrutam ir 60 s; pārbaudes drīkst paņemt tikai daļu no tām. */
export const MORNING_CHECKS_TIMEOUT_MS = 20_000;

export const MONEY_CHECK_FAILED_LINE: MorningCheckLine = {
  label: "Naudas saskaņošana",
  parts: [{ text: "šodien neizdevās pārbaudīt" }],
};
export const WEEKLY_FAILED_LINE: MorningCheckLine = {
  label: "Nedēļas skaitļi",
  parts: [{ text: "šodien neizdevās sagatavot" }],
};

/** Gaida ne ilgāk par `ms`; kļūda vai noildze -> `fallback`. Nekad nemet. */
async function guarded<T>(name: string, ms: number, fallback: T, fn: () => Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      fn(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("timeout")), ms);
      }),
    ]);
  } catch (err) {
    console.error(`[morning-checks] ${name} failed`, err instanceof Error ? err.message : err);
    return fallback;
  } finally {
    clearTimeout(timer);
  }
}

export type MorningChecks = { moneyLine: MorningCheckLine | null; invoiceLine: MorningCheckLine | null; weeklyLines: MorningCheckLine[] };

/**
 * Iekšējās pārbaudes rīta e-pastam: naudas saskaņošana un rēķinu numuri katru dienu, nedēļas skaitļi tikai pirmdienās.
 * Lieto jau nolasītos pasūtījumus. Nekad nemet - e-pasts aiziet arī tad, ja pārbaudes neizdodas.
 */
export async function loadMorningChecks(
  raw: MorningSummaryLoad["raw"],
  nowMs = Date.now(),
  timeoutMs = MORNING_CHECKS_TIMEOUT_MS,
): Promise<MorningChecks> {
  // Katru dienu, lai pirmdien un statistikas lapā gandrīz nekas nav jālasa.
  const dealerIndex = guarded("dealer groups", timeoutMs / 2, null, () => refreshDealerOutcomeIndex(nowMs));
  const [moneyLine, invoiceLine, weeklyLines] = await Promise.all([
    guarded<MorningCheckLine | null>("money", timeoutMs, MONEY_CHECK_FAILED_LINE, async () => {
      if (raw.rowsIncomplete) return MONEY_CHECK_FAILED_LINE;
      return moneyReconcileLine(await findMoneyMismatches(raw, nowMs), raw.orders);
    }),
    guarded<MorningCheckLine | null>("invoice numbers", timeoutMs, INVOICE_CHECK_FAILED_LINE, () =>
      loadInvoiceNumberLine(raw.orders, nowMs),
    ),
    isRigaMonday(nowMs)
      ? guarded("weekly", timeoutMs, [WEEKLY_FAILED_LINE], async () =>
          loadWeeklyNumberLines({ ...raw, dealerIndex: await dealerIndex }, nowMs),
        )
      : [],
    dealerIndex,
  ]);
  return { moneyLine, invoiceLine, weeklyLines };
}
