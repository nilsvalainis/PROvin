import "server-only";

import { getAuditDeadlineStateMap } from "@/lib/admin-audit-complete-store";
import {
  buildMorningSummary,
  MORNING_PEEKS_UNAVAILABLE_LINE,
  type MorningSummary,
  type MorningSummaryOrderInput,
} from "@/lib/admin-morning-summary";
import { filterAdminOrdersForDashboard } from "@/lib/admin-order-amount-filter";
import { readOrderDraftSummaries } from "@/lib/admin-order-draft-summaries";
import { adminOrderFullyReversed, listAdminOrders, type AdminOrderRow } from "@/lib/admin-orders";
import { isB2bPackAdminOrder } from "@/lib/b2b-partner-orders";
import { listListingPeeks, type ListingPeekEntry } from "@/lib/listing-peek-store";
import { loadDailyBackupWarningLine, loadOffsiteBackupWarningLine } from "@/lib/offsite-backup";
import type { ReconcileOrder } from "@/lib/money-reconcile";
import { upsellListOverlay, type UpsellOfferSnapshot } from "@/lib/order-upsell";
import { readUpsellDisplayOffers } from "@/lib/order-upsell-store";
import { resolveCostMonth } from "@/lib/admin-costs";
import { loadCostAlerts } from "@/lib/admin-costs-load";
import { marketplaceFailingSourceRow } from "@/lib/marketplace/types";
import { readMarketplaceAutoCronState } from "@/lib/marketplace/store";
import { sourcesFailingInARow } from "@/lib/source-health";
import { readSourceHealth } from "@/lib/source-health-store";
import { listDealerShadowJobs } from "@/lib/dealer-data-job-store";
import { buildDealerShadowStats, dealerShadowStatsLine } from "@/lib/dealer-shadow-stats";
import { vinScanBrowserProblems, vinScanBrowserProblemsLine } from "@/lib/vin-scan/browser-usage";
import { vinScanCanarySummaryLine, vinScanSourceLabel } from "@/lib/vin-scan/canary-alert";
import { readVinScanBrowserUsage, readVinScanCanaryDoc } from "@/lib/vin-scan/monitor-store";

async function loadVinScanLines(nowMs: number): Promise<string[]> {
  const [canary, usage] = await Promise.all([
    readVinScanCanaryDoc().catch(() => null),
    readVinScanBrowserUsage().catch(() => null),
  ]);
  const lines = [
    canary ? vinScanCanarySummaryLine(canary, nowMs) : null,
    usage ? vinScanBrowserProblemsLine(vinScanBrowserProblems(usage, nowMs), vinScanSourceLabel) : null,
  ];
  return lines.filter((l): l is string => Boolean(l));
}

export type MorningSummaryLoad = {
  summary: MorningSummary;
  stripeError: string | null;
  /** Jau nolasītie dati e-pasta pārbaudēm (lib/morning-checks-load.ts), lai tos nelasa otrreiz. */
  raw: {
    rows: AdminOrderRow[];
    rowsIncomplete: boolean;
    orders: Map<string, ReconcileOrder>;
    hasInvoice: (orderId: string) => boolean;
    offers: UpsellOfferSnapshot[];
    peeks: ListingPeekEntry[] | null;
  };
};

/** Viegls rīta skats: tie paši SLA avoti kā sarakstam, bez OrderDetailWorkspace. */
export async function loadMorningSummary(nowMs = Date.now()): Promise<MorningSummaryLoad> {
  // Avotu veselība un izmaksu brīdinājumi nav atkarīgi no pasūtījumiem - lasa paralēli (agrāk 3. secīgais posms).
  const sideLoads = Promise.all([
    Promise.all([
      readSourceHealth()
        .then((doc) => sourcesFailingInARow(doc, 3))
        .catch(() => []),
      // mobile.de ielāde (Apify): ja kļūme turpinās, rinda tajā pašā sarakstā.
      readMarketplaceAutoCronState()
        .then((state) => marketplaceFailingSourceRow(state))
        .catch(() => null),
    ]).then(([sources, mobile]) => (mobile ? [...sources, mobile] : sources)),
    loadCostAlerts(resolveCostMonth(null, nowMs), nowMs).catch(() => []),
    listDealerShadowJobs()
      .then((jobs) => dealerShadowStatsLine(buildDealerShadowStats(jobs)))
      .catch(() => null),
    loadVinScanLines(nowMs).catch(() => []),
    Promise.all([
      loadDailyBackupWarningLine(nowMs).catch(() => null),
      loadOffsiteBackupWarningLine(nowMs).catch(() => null),
    ]).then((lines) => lines.filter(Boolean).join("\n") || null),
  ]);
  const [{ rows, stripeError }, peeks] = await Promise.all([
    listAdminOrders(),
    listListingPeeks(200).catch((err) => {
      console.error("[morning-summary] listing peeks read failed", err instanceof Error ? err.message : err);
      return null;
    }),
  ]);
  const orders = filterAdminOrdersForDashboard(rows, false);
  const ids = orders.map((o) => o.id);
  const [done, upsell, drafts] = await Promise.all([
    getAuditDeadlineStateMap(ids),
    readUpsellDisplayOffers(ids),
    readOrderDraftSummaries(ids),
  ]);

  const inputs: MorningSummaryOrderInput[] = orders.map((o) => {
    const draft = drafts.get(o.id);
    const overlay = upsellListOverlay(upsell.get(o.id) ?? []);
    return {
      id: o.id,
      created: o.created,
      deadlineFromUnix: overlay?.paidAtUnix ?? null,
      auditComplete: Boolean(done.get(o.id)?.complete),
      isB2bPack: isB2bPackAdminOrder(o),
      partnerId: o.partnerId ?? null,
      urgentDeadlineIso: o.urgent?.deadlineIso ?? null,
      fullyReversed: adminOrderFullyReversed(o),
      reopened: Boolean(done.get(o.id)?.reopened),
      checkoutLine: overlay?.targetLine ?? o.checkoutLine ?? null,
      amountTotalCents: overlay?.targetCents ?? o.amountTotal ?? null,
      makeModel: draft?.makeModel ?? null,
      vin: draft?.vin || o.vin,
      customerName: draft?.customerName || o.companyName || null,
      customerEmail: draft?.customerEmail || o.customerEmail,
    };
  });

  const [failingSources, costAlerts, dealerShadowLine, vinScanLines, offsiteBackupLine] = await sideLoads;

  return {
    summary: {
      ...buildMorningSummary(inputs, peeks ?? [], nowMs),
      ...(peeks ? {} : { peeksUnavailable: true }),
      failingSources,
      costAlerts,
      dealerShadowLine,
      vinScanLines,
      offsiteBackupLine,
    },
    stripeError: [stripeError, peeks ? null : MORNING_PEEKS_UNAVAILABLE_LINE].filter(Boolean).join(" ") || null,
    raw: {
      rows: orders,
      rowsIncomplete: stripeError !== null,
      orders: new Map(
        inputs.map((o) => [
          o.id,
          {
            id: o.id,
            makeModel: o.makeModel ?? null,
            vin: o.vin ?? null,
            auditComplete: Boolean(o.auditComplete),
            reopened: Boolean(o.reopened),
            isB2bPack: Boolean(o.isB2bPack),
            fullyReversed: Boolean(o.fullyReversed),
          },
        ]),
      ),
      hasInvoice: (id) => Boolean(drafts.get(id)?.invoicePdfUrl),
      offers: [...upsell.values()].flat(),
      peeks,
    },
  };
}
