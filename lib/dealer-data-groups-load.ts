import "server-only";

import { dealerKbVinKey } from "@/lib/dealer-coverage-kb-observe";
import { resolveDealerMakeYear } from "@/lib/dealer-coverage-store";
import {
  dealerOutcomeOfJob,
  isWithinDealerGroupsWindow,
  type DealerOutcomeEntry,
  type DealerOutcomeIndex,
} from "@/lib/dealer-data-groups";
import {
  listDealerDataJobVersions,
  readDealerDataJob,
  readDealerOutcomeIndex,
  updateDealerOutcomeIndex,
} from "@/lib/dealer-data-job-store";
import { mapWithConcurrency } from "@/lib/map-with-concurrency";

/** Cik mainītu darbu nolasa vienā reizē; pārējie paliek nākamajai (pirmajā palaišanā to ir daudz). */
export const DEALER_OUTCOME_READS_PER_RUN = 60;
/** Statistikas lapa indeksu pārbauda ne biežāk kā reizi stundā (ja nekas nav palicis nenolasīts). */
const PAGE_REFRESH_MS = 60 * 60 * 1000;

/** Viens `list`, tad lasa tikai jaunos un mainītos darbus. Pasūtījumus un darbus nemaina. */
export async function refreshDealerOutcomeIndex(
  nowMs = Date.now(),
  maxReads = DEALER_OUTCOME_READS_PER_RUN,
): Promise<DealerOutcomeIndex> {
  const [index, versions] = await Promise.all([readDealerOutcomeIndex(), listDealerDataJobVersions()]);
  // Fails, ko nav aiztikuši 90 dienas, nevar būt šī perioda darbs.
  const live = [...versions].filter(([, f]) => isWithinDealerGroupsWindow(f.modifiedMs, nowMs));
  const changed = live
    .filter(([id, f]) => index.entries[id]?.v !== f.version)
    .sort((a, b) => b[1].modifiedMs - a[1].modifiedMs);
  const fresh: Record<string, DealerOutcomeEntry> = {};
  await mapWithConcurrency(changed.slice(0, maxReads), 8, async ([id, f]) => {
    const job = await readDealerDataJob(id);
    if (!job) return; // lasīšanas kļūda - mēģinās nākamreiz
    const r = dealerOutcomeOfJob(job);
    const k = job.vin ? dealerKbVinKey(job.vin) : "";
    const prev = index.entries[id];
    const known = prev && prev.k === k && prev.make && prev.year ? prev : null;
    const car = known ?? (r === "open" ? { make: null, year: null } : await resolveDealerMakeYear(id, job.vin));
    fresh[id] = {
      v: f.version,
      at: job.createdAt,
      k,
      make: car.make,
      year: car.year,
      r,
      ...(job.refund ? { refunded: true as const } : {}),
    };
  });
  const pending = changed.length - Object.keys(fresh).length;
  return updateDealerOutcomeIndex((cur) => {
    const merged = { ...cur.entries, ...fresh };
    const entries = Object.fromEntries(live.flatMap(([id]) => (merged[id] ? [[id, merged[id]]] : [])));
    return { v: 1, updatedAt: new Date(nowMs).toISOString(), pending, entries };
  });
}

/** Statistikas lapai: gatavais indekss; ja tas ir vecāks par stundu vai nepilnīgs - vispirms atjauno. */
export async function loadDealerOutcomeIndexForPage(nowMs = Date.now()): Promise<DealerOutcomeIndex> {
  const index = await readDealerOutcomeIndex();
  const fresh = nowMs - (Date.parse(index.updatedAt) || 0) < PAGE_REFRESH_MS;
  return fresh && index.pending === 0 ? index : refreshDealerOutcomeIndex(nowMs);
}
