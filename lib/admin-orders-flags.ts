import "server-only";

import { getAuditDeadlineStateMap } from "@/lib/admin-audit-complete-store";
import { getAuditResultColorMap } from "@/lib/admin-audit-result-color-store";
import {
  canStampOrderFlags,
  missingOrderFlagIds,
  needsOrderFlagsRebuild,
  orderFlagsSourceVersion,
  withOrderFlagEntries,
  type OrderFlagsEntry,
  type OrderFlagsIndexDoc,
  type OrderFlagsSourceFiles,
} from "@/lib/admin-orders-flags-index-core";
import { listOrderFlagsSourceFiles, readOrderFlagsIndex, writeOrderFlagsIndex } from "@/lib/admin-orders-flags-index-store";
import { readUpsellDisplayOffers } from "@/lib/order-upsell-store";
import type { AuditResultColor } from "@/lib/admin-audit-result-color";
import type { UpsellOfferSnapshot } from "@/lib/order-upsell";

async function readFromSource(ids: string[]): Promise<Record<string, OrderFlagsEntry>> {
  if (ids.length === 0) return {};
  const at = Date.now();
  const [done, colors, upsell] = await Promise.all([
    getAuditDeadlineStateMap(ids),
    getAuditResultColorMap(ids),
    readUpsellDisplayOffers(ids),
  ]);
  const out: Record<string, OrderFlagsEntry> = {};
  for (const id of ids) {
    const st = done.get(id);
    out[id] = { complete: Boolean(st?.complete), ...(st?.reopened ? { reopened: true } : {}), color: colors.get(id) ?? null, upsell: upsell.get(id) ?? [], at };
  }
  return out;
}

/**
 * Periodiskā pārbūve: 3 `list` izsaukumi parāda, kuriem pasūtījumiem avota faili mainījušies; lasa tikai tos.
 * Agrāk ik 10 min lasīja 3 failus katram pasūtījumam (300 pasūtījumi = 900 GET). Ja `list` neizdodas - pa vecam.
 */
async function readChangedFromSource(
  doc: OrderFlagsIndexDoc | null,
  ids: string[],
): Promise<Record<string, OrderFlagsEntry>> {
  const files = await listOrderFlagsSourceFiles().catch((e: unknown) => {
    console.warn("[orders-flags] source list failed", e instanceof Error ? e.message : e);
    return null;
  });
  if (!files) return readFromSource(ids);
  const filesOf = (id: string): OrderFlagsSourceFiles => ({
    complete: files.complete.get(id),
    color: files.color.get(id),
    upsell: files.upsell.get(id),
  });
  const changed = ids.filter((id) => doc?.entries[id]?.src !== orderFlagsSourceVersion(filesOf(id)));
  const read = await readFromSource(changed);
  for (const [id, e] of Object.entries(read)) {
    const f = filesOf(id);
    if (canStampOrderFlags(e, f)) e.src = orderFlagsSourceVersion(f);
  }
  return read;
}

/**
 * „Izpildīts”, rezultāta krāsa un upsell vairākiem pasūtījumiem — no indeksa (1 Blob lasījums),
 * trūkstošos no avota (un ieraksta atpakaļ). Ja indekss vecāks par 10 min — pārbūve fonā.
 */
export async function getOrderFlags(
  ids: string[],
  /** Jau sākta indeksa lasīšana (lai tā notiek paralēli pasūtījumu sarakstam, nevis pēc tā). */
  indexPromise?: Promise<OrderFlagsIndexDoc | null>,
): Promise<{
  complete: Map<string, boolean>;
  /** «Izpildīts» apzināti noņemts (fails ar complete:false). */
  reopened: Map<string, boolean>;
  color: Map<string, AuditResultColor | null>;
  upsell: Map<string, UpsellOfferSnapshot[]>;
}> {
  const doc = await (indexPromise ?? readOrderFlagsIndex());
  const missing = missingOrderFlagIds(doc, ids);
  const fresh = await readFromSource(missing);
  const entries = { ...(doc?.entries ?? {}), ...fresh };
  const nowIso = new Date().toISOString();

  if (needsOrderFlagsRebuild(doc, Date.now())) {
    scheduleBackground(async () => {
      const all = await readChangedFromSource(doc, ids);
      const latest = await readOrderFlagsIndex();
      await writeOrderFlagsIndex(withOrderFlagEntries(latest, all, new Date().toISOString(), true));
    });
  } else if (missing.length > 0) {
    scheduleBackground(async () => {
      const latest = await readOrderFlagsIndex();
      await writeOrderFlagsIndex(withOrderFlagEntries(latest ?? doc, fresh, nowIso));
    });
  }

  const complete = new Map<string, boolean>();
  const reopened = new Map<string, boolean>();
  const color = new Map<string, AuditResultColor | null>();
  const upsell = new Map<string, UpsellOfferSnapshot[]>();
  for (const id of ids) {
    const e = entries[id];
    complete.set(id, Boolean(e?.complete));
    reopened.set(id, Boolean(e?.reopened) && !e?.complete);
    color.set(id, e?.color ?? null);
    upsell.set(id, e?.upsell ?? []);
  }
  return { complete, reopened, color, upsell };
}

/** Pēc rakstīšanas: nolasa svaigu ierakstu no avota un ieliek indeksā uz vietas (nevis tikai izmet). */
export async function refreshOrderFlagEntry(sessionId: string): Promise<void> {
  const fresh = await readFromSource([sessionId]);
  const latest = await readOrderFlagsIndex();
  if (!latest) return;
  await writeOrderFlagsIndex(withOrderFlagEntries(latest, fresh, new Date().toISOString()));
}

function scheduleBackground(fn: () => Promise<void>) {
  const run = () => fn().catch((e) => console.warn("[orders-flags] background failed", e instanceof Error ? e.message : e));
  void import("next/server")
    .then(({ after }) => after(run))
    .catch(() => void run());
}
