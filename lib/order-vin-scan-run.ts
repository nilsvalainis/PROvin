import "server-only";

import { getCheckoutSessionDetail } from "@/lib/admin-orders";
import { isSafeOrderDraftSessionId, readOrderDraft, upsertOrderDraftVinScan } from "@/lib/admin-order-draft-store";
import { isPlaceholderVin, isValidVin, normalizeVin } from "@/lib/order-field-validation";
import { mergeVinScanIndicators, parseOrderVinScanRecord, type OrderVinScanRecord } from "@/lib/order-vin-scan";
import {
  orderVinScanAlreadyDone,
  orderVinScanDedupeKey,
  orderVinScanRunningIsStuck,
  orderVinScanSourceNeedsRescan,
  takeOrderVinScanSlot,
} from "@/lib/order-vin-scan-run-decision";
import { preferBrowserArchiveImport } from "@/lib/order-vin-scan-browser-html";
import { isPaidVinScanSourceId, vinScanAutoSourceIds } from "@/lib/vin-scan/free-sources";
import { isVinScanSourceId } from "@/lib/vin-scan/catalog";
import { runVinScan } from "@/lib/vin-scan/run";
import { vinScanSourceHealthOutcomes } from "@/lib/vin-scan/source-health-outcomes";
import { recordSourceOutcomes } from "@/lib/source-health-store";
import { mergeVinScanPlates } from "@/lib/vin-scan/plate-cache";
import { emptyVinScanPlates, type VinScanPlates } from "@/lib/vin-scan/plates";
import { nlKentekenFromSourceBlocks } from "@/lib/vin-scan/nl-plate-extract";
import { readVinScanSnapshot, writeVinScanSnapshot } from "@/lib/vin-scan/store";
import { mergeSourceBlocksWithDefaults } from "@/lib/admin-source-blocks";
import { orderVinScanKfzContext } from "@/lib/kfzgutachten/order-kfz-context";
import {
  applyVinSourceRescanToOrderDraft,
  isOrderRescanRegistrySourceId,
  type OrderRescanRegistrySourceId,
} from "@/lib/order-vin-scan-block-refresh";
import { fetchVinSource } from "@/lib/vin-sources";
import type { VinSourceFetchResult } from "@/lib/vin-sources/types";
import type { OrderVinScanBlockRefresh } from "@/lib/order-vin-scan";

export type RunOrderFreeVinScanInput = {
  vin?: string | null;
  listingUrl?: string | null;
  force?: boolean;
  sourceIds?: readonly string[];
  /** 25.11: pēc CSDD sēklas - LV numurzīme (numurzīmju avotiem un saitēm). */
  plates?: VinScanPlates;
  /** 25.11: precīzs 1. reģistrācijas datums (kfzgutachten.at saitei). */
  firstRegDate?: string;
  /**
   * 03.12: operators spieda viena avota «Pārskenēt» - releji lasa no jauna (bez 24 h keša), un
   * reģistra avotam (mnt.ee, lkf.ee, tjekbil, car.info) atjauno arī pasūtījuma bloku.
   */
  sourceRescan?: boolean;
};

export type RunOrderFreeVinScanResult = {
  ok: boolean;
  skipped?: boolean;
  reason?: string;
  vin?: string;
  found?: number;
  none?: number;
  error?: number;
};

/** Precīzs 1. reģ. datums no pasūtījuma blokiem (tā pati ķēde kā Citi avoti «Austrija») vai "". */
function orderDraftKfzFirstRegDate(sourceBlocks: unknown, sessionId: string): string {
  try {
    return orderVinScanKfzContext(mergeSourceBlocksWithDefaults(sourceBlocks), sessionId).firstRegDate;
  } catch {
    return "";
  }
}

function skip(reason: string): RunOrderFreeVinScanResult {
  return { ok: true, skipped: true, reason };
}

/** Pārlasa melnrakstu, lai nepārrakstītu pārlūka arhīva importu, kas ienāca skenēšanas laikā. */
async function persistOrderVinScan(sessionId: string, next: OrderVinScanRecord): Promise<OrderVinScanRecord> {
  try {
    const latest = parseOrderVinScanRecord((await readOrderDraft(sessionId))?.vinScan);
    const indicators =
      latest?.vin === next.vin ? preferBrowserArchiveImport(latest.indicators, next.indicators) : next.indicators;
    const record = { ...next, indicators };
    const saved = await upsertOrderDraftVinScan(sessionId, record);
    if (!saved.ok) console.error("[order-vin-scan] persist failed", sessionId, saved.error);
    return record;
  } catch (err) {
    console.error("[order-vin-scan] persist failed", sessionId, err);
    return next;
  }
}

/**
 * tjekbil un car.info VIN SCAN zondes nedod pilno reģistra rezultātu - tos bloka vajadzībām nolasa atsevišķi
 * (mnt.ee / lkf.ee rezultāts jau ir no zondes). Kļūda nekad neaptur skenēšanu.
 */
async function refreshOrderRegistryBlock(
  sessionId: string,
  sourceId: OrderRescanRegistrySourceId,
  vin: string,
  captured: VinSourceFetchResult | null,
): Promise<OrderVinScanBlockRefresh> {
  try {
    const result = captured ?? (await fetchVinSource(sourceId, vin, "", { noCache: true }));
    return await applyVinSourceRescanToOrderDraft(sessionId, sourceId, result);
  } catch (err) {
    console.error("[order-vin-scan] block refresh", sessionId, err instanceof Error ? err.message : err);
    return {
      sourceId,
      at: new Date().toISOString(),
      applied: false,
      kept: [],
      note: "Bloku neizdevās atjaunot - mēģini vēlreiz",
    };
  }
}

async function runOrderFreeVinScanOnce(
  sessionId: string,
  opts: RunOrderFreeVinScanInput,
): Promise<RunOrderFreeVinScanResult> {
  if (!isSafeOrderDraftSessionId(sessionId)) return skip("invalid_session");
  const vin = normalizeVin(opts.vin ?? "");
  if (!vin || !isValidVin(vin) || isPlaceholderVin(vin)) return skip("no_vin");

  const order = await getCheckoutSessionDetail(sessionId).catch(() => null);
  if (order?.checkoutLine === "provin_select") return skip("consultation");

  const draft = await readOrderDraft(sessionId);
  const prev = parseOrderVinScanRecord(draft?.vinScan);
  // kfzgutachten.at (26.11 - visiem auto ar CSDD 1. reģ. datumu): datums no pasūtījuma blokiem, ja nav padots.
  const firstRegDate = opts.firstRegDate?.trim() || orderDraftKfzFirstRegDate(draft?.workspace?.sourceBlocks, sessionId);
  if (prev?.vin === vin && prev.status === "running" && orderVinScanRunningIsStuck(prev.at)) {
    const stuck: OrderVinScanRecord = {
      ...prev,
      at: new Date().toISOString(),
      status: "error",
      error: "Skenēšana apstājās (ilgāk par 10 min)",
    };
    await upsertOrderDraftVinScan(sessionId, stuck).catch(() => null);
    if (!opts.force) return { ok: false, vin, reason: "stuck_running" };
  } else if (!opts.force && prev?.vin === vin && prev.status === "running") {
    return skip("already_running");
  }
  const retryIds =
    prev?.vin === vin ? prev.indicators.filter((row) => orderVinScanSourceNeedsRescan(row.status)).map((row) => row.id) : [];
  if (
    !opts.force &&
    prev?.status === "done" &&
    prev.vin === vin &&
    !opts.sourceIds?.length &&
    orderVinScanAlreadyDone(prev.indicators)
  ) {
    return skip("already_done");
  }

  const running: OrderVinScanRecord = {
    at: new Date().toISOString(),
    vin,
    status: "running",
    indicators: prev?.vin === vin ? prev.indicators : [],
  };
  await persistOrderVinScan(sessionId, running);

  try {
    const wanted = (opts.sourceIds ?? []).filter(
      (id) => isVinScanSourceId(id) && !isPaidVinScanSourceId(id),
    );
    const sourceIds = vinScanAutoSourceIds({
      sourceIds: opts.sourceIds?.length ? opts.sourceIds : retryIds.length && !opts.force ? retryIds : undefined,
    });
    const basePlates = opts.plates ?? emptyVinScanPlates();
    // RDW prasa NL numuru: ja nav padots, ņem no jau aizpildītajiem blokiem (Finnik, izsoles teksts u.c.).
    const ownPlates: VinScanPlates = basePlates.nl
      ? basePlates
      : { ...basePlates, nl: nlKentekenFromSourceBlocks(draft?.workspace?.sourceBlocks) };
    // Tāpat kā kopējā maršrutā: ārvalstu numuri, ko operators šim VIN ievadīja «Ātrajā pārbaudē», paliek spēkā
    // (LT -> Regitra, UK -> DVSA, SE -> car.info). Agrāk pasūtījuma skenēšana tos neredzēja un pārrakstīja ar tukšiem.
    const snapshot = await readVinScanSnapshot(vin).catch(() => null);
    const plates = mergeVinScanPlates(snapshot?.vin === vin ? snapshot.plates : null, ownPlates);
    // Viena avota «Pārskenēt»: bez releja keša; reģistra avotam - pilnais rezultāts bloka atjaunošanai.
    const rescan = opts.sourceRescan === true && wanted.length === 1;
    const blockSourceId: OrderRescanRegistrySourceId | null =
      rescan && isOrderRescanRegistrySourceId(wanted[0]!) ? (wanted[0] as OrderRescanRegistrySourceId) : null;
    const captured: { result: VinSourceFetchResult | null } = { result: null };
    const scanned = await runVinScan({
      vin,
      plates,
      listingUrl: opts.listingUrl?.trim() || "",
      ...(firstRegDate ? { firstRegDate } : {}),
      sourceIds,
      ...(rescan ? { noCache: true } : {}),
      ...(blockSourceId
        ? {
            onVinSourceResult: (r: VinSourceFetchResult) => {
              if (r.source === blockSourceId) captured.result = r;
            },
          }
        : {}),
    });
    const base = prev?.vin === vin ? prev.indicators : [];
    const indicators = wanted.length ? mergeVinScanIndicators(base, scanned) : scanned;
    let blockRefresh: OrderVinScanBlockRefresh | undefined;
    if (blockSourceId) {
      blockRefresh = await refreshOrderRegistryBlock(sessionId, blockSourceId, vin, captured.result);
    }
    const scannedAt = new Date().toISOString();
    const done: OrderVinScanRecord = {
      at: scannedAt,
      vin,
      status: "done",
      indicators,
      ...(blockRefresh ? { blockRefresh } : {}),
    };
    const saved = await persistOrderVinScan(sessionId, done);
    await writeVinScanSnapshot({
      vin,
      plates,
      scannedAt,
      indicators: saved.indicators,
    }).catch((err) => {
      console.warn(
        JSON.stringify({
          vinScanStore: true,
          event: "snapshot_write_failed",
          msg: err instanceof Error ? err.message : "write_failed",
        }),
      );
    });
    await recordSourceOutcomes(vinScanSourceHealthOutcomes(saved.indicators)).catch(() => undefined);
    return {
      ok: true,
      vin,
      found: saved.indicators.filter((r) => r.status === "found").length,
      none: saved.indicators.filter((r) => r.status === "none").length,
      error: saved.indicators.filter((r) => r.status === "unknown").length,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "scan_failed";
    console.error("[order-vin-scan] run failed", sessionId, msg);
    const keep = prev?.vin === vin && prev.indicators.length > 0 ? prev.indicators : [];
    await persistOrderVinScan(sessionId, {
      at: new Date().toISOString(),
      vin,
      status: keep.length ? "done" : "error",
      error: msg.slice(0, 300),
      indicators: keep,
    });
    return { ok: false, vin, reason: msg };
  }
}

export function runOrderFreeVinScan(
  sessionId: string,
  opts: RunOrderFreeVinScanInput,
): Promise<RunOrderFreeVinScanResult> {
  const vin = normalizeVin(opts.vin ?? "");
  if (!vin) return runOrderFreeVinScanOnce(sessionId, opts);
  return takeOrderVinScanSlot(orderVinScanDedupeKey(sessionId, vin), opts.force === true, () =>
    runOrderFreeVinScanOnce(sessionId, opts),
  );
}
