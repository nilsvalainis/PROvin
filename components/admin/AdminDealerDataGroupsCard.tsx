import {
  DEALER_GROUPS_MIN_CASES,
  DEALER_GROUPS_WINDOW_DAYS,
  dealerDataGroupLabel,
  type DealerDataGroup,
} from "@/lib/dealer-data-groups";

const TH = "py-2 text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--color-provin-muted)]";
const TD = "whitespace-nowrap py-2 pl-3 text-right tabular-nums";

function GroupRow({ g }: { g: DealerDataGroup }) {
  return (
    <tr className={g.flagged ? "bg-red-50" : undefined}>
      <th scope="row" className="py-2 pl-2 pr-2 text-left font-medium">
        <span className="whitespace-nowrap">{dealerDataGroupLabel(g)}</span>
        {g.flagged ? <span className="block text-[11px] font-semibold text-red-700">Datu gandrīz nav</span> : null}
      </th>
      <td className={TD}>{g.withData}</td>
      <td className={TD}>{g.noData}</td>
      <td className={`${TD} pr-2`}>{Math.round(g.noDataShare * 100)} %</td>
    </tr>
  );
}

/** Cik bieži dīlera datu nav, pa markai un gada posmam. Tikai informācija: pārdošanu neietekmē. */
export function AdminDealerDataGroupsCard({ groups, pending }: { groups: readonly DealerDataGroup[] | null; pending: number }) {
  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6">
      <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[var(--color-provin-muted)]">
        Dīlera dati · {DEALER_GROUPS_WINDOW_DAYS} dienas
      </p>
      <h2 className="mt-1 text-base font-semibold text-[var(--color-apple-text)]">Kur dīlera datu nav</h2>
      <p className="mt-1 text-[13px] text-[var(--color-provin-muted)]" data-amx-hint>
        Iezīmētas grupas ar vismaz {DEALER_GROUPS_MIN_CASES} gadījumiem, kur datu nav vairāk nekā 80 % reižu. Pārdošanu tas neietekmē.
      </p>
      {groups === null ? (
        <p className="mt-3 text-[13px] text-[var(--color-provin-muted)]">Dīlera datu darbus neizdevās nolasīt. Pārlādē lapu.</p>
      ) : groups.length === 0 ? (
        <p className="mt-3 text-[13px] text-[var(--color-provin-muted)]">Šajā periodā pabeigtu dīlera datu darbu nav.</p>
      ) : (
        <table className="mt-3 w-full border-collapse text-[13px] text-[var(--color-apple-text)]">
          <thead>
            <tr className="border-b border-slate-200">
              <th scope="col" className={`${TH} pl-2 text-left`}>Marka un gads</th>
              <th scope="col" className={`${TH} pl-3 text-right`}>Ir dati</th>
              <th scope="col" className={`${TH} pl-3 text-right`}>Nav datu</th>
              <th scope="col" className={`${TH} pl-3 pr-2 text-right`}>Nav, %</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {groups.map((g) => (
              <GroupRow key={`${g.make}|${g.yearGroup}`} g={g} />
            ))}
          </tbody>
        </table>
      )}
      {pending > 0 ? (
        <p className="mt-3 text-[12px] text-[var(--color-provin-muted)]">Vēl nav ieskaitīti {pending} darbi. Pārlādē lapu, lai turpinātu.</p>
      ) : null}
    </section>
  );
}
