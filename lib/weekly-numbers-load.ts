import "server-only";

import { adminOrderFullyReversed, adminOrderNetAmountCents, type AdminOrderRow } from "@/lib/admin-orders";
import { createJsonDocStore } from "@/lib/b2b-json-doc-store";
import { isB2bPackAdminOrder } from "@/lib/b2b-partner-orders";
import { buildDealerDataGroups, type DealerOutcomeIndex } from "@/lib/dealer-data-groups";
import { readAutoparksState } from "@/lib/iriss-autoparks-store";
import { autoparksMissingReport } from "@/lib/iriss-autoparks-v2-missing";
import { readAutoparksV2State } from "@/lib/iriss-autoparks-v2-store";
import { listCabinetDocuments } from "@/lib/iriss-logistics-cabinet-store";
import { attachIrissOrderStageSignals, irissListRowStage } from "@/lib/iriss-order-stage";
import { listIrissPasutijumi, readIrissPasutijums } from "@/lib/iriss-pasutijumi-store";
import { listIrissPdRows } from "@/lib/iriss-piedavajumi-store";
import type { ListingPeekEntry } from "@/lib/listing-peek-store";
import { countOpenListingPeeks } from "@/lib/listing-peek-queue";
import { mapWithConcurrency } from "@/lib/map-with-concurrency";
import type { MorningCheckLine, MorningCheckLink } from "@/lib/morning-check-line";
import type { UpsellOfferSnapshot } from "@/lib/order-upsell";
import {
  irissLastEntryMs,
  isIrissAdvanceOpen,
  isIrissSilent,
  parseWeeklySnapshotDoc,
  weeklyAuditUpsells,
  weeklyDealerRefunds,
  weeklyNumberLines,
  weeklyOrderNumbers,
  weeklyWindows,
  withWeeklySnapshot,
  type WeeklyOrder,
  type WeeklySnapshotDoc,
} from "@/lib/weekly-numbers";

const DOC_KEY = "index";
const snapshotStore = createJsonDocStore<WeeklySnapshotDoc>({
  blobPrefix: "weekly-numbers/",
  dirName: "weekly-numbers",
  isSafeKey: (k) => k === DOC_KEY,
  parse: parseWeeklySnapshotDoc,
  empty: () => ({ v: 1, weeks: {} }),
});

/** Kļūda vienā skaitlī nedrīkst paņemt līdzi pārējos: `null` = «neizdevās nolasīt». */
async function orNull<T>(name: string, fn: () => Promise<T>): Promise<T | null> {
  try {
    return await fn();
  } catch (err) {
    console.error(`[weekly-numbers] ${name} failed`, err instanceof Error ? err.message : err);
    return null;
  }
}

/** Pilno pasūtījumu lasa tikai tiem, kam ir avanss un ieraksts pēdējās 14 dienās mainīts. */
async function loadIrissSilent(cars: () => ReturnType<typeof readAutoparksState>, nowMs: number): Promise<MorningCheckLink[]> {
  const [listed, pdRows, autoparks] = await Promise.all([listIrissPasutijumi(), listIrissPdRows(), cars()]);
  const open = attachIrissOrderStageSignals(listed, pdRows, autoparks.cars, nowMs).filter((r) => isIrissAdvanceOpen(r, irissListRowStage(r)));
  const silent = await mapWithConcurrency(open, 6, async (row) => {
    const pdMs = Math.max(
      0,
      ...pdRows.filter((p) => p.clientOrderId === row.id || p.approvedOrderId === row.id).map((p) => Date.parse(p.updatedAt) || 0),
    );
    if (!isIrissSilent(pdMs, nowMs)) return false;
    if (isIrissSilent(Date.parse(row.updatedAt), nowMs)) return true;
    const rec = await readIrissPasutijums(row.id);
    return rec ? isIrissSilent(irissLastEntryMs(rec, nowMs), nowMs) : false;
  });
  return open
    .filter((_, i) => silent[i])
    .map((r) => ({
      label: r.brandModel && r.brandModel !== "-" ? r.brandModel : "Pasūtījums",
      href: `/admin/iriss/pasutijumi/${encodeURIComponent(r.id)}`,
    }));
}

export type WeeklyNumbersInput = {
  rows: readonly AdminOrderRow[];
  /** Stripe vai manuālo pasūtījumu lasīšana neizdevās - saraksts ir nepilnīgs. */
  rowsIncomplete: boolean;
  offers: readonly UpsellOfferSnapshot[];
  /** `null` = neizdevās nolasīt. */
  peeks: readonly ListingPeekEntry[] | null;
  dealerIndex: DealerOutcomeIndex | null;
};

export async function loadWeeklyNumberLines(input: WeeklyNumbersInput, nowMs = Date.now()): Promise<MorningCheckLine[]> {
  const { last, prev, mondayKey, prevMondayKey } = weeklyWindows(nowMs);
  let carsOnce: ReturnType<typeof readAutoparksState> | null = null;
  const cars = () => (carsOnce ??= readAutoparksState());

  const [silent, report, snapshots] = await Promise.all([
    orNull("iriss", () => loadIrissSilent(cars, nowMs)),
    orNull("autoparks", async () => {
      const [v1, v2, cabinetDocs] = await Promise.all([cars(), readAutoparksV2State(), listCabinetDocuments()]);
      return autoparksMissingReport({ cars: v1.cars, files: v1.files ?? [], v2, cabinetDocs });
    }),
    orNull("snapshot read", () => snapshotStore.read(DOC_KEY)),
  ]);

  const orders: WeeklyOrder[] = input.rows.map((o) => ({
    id: o.id,
    created: o.created,
    paid: o.paymentStatus === "paid",
    isDemo: o.isDemo,
    isB2bPack: isB2bPackAdminOrder(o),
    checkoutLine: o.checkoutLine,
    amountTotal: o.amountTotal,
    netCents: adminOrderNetAmountCents(o),
    fullyReversed: adminOrderFullyReversed(o),
  }));
  const entries = Object.entries(input.dealerIndex?.entries ?? {});
  const refundedJobs = new Set(entries.filter(([, e]) => e.refunded).map(([id]) => id));
  const pair = <T>(fn: (w: typeof last) => T) => (input.rowsIncomplete ? null : { last: fn(last), prev: fn(prev) });
  const before = snapshots?.weeks[prevMondayKey];
  const openPeeks = input.peeks ? countOpenListingPeeks(input.peeks) : null;

  await orNull("snapshot write", () =>
    snapshotStore.update(DOC_KEY, (doc) => ({
      value: undefined,
      next: withWeeklySnapshot(doc, mondayKey, {
        irissSilent: silent?.length ?? null,
        openPeeks,
        incompleteCars: report?.rows.length ?? null,
      }),
    })),
  );

  return weeklyNumberLines({
    orders: pair((w) => weeklyOrderNumbers(orders, w)),
    dealer: pair((w) => weeklyDealerRefunds(orders, refundedJobs, w)),
    groups: input.dealerIndex ? buildDealerDataGroups(entries.map(([, e]) => e), nowMs) : null,
    upsells: pair((w) => weeklyAuditUpsells(input.offers, w)),
    iriss: silent ? { cars: silent, prev: before?.irissSilent ?? null } : null,
    peeks: openPeeks != null ? { open: openPeeks, prev: before?.openPeeks ?? null } : null,
    cars: report ? { incomplete: report.rows.length, checked: report.checked, prev: before?.incompleteCars ?? null } : null,
  });
}
