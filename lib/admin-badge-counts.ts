import "server-only";

import { countAdminActiveOrders } from "@/lib/admin-active-orders-count";
import { filterAdminOrdersForDashboard } from "@/lib/admin-order-amount-filter";
import { adminOrderFullyReversed, listAdminOrders } from "@/lib/admin-orders";
import { getOrderFlags } from "@/lib/admin-orders-flags";
import { readOrderFlagsIndex } from "@/lib/admin-orders-flags-index-store";
import { countUnseenB2bPartners } from "@/lib/b2b-partner-account";
import { listB2bPartners } from "@/lib/b2b-partner-store";
import { countOpenListingPeeks, oldestOpenListingPeekAt } from "@/lib/listing-peek-queue";
import { readListingPeekDocForAdminRead } from "@/lib/listing-peek-store";
import { isB2bPackAdminOrder } from "@/lib/b2b-partner-orders";
import { upsellListOverlay } from "@/lib/order-upsell";
import { summarizeProHome, type ProHomeSummary } from "@/lib/admin-pro-home";

export type AdminBadgeCounts = {
  openCount: number;
  /** Vecākā neatbildētā ātrā vērtējuma pieteikuma laiks (ISO) - telefona «Šodien». */
  openOldestAt: string | null;
  unseenCount: number;
  activeCount: number;
  overdueCount: number;
  urgentCount: number;
  /** IRISS jaunas sludinājumu atbilstības. 0, ja kešs nav vai lasīšana neizdodas. */
  irissMatchCount: number;
  /** IRISS Loģistika aktīvie (vēl neizņemti / nepiegādāti). */
  irissLogisticsCount: number;
  /** PRO sākuma izvēlne telefonā: Pasūtījumi (MINI + auditi) un Dīleri ar tuvāko termiņu. */
  proHome: ProHomeSummary;
};

async function loadIrissMatchCount(): Promise<number> {
  try {
    const { loadIrissListingMatchState } = await import("@/lib/iriss-listing-match-store");
    return (await loadIrissListingMatchState()).unseenCount;
  } catch {
    return 0;
  }
}

async function loadIrissLogisticsCount(): Promise<number> {
  try {
    const { countActiveLogisticsOrders } = await import("@/lib/iriss-logistics-store");
    return await countActiveLogisticsOrders();
  } catch {
    return 0;
  }
}

/**
 * Visi sānjoslas žetoni vienā servera izsaukumā; neatkarīgie avoti lasās paralēli (aptaujā ik 45 s katrā cilnē).
 */
export async function loadAdminBadgeCounts(): Promise<AdminBadgeCounts> {
  const irissP = Promise.all([loadIrissMatchCount(), loadIrissLogisticsCount()]);
  const flagsIndexP = readOrderFlagsIndex();
  const [peekDoc, partners, orderLoad] = await Promise.all([
    readListingPeekDocForAdminRead(),
    listB2bPartners(),
    listAdminOrders(),
  ]);

  const openCount = countOpenListingPeeks(peekDoc.entries);
  const openOldestAt = oldestOpenListingPeekAt(peekDoc.entries);
  const unseenCount = countUnseenB2bPartners(partners);

  // Paraugi žetonos un kavējumos neskaitās (Nila lēmums 23.12.2026).
  const orders = filterAdminOrdersForDashboard(orderLoad.rows, false).filter((o) => !o.isDemo);
  const ids = orders.map((o) => o.id);
  const { complete: done, reopened, upsell } = await getOrderFlags(ids, flagsIndexP);
  const activeRows = orders.map((o) => {
    // Piepirkums (dīleris -> audits): termiņš un produkts pēc mērķa, tāpat kā sarakstā.
    const overlay = upsellListOverlay(upsell.get(o.id) ?? []);
    return {
      created: o.created,
      deadlineFromUnix: overlay?.paidAtUnix,
      auditComplete: Boolean(done.get(o.id)),
      isB2bPack: isB2bPackAdminOrder(o),
      urgentDeadlineIso: o.urgent?.deadlineIso ?? null,
      fullyReversed: adminOrderFullyReversed(o),
      reopened: Boolean(reopened.get(o.id)),
      checkoutLine: overlay?.targetLine ?? o.checkoutLine,
      amountTotalCents: overlay?.targetCents ?? o.amountTotal,
    };
  });
  const nowMs = Date.now();
  const { activeCount, overdueCount, urgentCount } = countAdminActiveOrders(activeRows, nowMs);
  const proHome = summarizeProHome(activeRows, nowMs);

  const [irissMatchCount, irissLogisticsCount] = await irissP;

  return { openCount, openOldestAt, unseenCount, activeCount, overdueCount, urgentCount, irissMatchCount, irissLogisticsCount, proHome };
}
