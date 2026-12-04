import { assignMarketplaceGroupIds, collapseMarketplaceListings, collapseMarketplaceListingsByOrder } from "@/lib/marketplace/dedupe";
import {
  decideMarketplaceBudget,
  marketplaceAutoMaxItemsPerProvider,
  marketplaceAutoMonthlyUsdCap,
  MARKETPLACE_LOADS_DISABLED_REASON,
  marketplaceLoadsEnabled,
  MARKETPLACE_RUNS_KEEP,
  marketplaceMaxItemsPerProvider,
  marketplaceMonthKey,
  marketplaceMonthlyUsdCap,
  usageSpentUsd,
  usageSpentUsdByTrigger,
} from "@/lib/marketplace/cost-caps";
import { normalizeMarketplaceListings } from "@/lib/marketplace/normalize";
import { attachMarketplacePriceCompare } from "@/lib/marketplace/price-compare";
import { marketplaceProviders } from "@/lib/marketplace/providers";
import {
  marketplaceQueryFromOrder,
  marketplaceOrderHasFetchBounds,
  marketplaceExtraRangeMissing,
  marketplaceStrictMissingFields,
  type MarketplaceOrderCriteria,
} from "@/lib/marketplace/query-from-order";
import {
  marketplaceQueryFromScan,
  marketplaceRadarExtraRangeMissing,
  marketplaceRadarMissingFields,
  marketplaceScanHasFetchBounds,
} from "@/lib/marketplace/query-from-scan";
import type { IrissScanRecord } from "@/lib/iriss-scan-types";
import {
  decideMobileDeActorStart,
  looksLikeAkamaiAccessDenied,
  mobileDeActorStartTimes,
  mobileDeAkamaiPauseMs,
  mobileDeCircuitAfterDenial,
  mobileDeMaxActorStartsPerHour,
  MOBILE_DE_CIRCUIT_OPEN_REASON,
} from "@/lib/marketplace/mobile-de-guard";
import {
  readMarketplaceListingsState,
  readMobileDeCircuit,
  readMarketplaceUsageMonth,
  writeMarketplaceListingsState,
  writeMobileDeCircuit,
  writeMarketplaceUsageMonth,
} from "@/lib/marketplace/store";
import { marketplaceListingExpiresAt, marketplaceListingVehicleId } from "@/lib/marketplace/to-listing-vehicle";
import { logRouteError } from "@/lib/api-route-errors";
import {
  MARKETPLACE_TOO_BROAD_ERROR,
  MARKETPLACE_TTL_DAYS,
  type ListingProvider,
  type MarketplaceLoadResult,
  type MarketplaceLoadTrigger,
  type MarketplaceOwnerKind,
  type MarketplacePlatform,
  type MarketplaceProviderId,
  type MarketplaceQuery,
  type MarketplaceRunRecord,
  type MarketplaceStoredListing,
} from "@/lib/marketplace/types";

export const MARKETPLACE_RADAR_AUTO_FORBIDDEN = "Radara ielāde ir tikai manuāla. Automātiska Apify ielāde radarā nav.";

export type MarketplaceLoadInput = {
  orderId: string;
  order: MarketplaceOrderCriteria;
  scan?: IrissScanRecord;
  ownerKind?: MarketplaceOwnerKind;
  platforms?: MarketplacePlatform[];
  maxItems?: number;
  sortNewest?: boolean;
  /** auto: cron. manual: tikai pēc pogas (explicit: true). */
  trigger?: MarketplaceLoadTrigger;
  /** Manuālajai ielādei obligāti true. Cron to nesūta. */
  explicit?: boolean;
  now?: string;
  providers?: ListingProvider[];
};

function platformsToProviderIds(platforms: readonly MarketplacePlatform[] | undefined): MarketplaceProviderId[] {
  if (!platforms?.length) return ["apify-mobilede", "apify-autoscout24"];
  return platforms.map((p) => (p === "autoscout24" ? "apify-autoscout24" : "apify-mobilede"));
}

function resolveOwnerKind(input: { ownerKind?: MarketplaceOwnerKind; scan?: IrissScanRecord }): MarketplaceOwnerKind {
  if (input.ownerKind === "radar" || input.scan) return "radar";
  return "order";
}

export function estimateMarketplaceLoad(input: {
  order: MarketplaceOrderCriteria;
  scan?: IrissScanRecord;
  ownerKind?: MarketplaceOwnerKind;
  platforms?: MarketplacePlatform[];
  maxItems?: number;
  providers?: ListingProvider[];
}) {
  const query = input.scan ? marketplaceQueryFromScan(input.scan) : marketplaceQueryFromOrder(input.order);
  const maxItems = input.maxItems ?? marketplaceMaxItemsPerProvider();
  const providers = input.providers ?? marketplaceProviders(platformsToProviderIds(input.platforms));
  const estimates = providers.map((p) => p.estimateCost(query, maxItems));
  return { query, maxItems, providers, estimates };
}

export async function previewMarketplaceLoad(input: {
  order: MarketplaceOrderCriteria;
  scan?: IrissScanRecord;
  ownerKind?: MarketplaceOwnerKind;
  platforms?: MarketplacePlatform[];
  maxItems?: number;
  providers?: ListingProvider[];
}) {
  const preview = estimateMarketplaceLoad(input);
  const usage = await readMarketplaceUsageMonth();
  const budget = decideMarketplaceBudget({ estimates: preview.estimates, usage });
  const radar = resolveOwnerKind(input) === "radar";
  return {
    ...preview,
    budget,
    queryReady: radar
      ? Boolean(input.scan && marketplaceScanHasFetchBounds(input.scan))
      : marketplaceOrderHasFetchBounds(input.order),
    missingFields: radar
      ? input.scan
        ? marketplaceRadarMissingFields(input.scan)
        : ["marka"]
      : marketplaceStrictMissingFields(input.order),
    needsOneOfExtra: radar
      ? input.scan
        ? marketplaceRadarExtraRangeMissing(input.scan)
        : true
      : marketplaceExtraRangeMissing(input.order),
    usageMonth: usage.month,
  };
}

function storedFromNormalized(
  item: ReturnType<typeof attachMarketplacePriceCompare<ReturnType<typeof assignMarketplaceGroupIds>[number]>>[number],
  orderId: string,
): MarketplaceStoredListing {
  return {
    ...item,
    id: marketplaceListingVehicleId(item.platform, item.externalId),
    orderId,
    tenantScope: "iriss",
    expiresAt: marketplaceListingExpiresAt(item.fetchedAt, MARKETPLACE_TTL_DAYS),
  };
}

function mergeStored(previous: readonly MarketplaceStoredListing[], incoming: readonly MarketplaceStoredListing[]): MarketplaceStoredListing[] {
  const map = new Map<string, MarketplaceStoredListing>();
  for (const item of previous) map.set(`${item.orderId}|${item.platform}|${item.externalId}`, item);
  for (const item of incoming) map.set(`${item.orderId}|${item.platform}|${item.externalId}`, item);
  return [...map.values()];
}

function resolveLoadTrigger(input: MarketplaceLoadInput): MarketplaceLoadTrigger {
  return input.trigger === "auto" ? "auto" : "manual";
}

/**
 * Manuāli: tikai pēc pogas (explicit: true). Auto: tikai no cron sweep.
 */
export async function loadMarketplaceForOrder(input: MarketplaceLoadInput): Promise<MarketplaceLoadResult> {
  const trigger = resolveLoadTrigger(input);
  const ownerKind = resolveOwnerKind(input);
  if (ownerKind === "radar" && trigger === "auto") {
    return {
      ok: false,
      blocked: true,
      error: MARKETPLACE_RADAR_AUTO_FORBIDDEN,
      added: 0,
      grouped: 0,
      estimatedUsd: 0,
      remainingMonthlyUsd: 0,
    };
  }
  if (trigger === "manual" && input.explicit !== true) {
    return { ok: false, blocked: true, error: "explicit_required", added: 0, grouped: 0, estimatedUsd: 0, remainingMonthlyUsd: 0 };
  }
  const orderId = input.orderId.trim();
  if (!orderId) {
    return { ok: false, error: "order_required", added: 0, grouped: 0, estimatedUsd: 0, remainingMonthlyUsd: 0 };
  }
  const tooBroad = ownerKind === "radar"
    ? !(input.scan && marketplaceScanHasFetchBounds(input.scan))
    : !marketplaceOrderHasFetchBounds(input.order);
  if (tooBroad) {
    return {
      ok: false,
      blocked: true,
      error: MARKETPLACE_TOO_BROAD_ERROR,
      missingFields:
        ownerKind === "radar"
          ? input.scan
            ? marketplaceRadarMissingFields(input.scan)
            : ["marka"]
          : marketplaceStrictMissingFields(input.order),
      needsOneOfExtra:
        ownerKind === "radar"
          ? input.scan
            ? marketplaceRadarExtraRangeMissing(input.scan)
            : true
          : marketplaceExtraRangeMissing(input.order),
      added: 0,
      grouped: 0,
      estimatedUsd: 0,
      remainingMonthlyUsd: 0,
    };
  }
  if (!marketplaceLoadsEnabled()) {
    return {
      ok: false,
      blocked: true,
      error: MARKETPLACE_LOADS_DISABLED_REASON,
      added: 0,
      grouped: 0,
      estimatedUsd: 0,
      remainingMonthlyUsd: 0,
      chargedUsd: 0,
      monthlyUsedUsd: 0,
    };
  }
  const maxItems =
    input.maxItems ?? (trigger === "auto" ? marketplaceAutoMaxItemsPerProvider() : marketplaceMaxItemsPerProvider());
  const preview = await previewMarketplaceLoad({ ...input, maxItems });
  if (!preview.budget.allowed) {
    return {
      ok: false,
      blocked: true,
      error: preview.budget.reason,
      added: 0,
      grouped: 0,
      estimatedUsd: preview.budget.estimatedUsd,
      remainingMonthlyUsd: preview.budget.remainingMonthlyUsd,
    };
  }
  if (trigger === "auto") {
    const autoCap = marketplaceAutoMonthlyUsdCap();
    const autoUsed = usageSpentUsdByTrigger(await readMarketplaceUsageMonth(marketplaceMonthKey(new Date(input.now ?? Date.now()))), "auto");
    const remainingAuto = Math.round((autoCap - autoUsed) * 1000) / 1000;
    if (preview.budget.estimatedUsd > remainingAuto + 1e-9) {
      return {
        ok: false,
        blocked: true,
        error: "budžets sasniegts",
        added: 0,
        grouped: 0,
        estimatedUsd: preview.budget.estimatedUsd,
        remainingMonthlyUsd: preview.budget.remainingMonthlyUsd,
      };
    }
  }
  const unconfigured = preview.estimates.filter((e) => !e.configured);
  if (unconfigured.length === preview.estimates.length) {
    return {
      ok: false,
      blocked: true,
      error: unconfigured[0]?.reason || "token_missing",
      added: 0,
      grouped: 0,
      estimatedUsd: preview.budget.estimatedUsd,
      remainingMonthlyUsd: preview.budget.remainingMonthlyUsd,
    };
  }

  const now = input.now ?? new Date().toISOString();
  const startedAt = now;
  const nowMs = Date.parse(now);
  const gateNowMs = Number.isFinite(nowMs) ? nowMs : Date.now();
  const query: MarketplaceQuery = preview.query;
  const collected = [];
  let chargedUsd = 0;
  const notes: string[] = [];
  const apifyRunIds: string[] = [];
  const providerCharges: Array<{ providerId: MarketplaceProviderId; usd: number; items: number }> = [];
  const circuit = await readMobileDeCircuit();
  const usageForGate = await readMarketplaceUsageMonth(marketplaceMonthKey(new Date(gateNowMs)));
  let attemptedSearch = false;
  for (const provider of preview.providers) {
    const estimate = preview.estimates.find((e) => e.providerId === provider.id && e.platform === provider.platform);
    if (!estimate?.configured) {
      notes.push(`${provider.label}: ${estimate?.reason || "nav konfigurēts"}`);
      continue;
    }
    if (provider.platform === "mobilede") {
      const decision = decideMobileDeActorStart({
        nowMs: gateNowMs,
        pausedUntilMs: Date.parse(circuit.pausedUntil) || 0,
        recentStartMs: mobileDeActorStartTimes(usageForGate.entries),
        maxPerHour: mobileDeMaxActorStartsPerHour(),
      });
      if (!decision.allowed) {
        notes.push(decision.reason);
        continue;
      }
    }
    try {
      attemptedSearch = true;
      const found = await provider.search(query, {
        maxItems: preview.maxItems,
        maxUsd: preview.budget.perRunCapUsd,
        ...(input.sortNewest ? { sortNewest: true } : {}),
      });
      const actual = Number.isFinite(found.chargedUsd) ? found.chargedUsd : 0;
      chargedUsd += actual;
      if (found.apifyRunId?.trim()) apifyRunIds.push(found.apifyRunId.trim());
      const normalized = normalizeMarketplaceListings(provider.platform, provider.id, found.items, now);
      collected.push(...normalized);
      providerCharges.push({
        providerId: provider.id,
        usd: actual,
        items: normalized.length,
      });
      console.info("[marketplace]", {
        provider: provider.id,
        apifyRunId: found.apifyRunId ?? "",
        status: found.error ? "failed" : "ok",
        items: normalized.length,
        chargedUsd: actual,
      });
      if (found.error) notes.push(found.error);
      if (provider.platform === "mobilede" && found.error && looksLikeAkamaiAccessDenied(found.error)) {
        const tripped = mobileDeCircuitAfterDenial(Date.now(), found.error, mobileDeAkamaiPauseMs());
        const saved = await writeMobileDeCircuit(tripped);
        if (!saved.ok) console.warn("[marketplace] mobile.de Akamai pauzi neizdevās saglabāt");
        else console.warn("[marketplace] mobile.de Akamai pauze līdz", tripped.pausedUntil);
        notes.push(MOBILE_DE_CIRCUIT_OPEN_REASON);
      }
    } catch (e) {      logRouteError("marketplace/load", e);

      notes.push(`${provider.label}: ${e instanceof Error ? e.message : "kļūda"}`);
    }
  }

  if (!attemptedSearch) {
    return {
      ok: false,
      blocked: true,
      error: notes.join(" ") || MOBILE_DE_CIRCUIT_OPEN_REASON,
      added: 0,
      grouped: 0,
      estimatedUsd: preview.budget.estimatedUsd,
      remainingMonthlyUsd: preview.budget.remainingMonthlyUsd,
    };
  }

  const grouped = collapseMarketplaceListings(assignMarketplaceGroupIds(collected));
  const compared = attachMarketplacePriceCompare(grouped);
  const stored = compared.map((item) => storedFromNormalized(item, orderId));
  const previous = await readMarketplaceListingsState();
  const nextItems = collapseMarketplaceListingsByOrder(mergeStored(previous.items, stored));
  const runId = `mkt-${now.replace(/[:.]/g, "-")}-${orderId.slice(0, 8)}`;
  const usage = await readMarketplaceUsageMonth(marketplaceMonthKey(new Date(now)));
  usage.capUsd = marketplaceMonthlyUsdCap();
  let monthUsd = usageSpentUsd(usage);
  for (const charge of providerCharges) {
    monthUsd += charge.usd;
    usage.entries.push({
      runId,
      orderId,
      providerId: charge.providerId,
      items: stored.filter((s) => s.providerId === charge.providerId).length,
      usd: charge.usd,
      monthUsd,
      at: now,
      trigger,
    });
  }
  const run: MarketplaceRunRecord = {
    id: runId,
    orderId,
    tenantScope: "iriss",
    ownerKind,
    providers: preview.providers.map((p) => p.id),
    query,
    maxItems: preview.maxItems,
    maxUsd: preview.budget.perRunCapUsd,
    estimatedUsd: preview.budget.estimatedUsd,
    chargedUsd,
    monthUsd,
    itemCount: collected.length,
    keptCount: stored.length,
    rejectedCount: Math.max(0, collected.length - stored.length),
    startedAt,
    finishedAt: new Date().toISOString(),
    status: stored.length > 0 ? (notes.length ? "partial" : "ok") : notes.length ? "failed" : "ok",
    trigger,
    note: notes.join(" "),
    apifyRunIds,
  };
  const write = await writeMarketplaceListingsState({
    version: 1,
    updatedAt: run.finishedAt,
    items: nextItems,
    runs: [...previous.runs, run].slice(-MARKETPLACE_RUNS_KEEP),
  });
  if (!write.ok) {
    return {
      ok: false,
      error: write.error,
      added: 0,
      grouped: 0,
      estimatedUsd: preview.budget.estimatedUsd,
      remainingMonthlyUsd: preview.budget.remainingMonthlyUsd,
    };
  }

  await writeMarketplaceUsageMonth(usage);

  const groupCount = new Set(stored.map((s) => s.groupId)).size;
  const failed = run.status === "failed";
  return {
    ok: !failed,
    ...(notes.length ? { error: notes.join(" ") } : {}),
    run,
    added: stored.length,
    grouped: stored.length - groupCount,
    estimatedUsd: preview.budget.estimatedUsd,
    chargedUsd,
    monthlyUsedUsd: monthUsd,
    remainingMonthlyUsd: preview.budget.remainingMonthlyUsd - chargedUsd,
  };
}
