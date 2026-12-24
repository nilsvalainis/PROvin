import { ORDER_STEP_LABEL_LV, ORDER_STEPS, stepShares } from "@/lib/order-steps";
import type { OrderStepWeek } from "@/lib/order-steps-store";

const day = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.`;
const share = (v: number | null) => (v === null ? "" : `${v}\u00a0%`);

/** Pasūtīšanas soļi sākumlapā: šī un iepriekšējā nedēļa (no pirmdienas, Rīgas laiks). */
export function AdminOrderStepsCard({ current, previous }: { current: OrderStepWeek; previous: OrderStepWeek }) {
  const shares = { current: stepShares(current.counts), previous: stepShares(previous.counts) };
  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6" data-order-steps>
      <h2 className="text-base font-semibold text-[var(--color-apple-text)]">Pasūtīšanas soļi sākumlapā</h2>
      <table className="mt-3 w-full text-[13px]">
        <thead>
          <tr className="align-bottom text-[12px] text-[var(--color-provin-muted)]">
            <th className="pb-2 text-left font-medium">Apmeklējumi</th>
            {[["Šonedēļ", current] as const, ["Iepriekšējā", previous] as const].map(([label, w]) => (
              <th key={label} className="pb-2 pl-3 text-right font-medium">
                {label}
                <span className="block whitespace-nowrap tabular-nums">
                  {day(w.from)} - {day(w.to)}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ORDER_STEPS.map((s) => (
            <tr key={s} className="border-t border-slate-100" data-order-step={s}>
              <th className="py-2 text-left font-normal text-[var(--color-apple-text)]">{ORDER_STEP_LABEL_LV[s]}</th>
              <td className="py-2 pl-3 text-right text-[1.05rem] font-semibold tabular-nums text-[var(--color-apple-text)]">
                {current.counts[s].toLocaleString("lv-LV")}
                <small className="ml-1.5 inline-block min-w-[2.6rem] text-[11px] font-normal text-[var(--color-provin-muted)]" data-share>
                  {share(shares.current[s])}
                </small>
              </td>
              <td className="py-2 pl-3 text-right text-[1.05rem] tabular-nums text-[var(--color-provin-muted)]">
                {previous.counts[s].toLocaleString("lv-LV")}
                <small className="ml-1.5 inline-block min-w-[2.6rem] text-[11px]" data-share>
                  {share(shares.previous[s])}
                </small>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 text-[11px] text-[var(--color-provin-muted)]">
        Procenti: daļa no iepriekšējā soļa. Katrs solis vienā apmeklējumā skaitīts vienreiz, bez VIN, e-pasta un IP. Vienlaicīgos pieprasījumos var pazust atsevišķs skaitlis.
      </p>
    </section>
  );
}
