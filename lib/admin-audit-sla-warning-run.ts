import "server-only";

import {
  auditDeadlineUnix,
  collectAuditSlaWarningCandidates,
  formatAuditDeadlineRemaining,
  orderDeadlineAnchor,
  shouldSendAuditSlaWarning,
} from "@/lib/admin-audit-deadline";
import {
  isAuditSlaWarningStoreDurable,
  markAuditSlaWarned,
  readAuditSlaWarningMap,
} from "@/lib/admin-audit-sla-warning-store";
import { getAuditDeadlineStateMap } from "@/lib/admin-audit-complete-store";
import { filterAdminOrdersForDashboard } from "@/lib/admin-order-amount-filter";
import { adminOrderFullyReversed, listAdminOrders } from "@/lib/admin-orders";
import type { OrderFlagsIndexDoc } from "@/lib/admin-orders-flags-index-core";
import { readOrderFlagsIndex } from "@/lib/admin-orders-flags-index-store";
import { isB2bPackAdminOrder } from "@/lib/b2b-partner-orders";
import { notifyAdminAuditSlaWarning } from "@/lib/notify";
import { upsellListOverlay } from "@/lib/order-upsell";
import { readUpsellDisplayOffers } from "@/lib/order-upsell-store";
import { getPublicSiteOrigin } from "@/lib/site-url";

/**
 * Cron: 3 h pirms sagatavošanas termiņa (audits 48 h, dīlera dati 36 h; «Steidzami» - solītais brīdis).
 * Nav IRISS LIST izsoļu atgādinājums.
 * Auth un kanāli: esošie CRON_SECRET / ADMIN_NOTIFY_EMAIL / SMTP / Telegram. Nav jaunu atslēgu.
 */

export type AuditSlaWarningRunResult = {
  ok: true;
  durable: boolean;
  candidates: number;
  sent: number;
  skippedAlready: number;
  skippedNoChannel: number;
  skippedStore: number;
  errors: number;
};

/** Garākais sagatavošanas termiņš (48 h) + 2 dienu rezerve. */
const SLA_LOOKBACK_SEC = 4 * 24 * 60 * 60;

/**
 * Kuriem pasūtījumiem jālasa avota faili («Izpildīts», piepirkums). Cron strādā ik 15 min, un termiņš ir ≤ 48 h,
 * tāpēc vecs pasūtījums brīdinājumam der tikai tad, ja tam ir piepirkums (tas sāk termiņu no jauna).
 * Piepirkumus redz karodziņu indeksā (1 lasījums); ja indeksa vai ieraksta nav - lasa avotu, kā līdz šim.
 */
export function ordersNeedingSlaCheck<T extends { id: string; created: number }>(
  orders: readonly T[],
  index: Pick<OrderFlagsIndexDoc, "entries"> | null,
  nowMs: number,
): T[] {
  const since = Math.floor(nowMs / 1000) - SLA_LOOKBACK_SEC;
  return orders.filter((o) => {
    if (o.created >= since) return true;
    const entry = index?.entries[o.id];
    return !entry || (entry.upsell?.length ?? 0) > 0;
  });
}

/**
 * Indeksu atjauno tikai atvērts admins. Ja kāds ieraksts tajā pazudis, brīdinājums nedrīkst klusēt ilgi -
 * reizi 2 stundās visu lasa no avota.
 */
export function isFullSlaCheckRun(nowMs: number): boolean {
  const d = new Date(nowMs);
  return d.getUTCHours() % 2 === 0 && d.getUTCMinutes() < 15;
}

export async function runAdminAuditSlaWarnings(nowMs = Date.now()): Promise<AuditSlaWarningRunResult> {
  const durable = isAuditSlaWarningStoreDurable();
  const [{ rows }, flagsIndex] = await Promise.all([listAdminOrders(), readOrderFlagsIndex()]);
  const orders = ordersNeedingSlaCheck(filterAdminOrdersForDashboard(rows, false), isFullSlaCheckRun(nowMs) ? null : flagsIndex, nowMs);
  const ids = orders.map((o) => o.id);
  const [done, upsell] = await Promise.all([getAuditDeadlineStateMap(ids), readUpsellDisplayOffers(ids)]);

  const annotated = orders.map((o) => {
    const overlay = upsellListOverlay(upsell.get(o.id) ?? []);
    return {
      id: o.id,
      created: o.created,
      vin: o.vin ?? null,
      deadlineFromUnix: overlay?.paidAtUnix ?? null,
      urgentDeadlineIso: o.urgent?.deadlineIso ?? null,
      partnerId: o.partnerId ?? null,
      auditComplete: Boolean(done.get(o.id)?.complete),
      isB2bPack: isB2bPackAdminOrder(o),
      fullyReversed: adminOrderFullyReversed(o),
      reopened: Boolean(done.get(o.id)?.reopened),
      // Termiņa garums pēc produkta (piepirkumam - mērķa produkts).
      checkoutLine: overlay?.targetLine ?? o.checkoutLine ?? null,
      amountTotalCents: overlay?.targetCents ?? o.amountTotal ?? null,
    };
  });

  const candidates = collectAuditSlaWarningCandidates(annotated, nowMs);
  const warned = durable ? await readAuditSlaWarningMap(candidates.map((c) => c.id)) : new Map();

  let sent = 0;
  let skippedAlready = 0;
  let skippedNoChannel = 0;
  let skippedStore = 0;
  let errors = 0;

  const origin = getPublicSiteOrigin();

  for (const row of candidates) {
    const { startUnix, windowMs } = orderDeadlineAnchor(row);
    const deadlineUnix = auditDeadlineUnix(startUnix, windowMs);
    if (!shouldSendAuditSlaWarning(warned.get(row.id)?.deadlineUnix, deadlineUnix)) {
      skippedAlready++;
      continue;
    }
    if (!durable) {
      skippedStore++;
      continue;
    }

    const { label } = formatAuditDeadlineRemaining(startUnix, nowMs, windowMs);
    const adminUrl = `${origin}/admin/orders/${encodeURIComponent(row.id)}`;
    try {
      const channels = await notifyAdminAuditSlaWarning({
        sessionId: row.id,
        vin: row.vin,
        remainingLabel: label,
        adminUrl,
      });
      if (!channels.email && !channels.telegram) {
        skippedNoChannel++;
        continue;
      }
      const marked = await markAuditSlaWarned(row.id, deadlineUnix);
      if (!marked.ok) {
        skippedStore++;
        continue;
      }
      sent++;
    } catch (e) {
      console.error("[audit-sla-warning] notify failed", row.id, e);
      errors++;
    }
  }

  return {
    ok: true,
    durable,
    candidates: candidates.length,
    sent,
    skippedAlready,
    skippedNoChannel,
    skippedStore,
    errors,
  };
}
