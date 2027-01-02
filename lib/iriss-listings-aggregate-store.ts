import "server-only";

import { get, put } from "@vercel/blob";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { applyAuto1CentsMigration } from "@/lib/iriss-listings-auto1-cents";
import { rejectExcludedIrissListings } from "@/lib/iriss-listings-exclude-rules";
import {
  emptyIrissListingsDismissed,
  normalizeDismissedView,
  type IrissListingsDismissedView,
} from "@/lib/iriss-listings-dismiss";
import {
  emptyIrissListingMatchState,
  normalizeIrissListingMatchState,
  type IrissListingMatchState,
} from "@/lib/iriss-listing-match";
import { computeListingVatHealth } from "@/lib/iriss-listings-vat";
import { resolveListingDetailUrl } from "@/lib/iriss-listings-detail-url";
import { listingYearDigits } from "@/lib/iriss-listings-list-view";
import { isIrissListingsAutomaticSlot } from "@/lib/iriss-listings-schedule";
import {
  IRISS_LISTING_PLATFORMS,
  IRISS_LISTING_PRICE_STATES,
  IRISS_LISTING_VIN_OCR_STATUSES,
  type IrissListingPlatform,
  type IrissListingPriceChange,
  type IrissListingPriceState,
  type IrissListingSourceRun,
  type IrissListingSyncRunSummary,
  type IrissListingVehicle,
  type IrissListingVinOcrStatus,
  type IrissListingsLatestView,
  type IrissRadarRead,
  type IrissListingsSyncCursor,
  type IrissListingsRawBundle,
  type IrissListingsSnapshot,
  type IrissListingsStorageState,
} from "@/lib/iriss-listings-types";

const DEFAULT_RELATIVE_DIR = ".data/iriss-sludinajumi";
const DEFAULT_BLOB_PREFIX = "iriss-sludinajumi/";
const LATEST_FILENAME = "latest.json";
const DISMISSED_FILENAME = "dismissed.json";
const MATCH_FILENAME = "listing-matches.json";
const SNAPSHOTS_DIRNAME = "snapshots";
const RAW_DIRNAME = "raw";

type ResolvedStorage =
  | { kind: "disabled"; reason: "explicit_off" | "vercel_without_blob_token" }
  | { kind: "fs"; dir: string }
  | { kind: "blob"; token: string; prefix: string };

let resolvedMemo: ResolvedStorage | null = null;

/**
 * Īss atmiņas kešs pasūtījuma detaļas kopīgajiem lasījumiem (latest, dismissed, match).
 * Noklusējums 45 s. `0` izslēdz kešu. Paralēli prefetch vienā procesā dala vienu inflight lasījumu.
 */
export const IRISS_LISTINGS_READ_CACHE_TTL_MS = readIrissListingsReadCacheTtlMs();

function readIrissListingsReadCacheTtlMs(): number {
  const raw = process.env.IRISS_LISTINGS_READ_CACHE_TTL_MS;
  if (raw === undefined || raw.trim() === "") return 45_000;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) ? Math.max(0, n) : 45_000;
}

type TimedCache<T> = { at: number; value: T };

let latestGen = 0;
let latestCache: TimedCache<IrissListingsLatestView | null> | null = null;
let latestInflight: Promise<IrissListingsLatestView | null> | null = null;
let latestPersistOnce: Promise<void> | null = null;

let dismissedGen = 0;
let dismissedCache: TimedCache<IrissListingsDismissedView> | null = null;
let dismissedInflight: Promise<IrissListingsDismissedView> | null = null;

const latestCacheListeners = new Set<() => void>();

/** Match darbavieta klausās, lai pēc latest raksta neizmantotu vecu kešu. */
export function subscribeIrissListingsLatestCacheInvalidate(listener: () => void): () => void {
  latestCacheListeners.add(listener);
  return () => latestCacheListeners.delete(listener);
}

function listingsReadCacheFresh(at: number): boolean {
  return IRISS_LISTINGS_READ_CACHE_TTL_MS > 0 && Date.now() - at < IRISS_LISTINGS_READ_CACHE_TTL_MS;
}

function invalidateLatestViewCache(): void {
  latestGen += 1;
  latestCache = null;
  latestInflight = null;
  for (const listener of latestCacheListeners) listener();
}

function invalidateDismissedCache(): void {
  dismissedGen += 1;
  dismissedCache = null;
  dismissedInflight = null;
}

function isNonVercelServerlessRuntime(): boolean {
  return Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.NETLIFY);
}

function computeResolvedStorage(): ResolvedStorage {
  const raw = process.env.ADMIN_IRISS_LISTINGS_DIR?.trim() ?? "";
  const off = new Set(["0", "false", "no", "off", "disabled"]);
  if (off.has(raw.toLowerCase())) {
    return { kind: "disabled", reason: "explicit_off" };
  }
  if (raw) {
    return { kind: "fs", dir: path.resolve(raw) };
  }

  if (process.env.VERCEL) {
    const token = process.env.BLOB_READ_WRITE_TOKEN?.trim() ?? "";
    if (!token) return { kind: "disabled", reason: "vercel_without_blob_token" };
    return {
      kind: "blob",
      token,
      prefix: process.env.ADMIN_IRISS_LISTINGS_BLOB_PREFIX?.trim() || DEFAULT_BLOB_PREFIX,
    };
  }

  if (isNonVercelServerlessRuntime()) {
    return { kind: "fs", dir: path.join(os.tmpdir(), "provin-iriss-sludinajumi") };
  }
  return { kind: "fs", dir: path.join(process.cwd(), DEFAULT_RELATIVE_DIR) };
}

function resolveStorage(): ResolvedStorage {
  if (!resolvedMemo) resolvedMemo = computeResolvedStorage();
  return resolvedMemo;
}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null;
}

function str(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

function numOrNull(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

function int(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.trunc(v)) : 0;
}

function strArr(v: unknown): string[] {
  return Array.isArray(v) ? v.map(str).filter(Boolean) : [];
}

function isPlatform(v: string): v is IrissListingPlatform {
  return (IRISS_LISTING_PLATFORMS as readonly string[]).includes(v);
}

function parseVinOcrStatus(v: unknown): IrissListingVinOcrStatus | undefined {
  const s = str(v);
  return (IRISS_LISTING_VIN_OCR_STATUSES as readonly string[]).includes(s) ? (s as IrissListingVinOcrStatus) : undefined;
}

function parseVinOcrAlts(v: unknown): string[] | undefined {
  const out = strArr(v).slice(0, 4);
  return out.length ? out : undefined;
}

const SOURCE_STATUSES = new Set(["ok", "login_required", "blocked_by_waf", "parse_failed", "fetch_failed", "relay_not_configured", "skipped"]);
const CHANGES = new Set(["new", "price_changed", "unchanged", "gone"]);
const PRICE_FIELDS = new Set(["start", "minimal", "current", "buy_now", "estimate"]);

function normalizePriceChange(v: unknown): IrissListingPriceChange | null {
  if (!isObj(v)) return null;
  const at = str(v.at);
  const field = str(v.field);
  if (!at || !PRICE_FIELDS.has(field)) return null;
  return { at, field: field as IrissListingPriceChange["field"], from: numOrNull(v.from), to: numOrNull(v.to) };
}

function normalizeVehicle(v: unknown): IrissListingVehicle | null {
  if (!isObj(v)) return null;
  const id = str(v.id);
  const platform = str(v.platform);
  const externalId = str(v.externalId);
  const change = str(v.change);
  if (!id || !externalId || !isPlatform(platform) || !CHANGES.has(change)) return null;
  const orderIds = strArr(v.orderIds);
  if (orderIds.length === 0) return null;
  const firstRegistration = str(v.firstRegistration);
  const stockNumber = str(v.stockNumber);
  const auctionId = str(v.auctionId);
  return {
    id,
    platform,
    externalId,
    detailUrl: resolveListingDetailUrl({
      platform,
      detailUrl: str(v.detailUrl),
      stockNumber,
      auctionId,
      externalId,
    }),
    orderIds,
    orderBrandModels: strArr(v.orderBrandModels),
    title: str(v.title),
    manufacturer: str(v.manufacturer),
    year: str(v.year) || listingYearDigits({ year: "", firstRegistration }),
    firstRegistration,
    mileageKm: numOrNull(v.mileageKm),
    fuel: str(v.fuel),
    transmission: str(v.transmission),
    powerKw: str(v.powerKw),
    location: str(v.location),
    countryCode: str(v.countryCode),
    sourceCountry: str(v.sourceCountry) || undefined,
    owningCountry: str(v.owningCountry) || undefined,
    imageUrl: str(v.imageUrl),
    ...(str(v.thumbUrl) || str(v.thumbnailUrl) || str(v.imageThumbUrl)
      ? { thumbUrl: str(v.thumbUrl) || str(v.thumbnailUrl) || str(v.imageThumbUrl) }
      : {}),
    imageUrls: Array.isArray(v.imageUrls) ? v.imageUrls.map(str).filter(Boolean).slice(0, 40) : undefined,
    documentImageUrls: Array.isArray(v.documentImageUrls)
      ? v.documentImageUrls.map(str).filter(Boolean).slice(0, 20)
      : undefined,
    vin: str(v.vin) || undefined,
    vinSource: str(v.vinSource) === "ocr_photo" ? "ocr_photo" : str(v.vin) ? "source" : undefined,
    vinOcrAt: str(v.vinOcrAt) || undefined,
    vinOcrStatus: parseVinOcrStatus(v.vinOcrStatus),
    vinOcrAlts: parseVinOcrAlts(v.vinOcrAlts),
    color: str(v.color) || undefined,
    bodyType: str(v.bodyType) || undefined,
    doorCount: str(v.doorCount) || undefined,
    ...(typeof v.engineCc === "number" && Number.isFinite(v.engineCc) && v.engineCc > 0
      ? { engineCc: Math.round(v.engineCc), engineCcSource: str(v.engineCcSource) === "card" ? ("card" as const) : ("detail" as const) }
      : {}),
    ...(typeof v.engineLiters === "number" && Number.isFinite(v.engineLiters) && v.engineLiters > 0 ? { engineLiters: Math.round(v.engineLiters) } : {}),
    ...(str(v.emissionStandard) ? { emissionStandard: str(v.emissionStandard) } : {}),
    ...(["cc_unknown", "check_110", "check_100"].includes(str(v.engineCheck))
      ? { engineCheck: str(v.engineCheck) as "cc_unknown" | "check_110" | "check_100" }
      : {}),
    isMargin: typeof v.isMargin === "boolean" ? v.isMargin : null,
    salesVatType: numOrNull(v.salesVatType),
    taxDeduction: typeof v.taxDeduction === "boolean" ? v.taxDeduction : null,
    vatRate: numOrNull(v.vatRate),
    bidCount: numOrNull(v.bidCount),
    auctionType: str(v.auctionType),
    damageRaw: str(v.damageRaw),
    stockNumber,
    currency: str(v.currency) || "EUR",
    priceStart: numOrNull(v.priceStart),
    priceMinimal: numOrNull(v.priceMinimal),
    priceCurrent: numOrNull(v.priceCurrent),
    priceBuyNow: numOrNull(v.priceBuyNow),
    priceEstimate: numOrNull(v.priceEstimate),
    priceTotal: numOrNull(v.priceTotal),
    ...((IRISS_LISTING_PRICE_STATES as readonly string[]).includes(str(v.priceState))
      ? { priceState: str(v.priceState) as IrissListingPriceState }
      : {}),
    vatNote: str(v.vatNote),
    auctionId,
    auctionStartAt: str(v.auctionStartAt),
    auctionEndAt: str(v.auctionEndAt),
    auctionStage: str(v.auctionStage),
    firstSeenAt: str(v.firstSeenAt),
    lastSeenAt: str(v.lastSeenAt),
    missingRuns: int(v.missingRuns),
    change: change as IrissListingVehicle["change"],
    priceHistory: Array.isArray(v.priceHistory)
      ? v.priceHistory.map(normalizePriceChange).filter((x): x is IrissListingPriceChange => x !== null)
      : [],
    ...(str(v.priceCompareNote) ? { priceCompareNote: str(v.priceCompareNote) } : {}),
  };
}

function normalizeSource(v: unknown): IrissListingSourceRun | null {
  if (!isObj(v)) return null;
  const id = str(v.id);
  const orderId = str(v.orderId);
  const platform = str(v.platform);
  const sourceUrl = str(v.sourceUrl);
  const status = str(v.status);
  if (!id || !orderId || !sourceUrl || !isPlatform(platform) || !SOURCE_STATUSES.has(status)) return null;
  return {
    id,
    orderId,
    orderBrandModel: str(v.orderBrandModel),
    platform,
    sourceUrl,
    status: status as IrissListingSourceRun["status"],
    note: str(v.note),
    vehicleCount: int(v.vehicleCount),
    pagesFetched: int(v.pagesFetched),
    pageCount: int(v.pageCount),
    fetchedAt: str(v.fetchedAt),
  };
}

function normalizeSummary(v: unknown): IrissListingSyncRunSummary | null {
  if (!isObj(v)) return null;
  const startedAt = str(v.startedAt);
  const finishedAt = str(v.finishedAt);
  const runId = str(v.runId);
  if (!startedAt || !finishedAt || !runId) return null;
  return {
    startedAt,
    finishedAt,
    runId,
    totalSources: int(v.totalSources),
    okCount: int(v.okCount),
    loginRequiredCount: int(v.loginRequiredCount),
    blockedByWafCount: int(v.blockedByWafCount),
    parseFailedCount: int(v.parseFailedCount),
    fetchFailedCount: int(v.fetchFailedCount),
    relayNotConfiguredCount: int(v.relayNotConfiguredCount),
    skippedCount: int(v.skippedCount),
    vehicleCount: int(v.vehicleCount),
    newCount: int(v.newCount),
    priceChangedCount: int(v.priceChangedCount),
    goneCount: int(v.goneCount),
  };
}

/** Vecā (v1) `latest.json` ar meklēšanas lapu ierakstiem tiek ignorēta: sākam no tīra v2 stāvokļa. */
function normalizeLatest(raw: unknown): { view: IrissListingsLatestView; persistCents: boolean } | null {
  if (!isObj(raw)) return null;
  if (raw.version !== 2) return null;
  const generatedAt = str(raw.generatedAt);
  const summary = normalizeSummary(raw.summary);
  if (!generatedAt || !summary) return null;
  const vehicles = Array.isArray(raw.vehicles)
    ? raw.vehicles.map(normalizeVehicle).filter((x): x is IrissListingVehicle => x !== null)
    : [];
  const migrated = applyAuto1CentsMigration(vehicles);
  const kept = rejectExcludedIrissListings(migrated.vehicles);
  const sources = Array.isArray(raw.sources)
    ? raw.sources.map(normalizeSource).filter((x): x is IrissListingSourceRun => x !== null)
    : [];
  const cursor = normalizeCursor(raw.cursor);
  const lastAutomaticSlot = isIrissListingsAutomaticSlot(str(raw.lastAutomaticSlot)) ? str(raw.lastAutomaticSlot) : "";
  const excludedRemoved = kept.length !== migrated.vehicles.length;
  const radarReads = normalizeRadarReads(raw.radarReads);
  return {
    view: {
      version: 2,
      generatedAt,
      summary: excludedRemoved ? { ...summary, vehicleCount: kept.length } : summary,
      sources,
      vehicles: kept,
      ...(cursor ? { cursor } : {}),
      ...(lastAutomaticSlot ? { lastAutomaticSlot } : {}),
      vatHealth: computeListingVatHealth(kept),
      ...(radarReads.length > 0 ? { radarReads } : {}),
    },
    persistCents: migrated.changed || excludedRemoved,
  };
}

function normalizeRadarReads(v: unknown): IrissRadarRead[] {
  if (!Array.isArray(v)) return [];
  return v.flatMap((x) => {
    if (!isObj(x) || !str(x.id) || !str(x.at)) return [];
    const cc = typeof x.engineCc === "number" && Number.isFinite(x.engineCc) && x.engineCc > 0 ? Math.round(x.engineCc) : null;
    return [{ id: str(x.id), engineCc: cc, emissionStandard: str(x.emissionStandard), at: str(x.at) }];
  });
}

function normalizeCursor(v: unknown): IrissListingsSyncCursor | undefined {
  if (!isObj(v)) return undefined;
  const day = str(v.day);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return undefined;
  return { day, doneKeys: strArr(v.doneKeys).slice(0, 5000) };
}

async function readBlobJson(pathname: string, token: string): Promise<unknown | null> {
  const got = await get(pathname, { access: "private", token, useCache: false });
  if (!got?.stream || got.statusCode !== 200) return null;
  try {
    return JSON.parse(await new Response(got.stream).text()) as unknown;
  } catch {
    return null;
  }
}

async function writeJson(r: Exclude<ResolvedStorage, { kind: "disabled" }>, relPath: string, body: string): Promise<void> {
  if (r.kind === "blob") {
    await put(`${r.prefix}${relPath}`, body, {
      access: "private",
      token: r.token,
      contentType: "application/json; charset=utf-8",
      addRandomSuffix: false,
      allowOverwrite: true,
    });
    return;
  }
  const fp = path.join(r.dir, relPath);
  await fs.mkdir(path.dirname(fp), { recursive: true });
  await fs.writeFile(fp, body, "utf8");
}

export function getIrissListingsStorageState(): IrissListingsStorageState {
  const r = resolveStorage();
  if (r.kind === "disabled") {
    return {
      enabled: false,
      reason: r.reason === "vercel_without_blob_token" ? "vercel_blob_token_missing" : "explicit_off",
    };
  }
  if (r.kind === "blob") return { enabled: true, persistence: "vercel_blob" };
  return { enabled: true, persistence: "filesystem", path: r.dir };
}

/**
 * Cents / izslēgto auto migrācija uz disku.
 * Next lapas lasīšana un prefetch neraksta. Ārpus pieprasījuma raksta visvairāk vienu reizi procesā.
 */
async function persistLatestIfNeeded(
  r: Exclude<ResolvedStorage, { kind: "disabled" }>,
  parsed: { view: IrissListingsLatestView; persistCents: boolean },
): Promise<IrissListingsLatestView> {
  if (!parsed.persistCents) return parsed.view;
  if (await isNextReadOrPrefetchRequest()) return parsed.view;
  if (latestPersistOnce) {
    await latestPersistOnce;
    return parsed.view;
  }
  let finish = () => {};
  latestPersistOnce = new Promise<void>((resolve) => {
    finish = resolve;
  });
  try {
    await writeJson(r, LATEST_FILENAME, JSON.stringify(parsed.view, null, 2));
  } catch {
    /* LIST rāda tīro skatu arī ja Blob rakstīšana šoreiz neizdodas */
  } finally {
    finish();
  }
  return parsed.view;
}

/** `headers()` izdodas tikai Next pieprasījumā: tā ir lapas vai prefetch lasīšana, ne rakstīšana. */
async function isNextReadOrPrefetchRequest(): Promise<boolean> {
  try {
    const { headers } = await import("next/headers");
    const h = await headers();
    const purpose = `${h.get("purpose") ?? ""} ${h.get("sec-purpose") ?? ""}`.toLowerCase();
    if (purpose.includes("prefetch")) return true;
    if (h.get("next-router-prefetch") === "1" || h.get("x-middleware-prefetch") === "1") return true;
    return true;
  } catch (e) {
    if (e && typeof e === "object" && "digest" in e && typeof e.digest === "string") throw e;
    return false;
  }
}

async function readLatestViewUncached(): Promise<IrissListingsLatestView | null> {
  const r = resolveStorage();
  if (r.kind === "disabled") return null;
  if (r.kind === "blob") {
    const parsed = normalizeLatest(await readBlobJson(`${r.prefix}${LATEST_FILENAME}`, r.token));
    if (!parsed) return null;
    return persistLatestIfNeeded(r, parsed);
  }
  try {
    const txt = await fs.readFile(path.join(r.dir, LATEST_FILENAME), "utf8");
    const parsed = normalizeLatest(JSON.parse(txt) as unknown);
    if (!parsed) return null;
    return persistLatestIfNeeded(r, parsed);
  } catch {
    return null;
  }
}

export async function readIrissListingsLatestView(): Promise<IrissListingsLatestView | null> {
  if (latestCache && listingsReadCacheFresh(latestCache.at)) return latestCache.value;
  if (latestInflight) return latestInflight;
  const gen = latestGen;
  const promise = readLatestViewUncached()
    .then((view) => {
      if (gen === latestGen && IRISS_LISTINGS_READ_CACHE_TTL_MS > 0) {
        latestCache = { at: Date.now(), value: view };
      }
      return view;
    })
    .finally(() => {
      if (latestInflight === promise) latestInflight = null;
    });
  latestInflight = promise;
  return promise;
}

async function readDismissedUncached(): Promise<IrissListingsDismissedView> {
  const empty = emptyIrissListingsDismissed();
  const r = resolveStorage();
  if (r.kind === "disabled") return empty;
  try {
    const raw =
      r.kind === "blob"
        ? await readBlobJson(`${r.prefix}${DISMISSED_FILENAME}`, r.token)
        : (JSON.parse(await fs.readFile(path.join(r.dir, DISMISSED_FILENAME), "utf8")) as unknown);
    return normalizeDismissedView(raw);
  } catch {
    return empty;
  }
}

export async function readIrissListingsDismissed(): Promise<IrissListingsDismissedView> {
  if (dismissedCache && listingsReadCacheFresh(dismissedCache.at)) return dismissedCache.value;
  if (dismissedInflight) return dismissedInflight;
  const gen = dismissedGen;
  const promise = readDismissedUncached()
    .then((view) => {
      if (gen === dismissedGen && IRISS_LISTINGS_READ_CACHE_TTL_MS > 0) {
        dismissedCache = { at: Date.now(), value: view };
      }
      return view;
    })
    .finally(() => {
      if (dismissedInflight === promise) dismissedInflight = null;
    });
  dismissedInflight = promise;
  return promise;
}

export async function readIrissListingMatchState(): Promise<IrissListingMatchState> {
  const empty = emptyIrissListingMatchState();
  const r = resolveStorage();
  if (r.kind === "disabled") return empty;
  try {
    const raw =
      r.kind === "blob"
        ? await readBlobJson(`${r.prefix}${MATCH_FILENAME}`, r.token)
        : (JSON.parse(await fs.readFile(path.join(r.dir, MATCH_FILENAME), "utf8")) as unknown);
    return normalizeIrissListingMatchState(raw);
  } catch {
    return empty;
  }
}

export async function writeIrissListingMatchState(
  state: IrissListingMatchState,
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const r = resolveStorage();
    if (r.kind === "disabled") return { ok: false, error: "store_disabled" };
    const clean = normalizeIrissListingMatchState(state);
    await writeJson(r, MATCH_FILENAME, JSON.stringify(clean, null, 2));
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

export async function writeIrissListingsDismissed(
  view: IrissListingsDismissedView,
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const r = resolveStorage();
    if (r.kind === "disabled") return { ok: false, error: "store_disabled" };
    const clean = normalizeDismissedView(view);
    invalidateDismissedCache();
    await writeJson(r, DISMISSED_FILENAME, JSON.stringify(clean, null, 2));
    invalidateDismissedCache();
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

export async function writeIrissListingsRun(view: IrissListingsLatestView): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const r = resolveStorage();
    if (r.kind === "disabled") return { ok: false, error: "store_disabled" };
    const vehicles = rejectExcludedIrissListings(applyAuto1CentsMigration(view.vehicles).vehicles);
    const clean: IrissListingsLatestView = {
      ...view,
      vehicles,
      summary: { ...view.summary, vehicleCount: vehicles.length },
    };
    const snapshot: IrissListingsSnapshot = clean;
    // Paslēptie auto ir dismissed.json; šis raksts to neaiztiek.
    invalidateLatestViewCache();
    await writeJson(r, LATEST_FILENAME, JSON.stringify(clean, null, 2));
    invalidateLatestViewCache();
    await writeJson(r, `${SNAPSHOTS_DIRNAME}/${clean.summary.runId}.json`, JSON.stringify(snapshot));
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

/** `IRISS_LISTINGS_STORE_RAW=0` izslēdz. Noklusējumā glabā, lai struktūras maiņu var ātri izpētīt. */
export function isIrissListingsRawStoreEnabled(): boolean {
  return !/^(0|false|no|off)$/i.test((process.env.IRISS_LISTINGS_STORE_RAW ?? "").trim());
}

/** Tikai latest.json, bez jauna snapshot (OCR VIN kešs). */
export async function saveIrissListingsLatestView(view: IrissListingsLatestView): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const r = resolveStorage();
    if (r.kind === "disabled") return { ok: false, error: "store_disabled" };
    const vehicles = rejectExcludedIrissListings(applyAuto1CentsMigration(view.vehicles).vehicles);
    invalidateLatestViewCache();
    await writeJson(
      r,
      LATEST_FILENAME,
      JSON.stringify({ ...view, vehicles, summary: { ...view.summary, vehicleCount: vehicles.length } }, null, 2),
    );
    invalidateLatestViewCache();
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

const VIN_PATCH_STATUSES = new Set<string>(IRISS_LISTING_VIN_OCR_STATUSES);

export type IrissListingVinPatch = {
  vin?: string;
  vinSource?: IrissListingVehicle["vinSource"];
  vinOcrAt?: string;
  vinOcrStatus?: IrissListingVehicle["vinOcrStatus"];
  vinOcrAlts?: string[];
  documentImageUrls?: string[];
};

let vinPatchChain: Promise<unknown> = Promise.resolve();

export async function patchIrissListingVehicleVin(
  id: string,
  patch: IrissListingVinPatch,
): Promise<{ ok: boolean; vehicle: IrissListingVehicle | null; persisted: boolean }> {
  const run = async () => {
    const view = await readIrissListingsLatestView();
    if (!view) return { ok: false, vehicle: null, persisted: false };
    const idx = view.vehicles.findIndex((v) => v.id === id);
    if (idx < 0) return { ok: false, vehicle: null, persisted: false };
    const prev = view.vehicles[idx]!;
    const vin = str(patch.vin) || prev.vin;
    const next: IrissListingVehicle = {
      ...prev,
      ...(vin ? { vin } : {}),
      vinSource: patch.vinSource ?? prev.vinSource ?? (vin ? "source" : undefined),
      vinOcrAt: str(patch.vinOcrAt) || prev.vinOcrAt,
      vinOcrStatus: patch.vinOcrStatus && VIN_PATCH_STATUSES.has(patch.vinOcrStatus) ? patch.vinOcrStatus : prev.vinOcrStatus,
      vinOcrAlts: patch.vinOcrAlts !== undefined ? parseVinOcrAlts(patch.vinOcrAlts) : prev.vinOcrAlts,
      documentImageUrls: patch.documentImageUrls ?? prev.documentImageUrls,
    };
    const vehicles = view.vehicles.slice();
    vehicles[idx] = next;
    const saved = await saveIrissListingsLatestView({ ...view, vehicles });
    return { ok: saved.ok, vehicle: next, persisted: saved.ok };
  };
  const queued = vinPatchChain.then(run, run);
  vinPatchChain = queued.then(
    () => undefined,
    () => undefined,
  );
  return queued;
}

export async function writeIrissListingsRawBundle(bundle: IrissListingsRawBundle): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const r = resolveStorage();
    if (r.kind === "disabled") return { ok: false, error: "store_disabled" };
    if (bundle.sources.length === 0) return { ok: true };
    await writeJson(r, `${RAW_DIRNAME}/${bundle.runId}.json`, JSON.stringify(bundle));
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}
