import "server-only";

import {
  isIrissListingsRawStoreEnabled,
  readIrissListingMatchState,
  readIrissListingsDismissed,
  readIrissListingsLatestView,
  writeIrissListingsRawBundle,
  writeIrissListingsRun,
} from "@/lib/iriss-listings-aggregate-store";
import { dismissedHiddenIds } from "@/lib/iriss-listings-dismiss";
import { trimOutsideListings } from "@/lib/iriss-listings-outside";
import { irissHitStatusIsManual, type IrissOrderFit } from "@/lib/iriss-order-fit";
import { fetchAutobidSource, randomPauseMs } from "@/lib/iriss-listings-autobid-fetch";
import { fetchEcarstradeSource } from "@/lib/iriss-listings-ecarstrade-fetch";
import { fillListingPowerKwField, rejectExcludedIrissListings } from "@/lib/iriss-listings-exclude-rules";
import {
  applyListingEntryFilter,
  listingSearchNeedsMake,
  listingSourceHasMakeParams,
} from "@/lib/iriss-listings-search-filter";
import { formatFetchError } from "@/lib/iriss-listings-fetch-error";
import { reconcileVehicles, sourceKey, type IrissFetchedVehicle } from "@/lib/iriss-listings-reconcile";
import {
  fetchViaIrissRelay,
  readIrissRelayConfig,
  preferEcarstradeGroupsNeedingPrice,
  shouldUseEcarstradeVercelFallback,
  storedEcarstradeIdsNeedingPrice,
} from "@/lib/iriss-listings-relay";
import { isIrissListingsAutomaticSlot, isIrissListingsContinuationWindow } from "@/lib/iriss-listings-schedule";
import { cleanHttpUrl, detectIrissListingPlatform, normalizeAllowedListingSourceUrl } from "@/lib/iriss-listings-platform";
import { irissOrderSearchBrandModel } from "@/lib/iriss-extra-models";
import { enrichListingSearchUrl } from "@/lib/iriss-listings-search-filter";
import { primeListingSearchCostsFromStore } from "@/lib/iriss-listings-search-costs-store";
import {
  buildIrissListingSources,
  groupIrissListingSources,
  irissListingSourceId,
  irissListingVehicleId,
  listingFetchUrl,
  type IrissListingSource,
  type IrissListingSourceGroup,
} from "@/lib/iriss-listings-sources";
import {
  canStartListingJob,
  capEcarstradeRelayGroups,
  capListingJobTimeoutMs,
  DIRECT_FETCH_HEADROOM_MS,
  ECARSTRADE_RELAY_HEADROOM_MS,
  ECARSTRADE_RELAY_PER_BATCH,
  fanOutFetchedVehicles,
  IRISS_LISTINGS_ROUTE_MAX_DURATION_MS,
  listingSyncProgress,
  listingSyncRouteDeadlineMs,
  mergeListingSourceRuns,
  orderListingSyncGroups,
  RELAY_FETCH_HEADROOM_MS,
  remainingListingSyncRouteMs,
  runBounded,
  selectListingSyncQueue,
} from "@/lib/iriss-listings-sync-plan";
import type {
  IrissListingSourceRun,
  IrissListingSourceStatus,
  IrissListingSyncRunSummary,
  IrissListingVehicle,
  IrissRadarRead,
  IrissListingsLatestView,
  IrissListingsRawBundle,
  IrissListingsSyncProgress,
} from "@/lib/iriss-listings-types";
import { computeListingVatHealth, logListingVatHealth } from "@/lib/iriss-listings-vat";
import { refreshIrissListingMatches } from "@/lib/iriss-listing-match-store";
import { listIrissPasutijumi, readIrissListingMarks, readIrissListingOrderOv, readIrissPasutijums } from "@/lib/iriss-pasutijumi-store";
import { isIrissPasutijumsSearchOn, isIrissPasutijumsWorkingStatus } from "@/lib/iriss-pasutijumi-types";
import { listingMatchesOrderMakeModel } from "@/lib/iriss-listing-order-gate";
import { fetchIrissAuctionDetailViaRelay } from "@/lib/iriss-auction-detail-relay";
import { engineFromRelayDetail } from "@/lib/iriss-listings-engine-cc";
import { applyIrissRadarEngine, mergeIrissRadarReads, type IrissRadarApplyContext } from "@/lib/iriss-radar-engine";
import { irissScanSourceRows, isIrissScanOrderId } from "@/lib/iriss-scan-listings";
import { listIrissScan } from "@/lib/iriss-scan-store";

export type IrissListingsSyncResult = {
  ok: boolean;
  skipped?: "already_ran_this_hour" | "already_done" | "continuation_not_allowed";
  /** Vēl ir nenolasīti meklējumi šajā dienas ciklā (Nolasīt turpina no kursora). */
  continueSync?: boolean;
  warnings: string[];
  summary: IrissListingSyncRunSummary;
  view: IrissListingsLatestView;
  progress: IrissListingsSyncProgress;
};

function envInt(name: string, fallback: number, min: number, max: number): number {
  const n = Number.parseInt(process.env[name] ?? "", 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Autobid pēc noklusējuma lasa Vercel publiski; `IRISS_LISTINGS_AUTOBID_VIA_RELAY=1` lasa caur releju ar ielogotu profilu. */
function autobidViaRelay(): boolean {
  return /^(1|true|yes)$/i.test(process.env.IRISS_LISTINGS_AUTOBID_VIA_RELAY ?? "");
}

/** eCarsTrade inventārs paliek future_api; `IRISS_LISTINGS_ECARSTRADE_VIA_RELAY=1` ņem PIRKT no releja Chrome. */
function ecarstradeViaRelay(): boolean {
  return /^(1|true|yes)$/i.test(process.env.IRISS_LISTINGS_ECARSTRADE_VIA_RELAY ?? "");
}

/** Auto lapā nolasītais tilpums paliek: nākamā saraksta nolasījumā to pieliek atpakaļ, lai lapu nelasītu otrreiz. */
function overlayKnownEngine(
  vehicles: IrissFetchedVehicle[],
  previous: readonly IrissListingVehicle[],
  reads: readonly IrissRadarRead[],
): IrissFetchedVehicle[] {
  const known = new Map<string, Pick<IrissListingVehicle, "engineCc" | "engineCcSource" | "emissionStandard">>();
  for (const r of reads) {
    if (r.engineCc != null || r.emissionStandard) {
      known.set(r.id, { ...(r.engineCc != null ? { engineCc: r.engineCc, engineCcSource: "detail" as const } : {}), emissionStandard: r.emissionStandard || undefined });
    }
  }
  for (const p of previous) if (p.engineCc != null || (p.emissionStandard && !known.has(p.id))) known.set(p.id, p);
  if (known.size === 0) return vehicles;
  return vehicles.map((v) => {
    const p = known.get(v.id);
    if (!p) return v;
    return {
      ...v,
      ...(v.engineCc == null && p.engineCc != null ? { engineCc: p.engineCc, engineCcSource: p.engineCcSource } : {}),
      ...(!v.emissionStandard && p.emissionStandard ? { emissionStandard: p.emissionStandard } : {}),
    };
  });
}

/** Laiks, kas pēc auto lapu lasīšanas jāpatur saglabāšanai. */
const RADAR_DETAIL_RESERVE_MS = 25_000;

/** Radaru auto lapu nolasīšana: dienas limitu tāpat tur relejs; šeit tikai cik vienā palaišanā un vai vēl pietiek laika. */
function radarEngineContext(deadlineMs: number, reads: readonly IrissRadarRead[]): IrissRadarApplyContext & { newReads: IrissRadarRead[] } {
  const readIds = new Set(reads.map((r) => r.id));
  const newReads: IrissRadarRead[] = [];
  const stopped = new Set<string>();
  const budget = { left: envInt("IRISS_RADAR_DETAIL_MAX_PER_RUN", 25, 0, 100) };
  return {
    newReads,
    budget,
    alreadyRead: (id, platform) => readIds.has(id) || stopped.has(platform),
    canContinue: () => remainingListingSyncRouteMs(deadlineMs) > RADAR_DETAIL_RESERVE_MS + 30_000,
    lookup: async (v) => {
      const platform = v.platform === "openline" ? ("openline" as const) : ("auto1" as const);
      const url = v.detailUrl;
      if (!url) return null;
      const timeoutMs = capListingJobTimeoutMs(deadlineMs, 60_000, RADAR_DETAIL_RESERVE_MS);
      const res = await fetchIrissAuctionDetailViaRelay({ platform, key: (v.stockNumber || v.externalId || "").trim(), url }, { timeoutMs });
      if (!res.ok && res.error !== "not_found") {
        // Bloķēšana vai izbeigta sesija: šo izsoli vairs nemēģina; dienas limits vai aizņemts relejs: beidz pavisam.
        stopped.add(platform);
        if (["relay_limit", "relay_busy", "relay_auth", "relay_not_configured"].includes(res.error)) budget.left = 0;
        return null;
      }
      const found = res.ok ? engineFromRelayDetail(res.detail) : { engineCc: null, emissionStandard: "" };
      readIds.add(v.id);
      newReads.push({ id: v.id, engineCc: found.engineCc, emissionStandard: found.emissionStandard, at: new Date().toISOString() });
      return found;
    },
  };
}

type SourceFetch = {
  status: IrissListingSourceStatus;
  note: string;
  vehicles: IrissFetchedVehicle[];
  rawPages: string[];
  pagesFetched: number;
  pageCount: number;
};

function applyEntryFilter<T extends { title?: string; manufacturer?: string; year?: string; firstRegistration?: string; mileageKm?: number | null; fuel?: string; transmission?: string; powerKw?: string; bodyType?: string; color?: string; priceStart?: number | null; priceCurrent?: number | null; priceBuyNow?: number | null; priceMinimal?: number | null }>(
  vehicles: T[],
  src: IrissListingSource,
): T[] {
  return applyListingEntryFilter(vehicles, src);
}

/** Kopīgā meklējuma rezultāts pasūtījumam tikai ar tā marku un modeli (eCarsTrade ingest filtrs marku neņem). */
function vehicleBelongsToSource(v: { title?: string; manufacturer?: string }, src: IrissListingSource): boolean {
  return isIrissScanOrderId(src.orderId) || listingMatchesOrderMakeModel(v, src.matchBrandModel ?? src.orderBrandModel);
}

/** Ārpus kritērijiem esošos glabā īsi; statusotus, piesaistītus, favorītus, piezīmes un paslēptos neaiztiek. */
async function trimOutsideForStore(
  vehicles: IrissListingVehicle[],
  orders: readonly { id: string; fit?: IrissOrderFit }[],
  stored: readonly IrissListingVehicle[],
): Promise<{ vehicles: IrissListingVehicle[]; refused: number }> {
  try {
    const [match, orderOv, marks, dismissed] = await Promise.all([
      readIrissListingMatchState(),
      readIrissListingOrderOv(),
      readIrissListingMarks(),
      readIrissListingsDismissed(),
    ]);
    const protectedIds = new Set([
      ...match.entries.filter((e) => irissHitStatusIsManual(e.status)).map((e) => e.listingId),
      ...Object.keys(orderOv).filter((id) => (orderOv[id]?.length ?? 0) > 0),
      ...marks.fav,
      ...Object.keys(marks.notes),
      ...dismissedHiddenIds(dismissed.entries, vehicles),
    ]);
    return trimOutsideListings(vehicles, orders, protectedIds, new Set(stored.map((v) => v.id)));
  } catch {
    return { vehicles, refused: 0 };
  }
}

function unboundedSearchSkip(src: IrissListingSource): SourceFetch | null {
  if (!listingSearchNeedsMake(src.platform) || listingSourceHasMakeParams(src.sourceUrl)) return null;
  return {
    status: "skipped",
    note: "Meklējums bez markas. Visa inventāra nolasīšana izlaista (noildze). Pievieno marku URL vai brandModel.",
    vehicles: [],
    rawPages: [],
    pagesFetched: 0,
    pageCount: 0,
  };
}

type ListingSyncFetchContext = { deadlineMs: number; needPriceIds?: readonly string[] };

function budgetSkipFetch(note = "Laika budžets beidzās pirms avota lasīšanas."): SourceFetch {
  return {
    status: "skipped",
    note,
    vehicles: [],
    rawPages: [],
    pagesFetched: 0,
    pageCount: 0,
  };
}

async function fetchSource(src: IrissListingSource, ctx?: ListingSyncFetchContext): Promise<SourceFetch> {
  const skip = unboundedSearchSkip(src);
  if (skip) return skip;
  if (src.platform === "ecarstrade") {
    const relay = ecarstradeViaRelay() ? readIrissRelayConfig() : null;
    if (ecarstradeViaRelay() && !relay) {
      return {
        status: "relay_not_configured",
        note: "ET cenas caur releju ieslēgtas, bet IRISS_LISTINGS_RELAY_URL / _TOKEN nav.",
        vehicles: [],
        rawPages: [],
        pagesFetched: 0,
        pageCount: 0,
      };
    }
    if (relay) {
      const relayTimeout = ctx ? capListingJobTimeoutMs(ctx.deadlineMs, relay.timeoutMs) : relay.timeoutMs;
      if (ctx && relayTimeout <= 0) return budgetSkipFetch();
      const rr = await fetchViaIrissRelay(relay, src, {
        maxPages: envInt("IRISS_LISTINGS_RELAY_MAX_PAGES", 5, 1, 25),
        ...(relayTimeout > 0 ? { timeoutMs: relayTimeout } : {}),
        ...(ctx?.needPriceIds?.length ? { needPriceIds: ctx.needPriceIds } : {}),
      });
      if (!shouldUseEcarstradeVercelFallback(rr)) {
        return {
          status: rr.status,
          note: rr.note,
          vehicles: applyEntryFilter(rr.vehicles, src),
          rawPages: rr.rawPages,
          pagesFetched: rr.pagesFetched,
          pageCount: rr.pageCount,
        };
      }
    }
    const fetchTimeout = envInt("IRISS_LISTINGS_FETCH_TIMEOUT_MS", 18_000, 8_000, 60_000);
    const timeoutMs = ctx ? capListingJobTimeoutMs(ctx.deadlineMs, fetchTimeout) : fetchTimeout;
    if (ctx && timeoutMs <= 0) return budgetSkipFetch();
    const r = await fetchEcarstradeSource(src.sourceUrl, {
      maxPages: envInt("IRISS_LISTINGS_ECARSTRADE_MAX_PAGES", 5, 1, 25),
      timeoutMs,
      pauseMinMs: 700,
      pauseMaxMs: 1_800,
    });
    const vehicles: IrissFetchedVehicle[] = r.vehicles.map((v) => ({
      id: irissListingVehicleId("ecarstrade", v.externalId),
      platform: "ecarstrade" as const,
      externalId: v.externalId,
      detailUrl: v.detailUrl,
      orderId: src.orderId,
      orderBrandModel: src.orderBrandModel,
      title: v.title,
      manufacturer: v.manufacturer,
      year: v.year,
      firstRegistration: v.firstRegistration,
      mileageKm: v.mileageKm,
      fuel: v.fuel,
      transmission: v.transmission,
      powerKw: fillListingPowerKwField({ powerKw: v.powerKw, title: v.title }),
      location: v.location,
      countryCode: v.countryCode,
      imageUrl: v.imageUrl,
      imageUrls: v.imageUrls,
      color: v.color,
      bodyType: v.bodyType,
      taxDeduction: v.taxDeduction,
      currency: "EUR",
      priceStart: v.priceStart,
      priceMinimal: v.priceMinimal,
      priceCurrent: v.priceCurrent,
      priceBuyNow: v.priceBuyNow,
      priceEstimate: v.priceEstimate,
      priceTotal: v.priceTotal,
      vatNote: v.vatNote,
      auctionId: v.auctionId,
      auctionStartAt: v.auctionStartAt,
      auctionEndAt: v.auctionEndAt,
      auctionStage: v.auctionStage,
      ...(v.priceState ? { priceState: v.priceState } : {}),
    }));
    return {
      status: r.status,
      note: relay && r.note ? `${r.note} Relejs nedeva auto ierakstus.` : r.note,
      pagesFetched: r.pagesFetched,
      pageCount: r.pageCount,
      rawPages: r.rawPages,
      vehicles: applyEntryFilter(vehicles, src),
    };
  }

  const relay = readIrissRelayConfig();
  const useRelay = src.platform !== "autobid" || autobidViaRelay();

  if (useRelay) {
    if (!relay) {
      if (src.platform === "autobid") {
        /** Relejs pieprasīts, bet nav konfigurēts: Autobid tomēr nolasām publiski. */
      } else {
        return {
          status: "relay_not_configured",
          note: "Lasīšana caur releju vēl nav pieslēgta (IRISS_LISTINGS_RELAY_URL / _TOKEN).",
          vehicles: [],
          rawPages: [],
          pagesFetched: 0,
          pageCount: 0,
        };
      }
    } else {
      const relayTimeout = ctx ? capListingJobTimeoutMs(ctx.deadlineMs, relay.timeoutMs) : relay.timeoutMs;
      if (ctx && relayTimeout <= 0) return budgetSkipFetch();
      const r = await fetchViaIrissRelay(relay, src, {
        maxPages: envInt("IRISS_LISTINGS_RELAY_MAX_PAGES", 5, 1, 25),
        ...(relayTimeout > 0 ? { timeoutMs: relayTimeout } : {}),
      });
      return {
        status: r.status,
        note: r.note,
        vehicles: applyEntryFilter(r.vehicles, src),
        rawPages: r.rawPages,
        pagesFetched: r.pagesFetched,
        pageCount: r.pageCount,
      };
    }
  }

  if (src.platform === "autobid") {
    const fetchTimeout = envInt("IRISS_LISTINGS_FETCH_TIMEOUT_MS", 18_000, 8_000, 60_000);
    const timeoutMs = ctx ? capListingJobTimeoutMs(ctx.deadlineMs, fetchTimeout) : fetchTimeout;
    if (ctx && timeoutMs <= 0) return budgetSkipFetch();
    const r = await fetchAutobidSource(src.sourceUrl, {
      maxPages: envInt("IRISS_LISTINGS_AUTOBID_MAX_PAGES", 5, 1, 25),
      timeoutMs,
      pauseMinMs: 700,
      pauseMaxMs: 1_800,
    });
    return {
      status: r.status,
      note: r.note,
      pagesFetched: r.pagesFetched,
      pageCount: r.pageCount,
      rawPages: r.rawPages,
      vehicles: applyEntryFilter(
        r.vehicles.map((v) => ({
          id: irissListingVehicleId("autobid", v.externalId),
          platform: "autobid" as const,
          externalId: v.externalId,
          detailUrl: v.detailUrl,
          orderId: src.orderId,
          orderBrandModel: src.orderBrandModel,
          title: v.title,
          manufacturer: v.manufacturer,
          year: v.year,
          firstRegistration: v.firstRegistration,
          mileageKm: v.mileageKm,
          fuel: v.fuel,
          transmission: v.transmission,
          powerKw: fillListingPowerKwField({ powerKw: v.powerKw, title: v.title }),
          location: v.location,
          countryCode: v.countryCode,
          imageUrl: v.imageUrl,
          imageUrls: v.imageUrls,
          vin: v.vin || undefined,
          color: v.color || undefined,
          bodyType: v.bodyType || undefined,
          doorCount: v.doorCount || undefined,
          currency: "EUR",
          priceStart: v.priceStart,
          priceMinimal: v.priceMinimal,
          priceCurrent: v.priceCurrent,
          priceBuyNow: null,
          vatNote: v.vatNote,
          auctionId: v.auctionId,
          auctionStartAt: v.auctionStartAt,
          auctionEndAt: v.auctionEndAt,
          auctionStage: v.auctionStage,
        })),
        src,
      ),
    };
  }
  /** Nesasniedzams: visas pārējās platformas iet caur releju augstāk. */
  return { status: "fetch_failed", note: "Platformai nav lasītāja.", vehicles: [], rawPages: [], pagesFetched: 0, pageCount: 0 };
}

function summarize(
  sources: IrissListingSourceRun[],
  rec: { vehicleCount: number; newCount: number; priceChangedCount: number; goneCount: number },
  startedAt: string,
  finishedAt: string,
  runId: string,
): IrissListingSyncRunSummary {
  const n = (s: IrissListingSourceStatus) => sources.filter((x) => x.status === s).length;
  return {
    startedAt,
    finishedAt,
    runId,
    totalSources: sources.length,
    okCount: n("ok"),
    loginRequiredCount: n("login_required"),
    blockedByWafCount: n("blocked_by_waf"),
    parseFailedCount: n("parse_failed"),
    fetchFailedCount: n("fetch_failed"),
    relayNotConfiguredCount: n("relay_not_configured"),
    skippedCount: n("skipped"),
    ...rec,
  };
}

function isFastDirectFetch(
  group: IrissListingSourceGroup,
  opts: { autobidRelay: boolean; ecarstradeRelay: boolean },
): boolean {
  if (group.platform === "ecarstrade") return !opts.ecarstradeRelay;
  if (group.platform === "autobid") return !opts.autobidRelay;
  return false;
}

/** Jau saglabātie Volvo 110/133/140 kW (u.c. noteikumi) pazūd uzreiz, nevis pēc 2 missingRuns. */
function purgeExcludedFromLatestView(view: IrissListingsLatestView): IrissListingsLatestView {
  const vehicles = rejectExcludedIrissListings(view.vehicles);
  if (vehicles.length === view.vehicles.length) return view;
  return { ...view, vehicles, summary: { ...view.summary, vehicleCount: vehicles.length } };
}

function emptySyncSummary(startedAt: string, runId: string): IrissListingSyncRunSummary {
  return {
    startedAt,
    finishedAt: startedAt,
    runId,
    totalSources: 0,
    okCount: 0,
    loginRequiredCount: 0,
    blockedByWafCount: 0,
    parseFailedCount: 0,
    fetchFailedCount: 0,
    relayNotConfiguredCount: 0,
    skippedCount: 0,
    vehicleCount: 0,
    newCount: 0,
    priceChangedCount: 0,
    goneCount: 0,
  };
}

/**
 * Nolasīšana: aktīvo IRISS pasūtījumu izsoļu meklējumi -> konkrēti auto -> reconcile ar iepriekšējo snapshot.
 * Vienāds meklēšanas URL tiek lasīts vienreiz un piesaistīts visiem pasūtījumiem.
 * Slota sākums (09/13/17 Rīgā) un poga „Nolasīt” (`restart`) sāk ciklu no jauna.
 * Turpinājums (`restart: false` / cron pēc slota) iet no kursora, līdz visi unikālie meklējumi ir nolasīti.
 * Laika budžets: `IRISS_LISTINGS_TIME_BUDGET_MS` (noklusējums 210 s pie maršruta 300 s).
 * ET caur releju: līdz 80 meklējumiem partijā, virknē (Chrome rinda), 45 s headroom.
 */
export async function runIrissListingsDailySync(
  opts: { restart?: boolean; automaticSlot?: string; continuation?: boolean } = {},
): Promise<IrissListingsSyncResult> {
  const startedMs = Date.now();
  const startedAt = new Date(startedMs).toISOString();
  const today = startedAt.slice(0, 10);
  const runId = `run-${startedAt.replace(/[:.]/g, "-")}`;
  const warnings: string[] = [];
  const timeBudgetMs = envInt("IRISS_LISTINGS_TIME_BUDGET_MS", 210_000, 30_000, 270_000);
  const deadlineMs = listingSyncRouteDeadlineMs(startedMs);
  const fetchCtx: ListingSyncFetchContext = { deadlineMs };
  const concurrency = envInt("IRISS_LISTINGS_FETCH_CONCURRENCY", 3, 1, 3);
  const automaticSlot = isIrissListingsAutomaticSlot(opts.automaticSlot) ? opts.automaticSlot : "";

  const previousRead = await readIrissListingsLatestView();
  const previous = previousRead ? purgeExcludedFromLatestView(previousRead) : null;
  if (previous && previous !== previousRead) {
    const purged = await writeIrissListingsRun(previous);
    if (!purged.ok) warnings.push(`Izslēgto sludinājumu dzēšana neizdevās: ${purged.error}`);
  }
  const slotAlreadyStarted = Boolean(automaticSlot && previous?.lastAutomaticSlot === automaticSlot);
  const restart = opts.continuation === true || slotAlreadyStarted ? false : opts.restart === true || Boolean(automaticSlot);

  if (opts.continuation === true && !isIrissListingsContinuationWindow(new Date(startedMs), previous?.lastAutomaticSlot)) {
    warnings.push("Turpinājums ārpus slota loga (~60 min pēc 09/13/17).");
    const summary = previous?.summary ?? emptySyncSummary(startedAt, runId);
    const view = previous ?? { version: 2 as const, generatedAt: startedAt, summary, sources: [], vehicles: [] };
    return {
      ok: true,
      skipped: "continuation_not_allowed",
      warnings,
      summary,
      view,
      progress: listingSyncProgress(0, previous?.cursor?.doneKeys ?? []),
    };
  }

  if (automaticSlot && !slotAlreadyStarted && previous) {
    await writeIrissListingsRun({ ...previous, lastAutomaticSlot: automaticSlot });
  }
  const [orderRows, scanRows] = await Promise.all([listIrissPasutijumi(), listIrissScan().catch(() => [])]);
  /** SCAN ieraksti = papildu avoti ar `scan:` id; LIST tos rāda atsevišķā „SCAN” skatā. */
  const rows = [...orderRows, ...irissScanSourceRows(scanRows)];
  /**
   * Apzināti plašāk par meklēšanu: «working» (ar rezervētu) - avotus vairs nelasa, bet jau atrastie auto paliek piesaistīti;
   * plus pasūtījumi ar ieslēgtu slēdzi (piem. Pārdots + «Meklē»), lai to nolasītie auto netiktu izmesti.
   */
  const activeOrderIds = new Set(
    rows.filter((r) => isIrissPasutijumsWorkingStatus(r.listStatus ?? "active") || isIrissPasutijumsSearchOn(r)).map((r) => r.id),
  );
  /** Saišu cenas robežas no LIST izmaksu iestatījumiem (servera kopija), ne noklusējumiem. */
  await primeListingSearchCostsFromStore();
  const allSources = buildIrissListingSources(rows);
  const maxSources = envInt("IRISS_LISTINGS_MAX_SOURCES_PER_RUN", 200, 1, 2000);
  const sources = allSources.slice(0, maxSources);
  if (allSources.length > sources.length) warnings.push(`Avotu skaits ierobežots: ${sources.length}/${allSources.length}.`);

  const groups = orderListingSyncGroups(groupIrissListingSources(sources), previous?.sources ?? []);
  const picked = selectListingSyncQueue(groups, previous?.cursor, today, restart);
  const sameDay = previous?.cursor?.day === today;
  const progressTotal = groups.length;

  if (picked.alreadyDone && previous) {
    warnings.push(`Šodienas nolasīšana jau pabeigta (${groups.length} unikālie meklējumi).`);
    return {
      ok: true,
      skipped: "already_done",
      warnings,
      summary: previous.summary,
      view: previous,
      progress: listingSyncProgress(progressTotal, picked.carriedDone),
    };
  }

  const relayOn = Boolean(readIrissRelayConfig());
  const autobidRelay = autobidViaRelay() && relayOn;
  const ecarstradeRelay = ecarstradeViaRelay() && relayOn;
  const fastOpts = { autobidRelay, ecarstradeRelay };
  const etRelayPerBatch = envInt("IRISS_LISTINGS_ET_RELAY_PER_BATCH", ECARSTRADE_RELAY_PER_BATCH, 1, 300);
  const etRelayHeadroomMs = envInt("IRISS_LISTINGS_ET_RELAY_HEADROOM_MS", ECARSTRADE_RELAY_HEADROOM_MS, 15_000, 180_000);
  const etQueue = preferEcarstradeGroupsNeedingPrice(
    picked.queue.filter((g) => !isFastDirectFetch(g, fastOpts) && g.platform === "ecarstrade"),
    previous?.vehicles ?? [],
  );
  /** Tiešie Autobid vispirms (ātri, paralēli). Openlane/Auto1 pēc tam. ET Chrome virknē, daudz meklējumu partijā. */
  const ordered = capEcarstradeRelayGroups(
    [
      ...picked.queue.filter((g) => isFastDirectFetch(g, fastOpts)),
      ...picked.queue.filter((g) => !isFastDirectFetch(g, fastOpts) && g.platform !== "ecarstrade"),
      ...etQueue,
    ],
    ecarstradeRelay,
    etRelayPerBatch,
  );
  const otherOrdered = ordered.filter((g) => !(g.platform === "ecarstrade" && ecarstradeRelay));
  const etOrdered = ordered.filter((g) => g.platform === "ecarstrade" && ecarstradeRelay);

  const results = new Map<string, { at: string; fetch: SourceFetch }>();
  const canStart = (g: IrissListingSourceGroup) => {
    if (remainingListingSyncRouteMs(deadlineMs) < 8_000) return false;
    const headroom =
      g.platform === "ecarstrade" && ecarstradeRelay
        ? etRelayHeadroomMs
        : !isFastDirectFetch(g, fastOpts) && relayOn
          ? RELAY_FETCH_HEADROOM_MS
          : DIRECT_FETCH_HEADROOM_MS;
    const cappedHeadroom = Math.min(
      headroom,
      capListingJobTimeoutMs(deadlineMs, headroom, 2_000) || headroom,
    );
    return canStartListingJob(Date.now() - startedMs, timeBudgetMs, cappedHeadroom);
  };
  const worker = async (g: IrissListingSourceGroup) => {
    const direct = isFastDirectFetch(g, fastOpts);
    if (direct && concurrency > 1) await sleep(randomPauseMs(400, 900));
    else if (direct && results.size > 0) await sleep(randomPauseMs(1_500, 4_000));
    const lead = g.orders[0]!;
    let fetchResult: SourceFetch;
    try {
      const needPriceIds =
        g.platform === "ecarstrade"
          ? storedEcarstradeIdsNeedingPrice(previous?.vehicles ?? [], g.orders.map((o) => o.orderId))
          : [];
      fetchResult = await fetchSource(
        { ...lead, sourceUrl: g.sourceUrl },
        { ...fetchCtx, ...(needPriceIds.length ? { needPriceIds } : {}) },
      );
    } catch (e) {
      fetchResult = { status: "fetch_failed", note: formatFetchError(e, "fetch failed"), vehicles: [], rawPages: [], pagesFetched: 0, pageCount: 0 };
    }
    results.set(g.key, { at: new Date().toISOString(), fetch: fetchResult });
  };
  const first = await runBounded(otherOrdered, concurrency, canStart, worker);
  const second = await runBounded(etOrdered, 1, canStart, worker);
  const started = first.started + second.started;

  const radarCtx = radarEngineContext(deadlineMs, mergeIrissRadarReads(previous?.radarReads ?? [], [], Date.now()));
  const fetched: IrissFetchedVehicle[] = [];
  const okSourceKeys = new Set<string>();
  const currentRuns: IrissListingSourceRun[] = [];
  const completedKeys: string[] = [];
  const raw: IrissListingsRawBundle = { version: 1, runId, generatedAt: startedAt, sources: [] };

  for (const g of ordered) {
    const hit = results.get(g.key);
    if (!hit) continue;
    completedKeys.push(g.key);
    const shared = g.orders.length > 1 ? `Kopīgs meklējums (${g.orders.length} pasūtījumi), lasīts vienreiz.` : "";
    const note = [hit.fetch.note, shared].filter(Boolean).join(" ");
    for (const src of g.orders) {
      currentRuns.push({
        id: src.id,
        orderId: src.orderId,
        orderBrandModel: src.orderBrandModel,
        platform: src.platform,
        sourceUrl: src.sourceUrl,
        status: hit.fetch.status,
        note,
        vehicleCount: hit.fetch.vehicles.length,
        pagesFetched: hit.fetch.pagesFetched,
        pageCount: hit.fetch.pageCount,
        fetchedAt: hit.at,
      });
      if (hit.fetch.status === "ok") okSourceKeys.add(sourceKey(src.platform, src.orderId));
    }
    if (hit.fetch.status === "ok") {
      const kept = rejectExcludedIrissListings(overlayKnownEngine(hit.fetch.vehicles, previous?.vehicles ?? [], [...(previous?.radarReads ?? []), ...radarCtx.newReads]));
      for (const src of g.orders) {
        let list = applyEntryFilter(kept, src).filter((v) => vehicleBelongsToSource(v, src));
        if (src.radar) list = await applyIrissRadarEngine(list, src.radar, radarCtx);
        fetched.push(...fanOutFetchedVehicles(list, [src]));
      }
    }
    if (hit.fetch.rawPages.length > 0) raw.sources.push({ platform: g.platform, sourceUrl: g.sourceUrl, pages: hit.fetch.rawPages });
  }

  const deferred = ordered.length - started;
  if (deferred > 0) {
    warnings.push(
      `Laika budžets ${Math.round(timeBudgetMs / 1000)} s (maršruts ${Math.round(IRISS_LISTINGS_ROUTE_MAX_DURATION_MS / 1000)} s): šajā partijā ${started}/${ordered.length} unikālie meklējumi. Atlikušie turpinās nākamajā palaišanā.`,
    );
  }

  const finishedAt = new Date().toISOString();
  const mergedRuns = mergeListingSourceRuns(sources, sameDay && !restart ? (previous?.sources ?? []) : [], currentRuns, finishedAt);
  const rec = reconcileVehicles({
    previous: previous?.vehicles ?? [],
    fetched,
    okSourceKeys,
    activeOrderIds,
    now: finishedAt,
    goneAfterMissingRuns: 2,
  });
  const trimmed = await trimOutsideForStore(rejectExcludedIrissListings(rec.vehicles), orderRows, previous?.vehicles ?? []);
  const recVehicles = trimmed.vehicles;
  const summary = summarize(
    mergedRuns,
    { vehicleCount: recVehicles.length, newCount: rec.newCount - trimmed.refused, priceChangedCount: rec.priceChangedCount, goneCount: rec.goneCount },
    startedAt,
    finishedAt,
    runId,
  );
  const doneKeys = [...new Set([...picked.carriedDone, ...completedKeys])].sort((a, b) => a.localeCompare(b));
  const lastAutomaticSlot = automaticSlot || previous?.lastAutomaticSlot;
  const vatHealth = computeListingVatHealth(recVehicles);
  const view: IrissListingsLatestView = {
    version: 2,
    generatedAt: finishedAt,
    summary,
    sources: mergedRuns,
    vehicles: recVehicles,
    cursor: { day: today, doneKeys },
    ...(lastAutomaticSlot ? { lastAutomaticSlot } : {}),
    vatHealth,
    radarReads: mergeIrissRadarReads(previous?.radarReads ?? [], radarCtx.newReads, Date.now()),
  };
  logListingVatHealth(vatHealth);

  const write = await writeIrissListingsRun(view);
  if (!write.ok) warnings.push(`Saglabāšana neizdevās: ${write.error}`);
  if (write.ok) {
    try {
      await refreshIrissListingMatches({ vehicles: recVehicles, now: finishedAt });
    } catch (e) {
      warnings.push(`Atbilstību salīdzināšana neizdevās: ${e instanceof Error ? e.message.slice(0, 180) : "kļūda"}`);
    }
  }
  if (write.ok && isIrissListingsRawStoreEnabled() && raw.sources.length > 0) {
    const rawWrite = await writeIrissListingsRawBundle(raw);
    if (!rawWrite.ok) warnings.push(`Raw datu saglabāšana neizdevās: ${rawWrite.error}`);
  }

  const progress = listingSyncProgress(progressTotal, doneKeys);
  const continueSync = progress.total > 0 && progress.done < progress.total;
  return { ok: write.ok, warnings, summary, view, progress, continueSync };
}

export type IrissListingsOrderLinkSyncResult = {
  ok: boolean;
  status: IrissListingSourceStatus;
  note: string;
  vehicleCount: number;
  newCount: number;
  warnings: string[];
};

/**
 * Vienas pasūtījuma meklēšanas saites nolasīšana pēc pieprasījuma.
 * Dienas cikla kursoru un pārējos avotus neaiztiek; pazudušos no citām saitēm neskaita.
 */
export async function runIrissListingsOrderLinkSync(opts: {
  orderId: string;
  sourceUrl: string;
}): Promise<IrissListingsOrderLinkSyncResult> {
  const warnings: string[] = [];
  const rec = await readIrissPasutijums(opts.orderId);
  if (!rec || rec.deletedAt?.trim()) {
    return { ok: false, status: "skipped", note: "Pasūtījums nav pieejams.", vehicleCount: 0, newCount: 0, warnings };
  }
  const cleaned = cleanHttpUrl(opts.sourceUrl);
  if (!cleaned) {
    return { ok: false, status: "skipped", note: "Nederīga saite.", vehicleCount: 0, newCount: 0, warnings };
  }
  const platform = detectIrissListingPlatform(cleaned);
  if (!platform) {
    return {
      ok: false,
      status: "skipped",
      note: "Šo platformu nolasīšana neatbalsta (piemēram, Mobile.de).",
      vehicleCount: 0,
      newCount: 0,
      warnings,
    };
  }
  const allowedUrl = normalizeAllowedListingSourceUrl(cleaned);
  if (!allowedUrl) {
    return { ok: false, status: "skipped", note: "Nederīga saite.", vehicleCount: 0, newCount: 0, warnings };
  }
  const sourceUrl = enrichListingSearchUrl(platform, allowedUrl, rec.brandModel.trim());
  const src: IrissListingSource = {
    id: irissListingSourceId(rec.id, sourceUrl),
    orderId: rec.id,
    orderBrandModel: rec.brandModel.trim(),
    matchBrandModel: irissOrderSearchBrandModel(rec.brandModel, rec.modelExtension),
    platform,
    sourceUrl: listingFetchUrl(sourceUrl),
  };

  const previousRead = await readIrissListingsLatestView();
  const previous = previousRead ? purgeExcludedFromLatestView(previousRead) : null;
  const startedAt = new Date().toISOString();
  const deadlineMs = listingSyncRouteDeadlineMs(Date.now());
  let fetchResult: SourceFetch;
  try {
    fetchResult = await fetchSource(src, { deadlineMs });
  } catch (e) {
    fetchResult = {
      status: "fetch_failed",
      note: formatFetchError(e, "fetch failed"),
      vehicles: [],
      rawPages: [],
      pagesFetched: 0,
      pageCount: 0,
    };
  }
  const fetchedAt = new Date().toISOString();
  const currentRun: IrissListingSourceRun = {
    id: src.id,
    orderId: src.orderId,
    orderBrandModel: src.orderBrandModel,
    platform: src.platform,
    sourceUrl: src.sourceUrl,
    status: fetchResult.status,
    note: fetchResult.note,
    vehicleCount: fetchResult.vehicles.length,
    pagesFetched: fetchResult.pagesFetched,
    pageCount: fetchResult.pageCount,
    fetchedAt,
  };

  const fetched: IrissFetchedVehicle[] = [];
  if (fetchResult.status === "ok") {
    const kept = rejectExcludedIrissListings(fetchResult.vehicles);
    fetched.push(
      ...fanOutFetchedVehicles(
        applyEntryFilter(kept, src).filter((v) => vehicleBelongsToSource(v, src)),
        [src],
      ),
    );
  }

  const recOut = reconcileVehicles({
    previous: previous?.vehicles ?? [],
    fetched,
    okSourceKeys: new Set(),
    activeOrderIds: new Set([rec.id, ...((previous?.vehicles ?? []).flatMap((v) => v.orderIds))]),
    now: fetchedAt,
    goneAfterMissingRuns: 2,
  });
  const trimmed = await trimOutsideForStore(
    rejectExcludedIrissListings(recOut.vehicles),
    await listIrissPasutijumi().catch(() => []),
    previous?.vehicles ?? [],
  );
  const recVehicles = trimmed.vehicles;
  const newCount = recOut.newCount - trimmed.refused;
  const prevSources = (previous?.sources ?? []).filter((s) => s.id !== src.id);
  const vatHealth = computeListingVatHealth(recVehicles);
  const view: IrissListingsLatestView = {
    version: 2,
    generatedAt: fetchedAt,
    summary: previous?.summary
      ? { ...previous.summary, vehicleCount: recVehicles.length }
      : summarize(
          [currentRun],
          {
            vehicleCount: recVehicles.length,
            newCount,
            priceChangedCount: recOut.priceChangedCount,
            goneCount: recOut.goneCount,
          },
          startedAt,
          fetchedAt,
          `link-${fetchedAt.replace(/[:.]/g, "-")}`,
        ),
    sources: [...prevSources, currentRun],
    vehicles: recVehicles,
    cursor: previous?.cursor,
    ...(previous?.lastAutomaticSlot ? { lastAutomaticSlot: previous.lastAutomaticSlot } : {}),
    vatHealth,
    ...(previous?.radarReads ? { radarReads: previous.radarReads } : {}),
  };

  const write = await writeIrissListingsRun(view);
  if (!write.ok) warnings.push(`Saglabāšana neizdevās: ${write.error}`);
  if (write.ok) {
    try {
      await refreshIrissListingMatches({ vehicles: recVehicles, now: fetchedAt });
    } catch (e) {
      warnings.push(`Atbilstību salīdzināšana neizdevās: ${e instanceof Error ? e.message.slice(0, 180) : "kļūda"}`);
    }
  }

  return {
    ok: write.ok && fetchResult.status === "ok",
    status: fetchResult.status,
    note: fetchResult.note,
    vehicleCount: fetched.length,
    newCount,
    warnings,
  };
}
