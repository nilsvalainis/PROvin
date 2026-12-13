import "server-only";

import { applyAdifyHistoryLate } from "@/lib/admin-ss-lv-adify-autofill";
import { upsertOrderDraftAutoIngest, patchOrderDraft, readOrderDraft, isSafeOrderDraftSessionId } from "@/lib/admin-order-draft-store";
import { mergeSourceBlocksWithDefaults, tirgusPriceHistoryHasRows } from "@/lib/admin-source-blocks";
import { cronSecretGate } from "@/lib/cron-bearer";
import { getSiteOrigin } from "@/lib/email/mail-config";
import { fetchListingPriceHistory } from "@/lib/listing-price-history";
import { fetchListingAiSnapshot } from "@/lib/listing-scrape-server";
import { isMobileDePageUrl } from "@/lib/marketplace/mobile-de-guard";
import { checkHistoryVehicle, orderReferenceFacts } from "@/lib/listing-same-vehicle";

/**
 * Pēc apmaksas sludinājuma vēsture nav ielasījusies (Adify / Tirgus Dati bloķēja serveri).
 * Fona maršruts to mēģina vēl 2x ar to pašu ielasi, ko izmanto admina poga «Ielasīt vēsturi»
 * (`fetchListingPriceHistory`), un statusu raksta melnraksta `autoIngest.parts.listing`.
 */

export const LISTING_HISTORY_RETRY_ROUTE = "/api/cron/order-listing-history-retry";
/** Pauze pirms 1. un 2. atkārtojuma (kopā ar ielasi iekļaujas 300 s). */
export const LISTING_HISTORY_RETRY_DELAYS_MS = [60_000, 60_000] as const;
export const LISTING_PART_PENDING = "history_pending";
export const LISTING_PART_FAILED = "history_failed";

const LOG = "[order-listing-history-retry]";

export function listingHistoryRetryRouteGate(authorization: string | null | undefined) {
  return cronSecretGate(authorization);
}

async function setListingPart(sessionId: string, value: string): Promise<void> {
  const draft = await readOrderDraft(sessionId).catch(() => null);
  const prev = draft?.autoIngest;
  await upsertOrderDraftAutoIngest(sessionId, {
    at: new Date().toISOString(),
    parts: { ...(prev?.parts ?? {}), listing: value },
  }).catch(() => null);
}

export type ListingHistoryRetryOutcome = "filled" | "already" | "missing" | "other_vehicle" | "error";

/** Viens mēģinājums: ielasa vēsturi un papildina tirgus bloku (operatora laukus nepārraksta). */
export async function retryListingHistoryOnce(sessionId: string, listingUrl: string): Promise<ListingHistoryRetryOutcome> {
  const url = listingUrl.trim();
  if (!isSafeOrderDraftSessionId(sessionId) || !url || isMobileDePageUrl(url)) return "error";
  const before = await readOrderDraft(sessionId).catch(() => null);
  if (tirgusPriceHistoryHasRows(mergeSourceBlocksWithDefaults(before?.workspace?.sourceBlocks).tirgus.priceHistory)) {
    return "already";
  }
  const [snap, scrape] = await Promise.all([
    fetchListingPriceHistory(url).catch(() => null),
    fetchListingAiSnapshot(url).catch(() => null),
  ]);
  if (!snap?.found) return "missing";
  for (let attempt = 0; attempt < 3; attempt++) {
    const draft = await readOrderDraft(sessionId).catch(() => null);
    if (!draft?.workspace) return "error";
    const blocks = mergeSourceBlocksWithDefaults(draft.workspace.sourceBlocks);
    // Cita auto vēsturi (Adify / tirgusdati.lv sasaistīja citu sludinājumu) nelieto.
    const ref = orderReferenceFacts({
      orderVin: draft.orderEdits?.vin,
      csdd: blocks.csdd.registry?.data,
      csddBlock: blocks.csdd,
      clientListing: scrape,
    });
    if (!checkHistoryVehicle(snap, url, ref).accepted) return "other_vehicle";
    const nextTirgus = applyAdifyHistoryLate(blocks.tirgus, snap, scrape?.ok ? scrape.postedDateRaw : null);
    if (!nextTirgus) return "already";
    const res = await patchOrderDraft(
      sessionId,
      { workspace: { ...draft.workspace, sourceBlocks: { ...blocks, tirgus: nextTirgus } } },
      draft.workspaceRevision ? { expectedWorkspaceRevision: draft.workspaceRevision } : {},
    );
    if (res.ok) return "filled";
    if (res.error !== "stale_revision") return "error";
  }
  return "error";
}

export async function runListingHistoryRetries(
  sessionId: string,
  listingUrl: string,
  deps: { sleep?: (ms: number) => Promise<void>; retryOnce?: typeof retryListingHistoryOnce } = {},
): Promise<ListingHistoryRetryOutcome> {
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const retryOnce = deps.retryOnce ?? retryListingHistoryOnce;
  let last: ListingHistoryRetryOutcome = "missing";
  for (const delay of LISTING_HISTORY_RETRY_DELAYS_MS) {
    await sleep(delay);
    last = await retryOnce(sessionId, listingUrl).catch((): ListingHistoryRetryOutcome => "error");
    if (last === "filled" || last === "already") {
      await setListingPart(sessionId, "filled");
      return last;
    }
    if (last === "other_vehicle") {
      await setListingPart(sessionId, "history_other_vehicle");
      return last;
    }
  }
  await setListingPart(sessionId, LISTING_PART_FAILED);
  console.warn(LOG, "history still missing", { sessionId: sessionId.slice(-8), last });
  return last;
}

/** Nodod atkārtojumus fona maršrutam (savs 300 s budžets). false = nevar nodot, statuss paliek `history_missing`. */
export async function dispatchListingHistoryRetry(sessionId: string, listingUrl: string): Promise<boolean> {
  const secret = process.env.CRON_SECRET?.trim() ?? "";
  if (process.env.VERCEL_ENV !== "production" || !secret) return false;
  try {
    const res = await fetch(`${getSiteOrigin()}${LISTING_HISTORY_RETRY_ROUTE}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${secret}` },
      body: JSON.stringify({ sessionId, listingUrl }),
      signal: AbortSignal.timeout(15_000),
    });
    return res.ok;
  } catch (err) {
    console.warn(LOG, "dispatch failed", err instanceof Error ? err.message : "unknown");
    return false;
  }
}
