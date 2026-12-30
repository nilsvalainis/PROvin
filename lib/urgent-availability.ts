import "server-only";

import { getStripe } from "@/lib/stripe";
import { readUrgentSettings } from "@/lib/urgent-order-store";
import {
  rigaDayStartMs,
  urgentAvailability,
  urgentOpenToday,
  type UrgentOpen,
  type UrgentProduct,
  type UrgentQuote,
  type UrgentSettings,
} from "@/lib/urgent-order";

/**
 * Steidzamo auditu skaits šodien (Rīgas diena): apmaksātās Stripe Checkout sesijas ar `metadata.urgent=1`
 * un audita līniju. Tikai lasa. Neapmaksātas/pamestas sesijas neskaitās.
 */
type StripeListLike = {
  checkout: {
    sessions: {
      list: (params: Record<string, unknown>) => Promise<{
        data: Array<{ id: string; payment_status?: string | null; metadata?: Record<string, string> | null }>;
        has_more: boolean;
      }>;
    };
  };
};

const MAX_PAGES = 5;

export function isUrgentAuditSession(s: { payment_status?: string | null; metadata?: Record<string, string> | null }): boolean {
  const m = s.metadata ?? {};
  if (m.urgent !== "1") return false;
  if (s.payment_status && s.payment_status !== "paid") return false;
  const line = (m.checkout_line ?? "").trim();
  return line === "premium" || line === "audit" || line === "audits";
}

export async function countUrgentAuditsToday(stripe: StripeListLike, nowMs: number): Promise<number> {
  const since = Math.floor(rigaDayStartMs(nowMs) / 1000);
  let count = 0;
  let startingAfter: string | undefined;
  for (let page = 0; page < MAX_PAGES; page++) {
    const res = await stripe.checkout.sessions.list({
      limit: 100,
      status: "complete",
      created: { gte: since },
      ...(startingAfter ? { starting_after: startingAfter } : {}),
    });
    for (const s of res.data) if (isUrgentAuditSession(s)) count++;
    if (!res.has_more || res.data.length === 0) break;
    startingAfter = res.data[res.data.length - 1]!.id;
  }
  return count;
}

const COUNT_TTL_MS = 60_000;
let countMemo: { at: number; day: number; value: number } | null = null;

export type UrgentAvailabilityResult = {
  settings: UrgentSettings;
  auditsToday: number;
  open: UrgentOpen;
  quotes: Record<UrgentProduct, UrgentQuote | null>;
};

/**
 * Pieejamība tagad. `fresh` - checkout brīdī (bez keša). Ja Stripe skaitīšana neizdodas,
 * steidzamos auditus NErāda (drošāk nekā pārsniegt limitu); dīlera datiem limita nav.
 */
export async function getUrgentAvailability(opts: { fresh?: boolean; nowMs?: number } = {}): Promise<UrgentAvailabilityResult> {
  const nowMs = opts.nowMs ?? Date.now();
  const settings = await readUrgentSettings({ fresh: opts.fresh });
  let auditsToday = 0;
  if (settings.enabled && settings.auditDailyLimit > 0) {
    const day = rigaDayStartMs(nowMs);
    if (!opts.fresh && countMemo && countMemo.day === day && nowMs - countMemo.at < COUNT_TTL_MS) {
      auditsToday = countMemo.value;
    } else {
      try {
        auditsToday = await countUrgentAuditsToday(getStripe() as unknown as StripeListLike, nowMs);
        countMemo = { at: nowMs, day, value: auditsToday };
      } catch (e) {
        console.warn("[urgent] audit count failed", e instanceof Error ? e.message.slice(0, 200) : e);
        auditsToday = Number.POSITIVE_INFINITY;
      }
    }
  }
  return {
    settings,
    auditsToday,
    open: urgentOpenToday({ settings, auditsToday }),
    quotes: urgentAvailability({ settings, auditsToday, nowMs }),
  };
}
