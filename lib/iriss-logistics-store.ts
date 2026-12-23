import "server-only";

import { get, put } from "@vercel/blob";
import { createHash, randomUUID } from "node:crypto";
import { readJsonDoc } from "@/lib/json-doc-cas";
import { putBlobBodyIfMatch } from "@/lib/blob-if-match-put";
import { BlobReadFailedError, isNodeNotFoundError, readPrivateBlobText } from "@/lib/blob-read";
import { compareAndSwap, ConditionalWriteConflict } from "@/lib/conditional-write";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { readFileSync } from "node:fs";
import {
  archiveLogisticsOrder,
  isLogisticsOrderActive,
  markLogisticsOrderOtherCompany,
  wakeLogisticsOrder,
} from "@/lib/iriss-logistics-archive";
import {
  decideLogisticsMapsQuota,
  emptyLogisticsMapsDayUsage,
  emptyLogisticsMapsUsageMonth,
  incrementLogisticsMapsUsage,
  logisticsMapsMonthKey,
} from "@/lib/iriss-logistics-maps-quota";
import {
  LOGISTICS_AUCTION_SOURCES_FILE,
  mergeLogisticsAuctionSources,
  normalizeLogisticsAuctionSource,
} from "@/lib/iriss-logistics-auction-sources";
import { previousLogisticsPoints } from "@/lib/iriss-logistics-previous-points";
import { seedLogisticsFromPunkti, type LogisticsPunktiJson } from "@/lib/iriss-logistics-seed";
import { shouldAutofillTransportCost } from "@/lib/iriss-logistics-transport-invoice-amount";
import { parseTransportInvoicePdf } from "@/lib/iriss-logistics-transport-invoice-pdf";
import {
  IRISS_LOGISTICS_WORKSPACE,
  isLogisticsAuction,
  isLogisticsOrderStatus,
  parseLogisticsIsoDate,
  parseLogisticsOrderStatus,
  snapshotLogisticsPoint,
  type LogisticsAuctionSource,
  type LogisticsGeocodeCacheEntry,
  type LogisticsGeocodeStatus,
  type LogisticsListingParsed,
  type LogisticsMapsApi,
  type LogisticsMapsUsageMonth,
  type LogisticsOrder,
  type LogisticsOrderSource,
  type LogisticsOrderStatus,
  type LogisticsPoint,
  type LogisticsPreviousPointRow,
} from "@/lib/iriss-logistics-types";

const DEFAULT_RELATIVE_DIR = ".data/iriss-logistics";
export const IRISS_LOGISTICS_BLOB_PREFIX = "iriss-logistics/";
const POINTS_FILE = "points.json";
const ORDERS_FILE = "orders.json";
const SOURCES_FILE = LOGISTICS_AUCTION_SOURCES_FILE;
const GEOCODE_FILE = "geocode-cache.json";
const USAGE_FILE_PREFIX = "maps-usage-";
const SEED_META_FILE = "seed-meta.json";
const PICKUP_DATE_FIX_META_FILE = "pickup-date-fix-v1.json";

/**
 * Seed importam (skat. seedLogisticsFromPunkti) regex izvilka pirmo DD.MM.YYYY datumu no brīvā teksta
 * "termins" lauka neatkarīgi no konteksta - dažiem auto tas sagrābj pirkuma datumu ("Nopirkts ..."),
 * dokumenta nosūtīšanas datumu ("PuA izsūtīts ...") vai citu nesaistītu datumu, nevis reālu pickup datumu.
 * Katrs ieraksts pārbaudīts pret "termins" tekstu - datumam nav nekādas saistības ar reālu/apstiprinātu
 * savākšanu. Vienreizējs, VIN+vērtību-precīzi norobežots labojums - nekas cits netiek skarts.
 */
const KNOWN_BAD_PICKUP_DATES: ReadonlyArray<{ vinSha256: string; wrongDate: string }> = [
  // VIN glabāts tikai kā sha256 prefikss (16 hex) - publiskajā repo nedrīkst būt pirkumu VIN.
  // Pirkuma datums "Nopirkts ..." vai dokumenta izsūtīšanas datums, nevis pickup datums.
  { vinSha256: "dbcc7eba4ae64b56", wrongDate: "2026-10-17" },
  { vinSha256: "796d34c8dd415544", wrongDate: "2026-10-17" },
  { vinSha256: "f21050d477fddf99", wrongDate: "2026-10-14" },
  { vinSha256: "e0426c5f8f1d29b8", wrongDate: "2026-10-12" },
  // "PuA izsūtīts ..." - PuA = pilnvara, nav pickup datums
  { vinSha256: "f63c6f2b64ec4cb6", wrongDate: "2026-10-08" },
  { vinSha256: "e7e5f28cf14f7ea8", wrongDate: "2026-10-01" },
];

export function vinSha256Prefix(vin: string): string {
  return createHash("sha256").update(vin).digest("hex").slice(0, 16);
}

let knownBadPickupDates: ReadonlyArray<{ vinSha256: string; wrongDate: string }> = KNOWN_BAD_PICKUP_DATES;

/** Tikai testiem: aizstāj sarakstu ar izdomātiem VIN (reālie VIN repo nav). */
export function setKnownBadPickupDatesForTests(
  list: ReadonlyArray<{ vinSha256: string; wrongDate: string }> | null,
): void {
  knownBadPickupDates = list ?? KNOWN_BAD_PICKUP_DATES;
}

type ResolvedStorage =
  | { kind: "disabled"; reason: "explicit_off" | "vercel_without_blob_token" }
  | { kind: "fs"; dir: string }
  | { kind: "blob"; token: string; prefix: string };

let resolvedMemo: ResolvedStorage | null = null;
const quotaLocks = new Map<string, Promise<unknown>>();
const fsWriteLocks = new Map<string, Promise<unknown>>();

function isNonVercelServerlessRuntime(): boolean {
  return Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.NETLIFY);
}

function computeResolvedStorage(): ResolvedStorage {
  const raw = process.env.ADMIN_IRISS_LOGISTICS_DIR?.trim() ?? "";
  const off = ["0", "false", "no", "off", "disabled"];
  if (off.includes(raw.toLowerCase())) return { kind: "disabled", reason: "explicit_off" };
  if (raw) return { kind: "fs", dir: path.resolve(raw) };
  if (process.env.VERCEL) {
    const token = process.env.BLOB_READ_WRITE_TOKEN?.trim() ?? "";
    if (!token) return { kind: "disabled", reason: "vercel_without_blob_token" };
    return {
      kind: "blob",
      token,
      prefix: process.env.ADMIN_IRISS_LOGISTICS_BLOB_PREFIX?.trim() || IRISS_LOGISTICS_BLOB_PREFIX,
    };
  }
  if (isNonVercelServerlessRuntime()) {
    return { kind: "fs", dir: path.join(os.tmpdir(), "provin-iriss-logistics") };
  }
  return { kind: "fs", dir: path.join(process.cwd(), DEFAULT_RELATIVE_DIR) };
}

function resolveStorage(): ResolvedStorage {
  if (!resolvedMemo) resolvedMemo = computeResolvedStorage();
  return resolvedMemo;
}

export function getIrissLogisticsStorageState():
  | { enabled: false; reason: "explicit_off" | "vercel_blob_token_missing" }
  | { enabled: true; persistence: "filesystem"; path: string }
  | { enabled: true; persistence: "vercel_blob" } {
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

export function isIrissLogisticsStoreEnabled(): boolean {
  return resolveStorage().kind !== "disabled";
}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function str(v: unknown, max = 400): string {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

function numOrNull(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

/** `null` = faila droši nav. Lasīšanas kļūda tiek mesta: tukšs saraksts nākamajā rakstā izdzēstu visus auto un punktus. */
async function readJson(r: Exclude<ResolvedStorage, { kind: "disabled" }>, filename: string): Promise<unknown | null> {
  return readJsonDoc(
    r.kind === "blob"
      ? { blob: { pathname: `${r.prefix}${filename}`, token: r.token }, file: null }
      : { blob: null, file: path.join(r.dir, filename) },
  );
}

/** Saraksta fails `{ version, items }`: maina svaigāko versiju ar CAS, lai paralēli raksti viens otru nepazaudē. */
async function mutateItems<T, R>(
  filename: string,
  normalize: (raw: unknown) => T | null,
  change: (items: T[]) => { result: R; items?: T[] },
): Promise<R> {
  return mutateLogisticsJsonFile<R>(filename, (raw) => {
    if (raw !== null && !(isObj(raw) && Array.isArray(raw.items))) throw new BlobReadFailedError(`json_shape:${filename}`);
    const items = (isObj(raw) && Array.isArray(raw.items) ? raw.items : []).map(normalize).filter((x) => x !== null) as T[];
    const out = change(items);
    return out.items ? { result: out.result, next: { version: 1, items: out.items } } : { result: out.result };
  });
}

async function writeJson(
  r: Exclude<ResolvedStorage, { kind: "disabled" }>,
  filename: string,
  body: unknown,
): Promise<void> {
  const text = JSON.stringify(body, null, 2);
  if (r.kind === "blob") {
    await put(`${r.prefix}${filename}`, text, {
      access: "private",
      token: r.token,
      contentType: "application/json; charset=utf-8",
      addRandomSuffix: false,
      allowOverwrite: true,
    });
    return;
  }
  const fp = path.join(r.dir, filename);
  await fs.mkdir(path.dirname(fp), { recursive: true });
  await fs.writeFile(fp, text, "utf8");
}

function normalizePoint(raw: unknown): LogisticsPoint | null {
  if (!isObj(raw)) return null;
  const id = str(raw.id, 80);
  const name = str(raw.name, 160);
  if (!id || !name) return null;
  const auction = isLogisticsAuction(raw.auction) ? raw.auction : "cits";
  return {
    id,
    workspace: IRISS_LOGISTICS_WORKSPACE,
    auction,
    name,
    street: str(raw.street, 160),
    postcode: str(raw.postcode, 16),
    city: str(raw.city, 80),
    country: str(raw.country, 4).toUpperCase() || "DE",
    lat: numOrNull(raw.lat),
    lng: numOrNull(raw.lng),
    hours: Array.isArray(raw.hours)
      ? raw.hours
          .filter(isObj)
          .map((h) => ({
            days: str(h.days, 16),
            ...(str(h.from, 8) ? { from: str(h.from, 8) } : {}),
            ...(str(h.to, 8) ? { to: str(h.to, 8) } : {}),
          }))
          .filter((h) => h.days)
      : [],
    hoursText: str(raw.hoursText, 240),
    contactName: str(raw.contactName, 80),
    phone: str(raw.phone, 40),
    email: str(raw.email, 120),
    parkingRule: isObj(raw.parkingRule)
      ? {
          freeDays: numOrNull(raw.parkingRule.freeDays),
          adminFee: numOrNull(raw.parkingRule.adminFee),
          perDay: numOrNull(raw.parkingRule.perDay),
          starts: str(raw.parkingRule.starts, 40) || "after_payment",
        }
      : null,
    rules: str(raw.rules, 800),
    requiredDocs: Array.isArray(raw.requiredDocs) ? raw.requiredDocs.map((x) => str(x, 80)).filter(Boolean) : [],
    notes: str(raw.notes, 1200),
    pickupCodes: Array.isArray(raw.pickupCodes) ? raw.pickupCodes.map((x) => str(x, 80)).filter(Boolean) : [],
    active: raw.active !== false,
    createdAt: str(raw.createdAt, 40) || new Date().toISOString(),
    updatedAt: str(raw.updatedAt, 40) || new Date().toISOString(),
    updatedBy: str(raw.updatedBy, 80),
  };
}

function normalizeListingParsed(raw: unknown): LogisticsListingParsed | null {
  if (!isObj(raw)) return null;
  return {
    make: str(raw.make, 40),
    model: str(raw.model, 80),
    vin: str(raw.vin, 17).toUpperCase(),
    priceEur: numOrNull(raw.priceEur),
    mileageKm: numOrNull(raw.mileageKm),
    address: str(raw.address, 200),
    source: str(raw.source, 40),
    parsedAt: str(raw.parsedAt, 40),
  };
}

function normalizeOrder(raw: unknown): LogisticsOrder | null {
  if (!isObj(raw)) return null;
  const id = str(raw.id, 80);
  if (!id) return null;
  const status: LogisticsOrderStatus = parseLogisticsOrderStatus(raw.status) ?? "organize_pickup";
  const archived = raw.archived === true || status === "picked_up" || status === "delivered" || status === "archived";
  const source: LogisticsOrderSource = raw.source === "private" ? "private" : raw.source === "manual" ? "manual" : "auction";
  const geocodeStatus: LogisticsGeocodeStatus =
    raw.geocodeStatus === "ok" ||
    raw.geocodeStatus === "neprecizs" ||
    raw.geocodeStatus === "manuali" ||
    raw.geocodeStatus === "pending" ||
    raw.geocodeStatus === "failed"
      ? raw.geocodeStatus
      : "pending";
  return {
    id,
    workspace: IRISS_LOGISTICS_WORKSPACE,
    source,
    auction: isLogisticsAuction(raw.auction) ? raw.auction : source === "private" ? "cits" : "",
    auctionUrl: str(raw.auctionUrl, 500),
    listingUrl: str(raw.listingUrl, 500),
    listingParsed: normalizeListingParsed(raw.listingParsed),
    make: str(raw.make, 40),
    model: str(raw.model, 80),
    vin: str(raw.vin, 17).toUpperCase(),
    title: str(raw.title, 160),
    priceEur: numOrNull(raw.priceEur),
    mileageKm: numOrNull(raw.mileageKm),
    pickupPointId: str(raw.pickupPointId, 80),
    pickupSnapshot: isObj(raw.pickupSnapshot)
      ? {
          name: str(raw.pickupSnapshot.name, 160),
          auction: isLogisticsAuction(raw.pickupSnapshot.auction) ? raw.pickupSnapshot.auction : "cits",
          street: str(raw.pickupSnapshot.street, 160),
          postcode: str(raw.pickupSnapshot.postcode, 16),
          city: str(raw.pickupSnapshot.city, 80),
          country: str(raw.pickupSnapshot.country, 4),
          lat: numOrNull(raw.pickupSnapshot.lat),
          lng: numOrNull(raw.pickupSnapshot.lng),
          hoursText: str(raw.pickupSnapshot.hoursText, 240),
          contactName: str(raw.pickupSnapshot.contactName, 80),
          phone: str(raw.pickupSnapshot.phone, 40),
          email: str(raw.pickupSnapshot.email, 120),
          parkingRule: isObj(raw.pickupSnapshot.parkingRule)
            ? {
                freeDays: numOrNull(raw.pickupSnapshot.parkingRule.freeDays),
                adminFee: numOrNull(raw.pickupSnapshot.parkingRule.adminFee),
                perDay: numOrNull(raw.pickupSnapshot.parkingRule.perDay),
                starts: str(raw.pickupSnapshot.parkingRule.starts, 40),
              }
            : null,
          rules: str(raw.pickupSnapshot.rules, 800),
        }
      : null,
    pickupRef: str(raw.pickupRef ?? raw.pickupCode ?? raw.pickup_code, 80),
    pickupAddress: str(raw.pickupAddress, 240),
    pickupLat: numOrNull(raw.pickupLat),
    pickupLng: numOrNull(raw.pickupLng),
    geocodeStatus,
    pickupDate: str(raw.pickupDate, 40),
    stockNo: str(raw.stockNo ?? raw.stock_no ?? raw.lotNo ?? raw.lot_no, 80),
    freeParkingUntil: parseLogisticsIsoDate(raw.freeParkingUntil ?? raw.free_parking_until) || str(raw.freeParkingUntil, 40),
    transportCostEur: numOrNull(raw.transportCostEur ?? raw.transport_cost_eur),
    transportCostAuto: (raw.transportCostAuto ?? raw.transport_cost_auto) === true,
    status,
    archived,
    archivedAt: str(raw.archivedAt, 40),
    previousStatus: isLogisticsOrderStatus(raw.previousStatus) ? raw.previousStatus : "",
    ...(archived && raw.archiveReason === "other_company" ? { archiveReason: "other_company" as const } : {}),
    statusNote: str(raw.statusNote, 240),
    nextAction: str(raw.nextAction, 240),
    sellerContact: str(raw.sellerContact, 240),
    notes: str(raw.notes, 1200),
    createdAt: str(raw.createdAt, 40) || new Date().toISOString(),
    updatedAt: str(raw.updatedAt, 40) || new Date().toISOString(),
  };
}

async function withQuotaLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const prev = quotaLocks.get(key) ?? Promise.resolve();
  let release!: () => void;
  const curr = new Promise<void>((r) => {
    release = r;
  });
  quotaLocks.set(
    key,
    prev.then(() => curr),
  );
  await prev;
  try {
    return await fn();
  } finally {
    release();
  }
}

/**
 * Vienreizējā sākuma ielāde (20.10). Reālais fails ar pirkumu VIN un kontaktiem izņemts no publiskā repo
 * (04.12) - glabājas tikai privāti serverī. Ja faila nav (prod jau seedēts), atgriež tukšu struktūru.
 * Ceļu var norādīt ar IRISS_LOGISTICS_SEED_FILE (piem. lokālai izstrādei).
 */
export function loadPunktiJson(fp = process.env.IRISS_LOGISTICS_SEED_FILE?.trim() || ""): LogisticsPunktiJson {
  const file = fp || path.join(process.cwd(), "data/iriss-logistics-punkti.json");
  try {
    const parsed = JSON.parse(readFileSync(file, "utf8")) as unknown;
    return isObj(parsed) ? (parsed as LogisticsPunktiJson) : {};
  } catch {
    return {};
  }
}

async function ensureSeeded(r: Exclude<ResolvedStorage, { kind: "disabled" }>): Promise<void> {
  const meta = await readJson(r, SEED_META_FILE);
  if (isObj(meta) && meta.seeded === true) return;
  const existingPoints = await readJson(r, POINTS_FILE);
  const existingOrders = await readJson(r, ORDERS_FILE);
  const hasPoints = isObj(existingPoints) && Array.isArray(existingPoints.items) && existingPoints.items.length > 0;
  if (hasPoints) {
    await writeJson(r, SEED_META_FILE, { seeded: true, at: new Date().toISOString(), skipped: true });
    return;
  }
  const seeded = seedLogisticsFromPunkti(loadPunktiJson());
  if (seeded.points.length === 0) {
    // Nav seed faila - neko nepārrakstām (esošie pasūtījumi paliek), tikai atzīmējam, ka seed izlaists.
    await writeJson(r, SEED_META_FILE, { seeded: true, at: new Date().toISOString(), skipped: true, reason: "no_seed_file" });
    return;
  }
  await writeJson(r, POINTS_FILE, { version: 1, items: seeded.points });
  await writeJson(r, ORDERS_FILE, {
    version: 1,
    items: Array.isArray(isObj(existingOrders) ? existingOrders.items : null)
      ? [...seeded.orders]
      : seeded.orders,
  });
  await writeJson(r, SEED_META_FILE, {
    seeded: true,
    at: new Date().toISOString(),
    pointCount: seeded.points.length,
    orderCount: seeded.orders.length,
  });
}

async function ensurePickupDateFix(r: Exclude<ResolvedStorage, { kind: "disabled" }>): Promise<void> {
  const meta = await readJson(r, PICKUP_DATE_FIX_META_FILE);
  if (isObj(meta) && meta.done === true) return;
  const raw = await readJson(r, ORDERS_FILE);
  const items = isObj(raw) && Array.isArray(raw.items) ? raw.items : [];
  let changed = 0;
  const next = items.map((item) => {
    if (!isObj(item)) return item;
    const vin = typeof item.vin === "string" ? item.vin.toUpperCase() : "";
    const vinHash = vin ? vinSha256Prefix(vin) : "";
    const bad = knownBadPickupDates.find((b) => b.vinSha256 === vinHash && item.pickupDate === b.wrongDate);
    if (!bad) return item;
    changed += 1;
    return { ...item, pickupDate: "" };
  });
  if (changed > 0) {
    await writeJson(r, ORDERS_FILE, { version: 1, items: next });
  }
  await writeJson(r, PICKUP_DATE_FIX_META_FILE, { done: true, at: new Date().toISOString(), changed });
}

export async function listLogisticsPoints(): Promise<LogisticsPoint[]> {
  const r = resolveStorage();
  if (r.kind === "disabled") return [];
  await ensureSeeded(r);
  const raw = await readJson(r, POINTS_FILE);
  const items = isObj(raw) && Array.isArray(raw.items) ? raw.items : [];
  return items.map(normalizePoint).filter((p): p is LogisticsPoint => p !== null);
}

export async function writeLogisticsPoints(items: LogisticsPoint[]): Promise<void> {
  const r = resolveStorage();
  if (r.kind === "disabled") throw new Error("store_disabled");
  await writeJson(r, POINTS_FILE, { version: 1, items });
}

export async function listLogisticsOrders(): Promise<LogisticsOrder[]> {
  const r = resolveStorage();
  if (r.kind === "disabled") return [];
  await ensureSeeded(r);
  await ensurePickupDateFix(r);
  const raw = await readJson(r, ORDERS_FILE);
  const items = isObj(raw) && Array.isArray(raw.items) ? raw.items : [];
  return items.map(normalizeOrder).filter((p): p is LogisticsOrder => p !== null);
}

export async function writeLogisticsOrders(items: LogisticsOrder[]): Promise<void> {
  const r = resolveStorage();
  if (r.kind === "disabled") throw new Error("store_disabled");
  await writeJson(r, ORDERS_FILE, { version: 1, items });
}

export async function getLogisticsPoint(id: string): Promise<LogisticsPoint | null> {
  const items = await listLogisticsPoints();
  return items.find((p) => p.id === id) ?? null;
}

export async function upsertLogisticsPoint(
  patch: Partial<LogisticsPoint> & Pick<LogisticsPoint, "name" | "auction">,
): Promise<LogisticsPoint> {
  await listLogisticsPoints(); // sākuma ielāde, ja tās vēl nav bijis
  const now = new Date().toISOString();
  const id = patch.id?.trim() || randomUUID();
  return mutateItems(POINTS_FILE, normalizePoint, (items) => {
    const prev = items.find((p) => p.id === id);
    const next: LogisticsPoint = {
      id,
      workspace: IRISS_LOGISTICS_WORKSPACE,
      auction: patch.auction,
      name: patch.name,
      street: patch.street ?? prev?.street ?? "",
      postcode: patch.postcode ?? prev?.postcode ?? "",
      city: patch.city ?? prev?.city ?? "",
      country: (patch.country ?? prev?.country ?? "DE").toUpperCase(),
      lat: patch.lat !== undefined ? patch.lat : (prev?.lat ?? null),
      lng: patch.lng !== undefined ? patch.lng : (prev?.lng ?? null),
      hours: patch.hours ?? prev?.hours ?? [],
      hoursText: patch.hoursText ?? prev?.hoursText ?? "",
      contactName: patch.contactName ?? prev?.contactName ?? "",
      phone: patch.phone ?? prev?.phone ?? "",
      email: patch.email ?? prev?.email ?? "",
      parkingRule: patch.parkingRule !== undefined ? patch.parkingRule : (prev?.parkingRule ?? null),
      rules: patch.rules ?? prev?.rules ?? "",
      requiredDocs: patch.requiredDocs ?? prev?.requiredDocs ?? [],
      notes: patch.notes ?? prev?.notes ?? "",
      pickupCodes: patch.pickupCodes ?? prev?.pickupCodes ?? [],
      active: patch.active ?? prev?.active ?? true,
      createdAt: prev?.createdAt ?? now,
      updatedAt: now,
      updatedBy: patch.updatedBy ?? prev?.updatedBy ?? "admin",
    };
    const out = prev ? items.map((p) => (p.id === id ? next : p)) : [...items, next];
    return { result: next, items: out };
  });
}

export async function getLogisticsOrder(id: string): Promise<LogisticsOrder | null> {
  const items = await listLogisticsOrders();
  return items.find((p) => p.id === id) ?? null;
}

export async function findLogisticsOrderByVin(vin: string): Promise<LogisticsOrder | null> {
  const needle = vin.trim().toUpperCase();
  if (needle.length < 8) return null;
  const items = await listLogisticsOrders();
  return items.find((p) => p.vin.toUpperCase() === needle) ?? null;
}

export async function findLogisticsPointByHint(hint: string): Promise<LogisticsPoint | null> {
  const q = hint.trim().toLowerCase();
  if (!q) return null;
  const items = await listLogisticsPoints();
  const byId = items.find((p) => p.id === hint.trim());
  if (byId) return byId;
  const exactName = items.find((p) => p.name.toLowerCase() === q);
  if (exactName) return exactName;
  return (
    items.find((p) => {
      const hay = `${p.name} ${p.street} ${p.city} ${p.postcode}`.toLowerCase();
      return hay.includes(q);
    }) ?? null
  );
}

export async function upsertLogisticsOrderByVin(
  vin: string,
  patch: Partial<LogisticsOrder>,
): Promise<{ order: LogisticsOrder; created: boolean }> {
  const needle = vin.trim().toUpperCase();
  const existing = await findLogisticsOrderByVin(needle);
  let nextPatch = { ...patch, vin: needle };
  const hint = (patch.pickupPointId ?? "").trim();
  if (hint) {
    const point = await findLogisticsPointByHint(hint);
    if (point) nextPatch = { ...nextPatch, pickupPointId: point.id };
  }
  const order = await upsertLogisticsOrder({
    ...nextPatch,
    id: existing?.id,
  });
  return { order, created: !existing };
}

export async function upsertLogisticsOrder(patch: Partial<LogisticsOrder> & { id?: string }): Promise<LogisticsOrder> {
  await listLogisticsOrders(); // sākuma ielāde, ja tās vēl nav bijis
  const now = new Date().toISOString();
  const id = patch.id?.trim() || randomUUID();
  const pickupPoint = patch.pickupPointId ? await getLogisticsPoint(patch.pickupPointId) : null;
  return mutateItems(ORDERS_FILE, normalizeOrder, (items) => {
    const prev = items.find((p) => p.id === id);
    const base: LogisticsOrder = prev ?? {
      id,
      workspace: IRISS_LOGISTICS_WORKSPACE,
      source: "auction",
      auction: "",
      auctionUrl: "",
      listingUrl: "",
      listingParsed: null,
      make: "",
      model: "",
      vin: "",
      title: "",
      priceEur: null,
      mileageKm: null,
      pickupPointId: "",
      pickupSnapshot: null,
      pickupRef: "",
      pickupAddress: "",
      pickupLat: null,
      pickupLng: null,
      geocodeStatus: "pending",
      pickupDate: "",
      stockNo: "",
      freeParkingUntil: "",
      transportCostEur: null,
      transportCostAuto: false,
      status: "organize_pickup",
      archived: false,
      archivedAt: "",
      previousStatus: "",
      statusNote: "",
      nextAction: "",
      sellerContact: "",
      notes: "",
      createdAt: now,
      updatedAt: now,
    };
    let next: LogisticsOrder = {
      ...base,
      ...patch,
      id,
      workspace: IRISS_LOGISTICS_WORKSPACE,
      updatedAt: now,
      createdAt: base.createdAt,
    };
    const parsedStatus = parseLogisticsOrderStatus(next.status);
    if (parsedStatus) next = { ...next, status: parsedStatus };
    next = {
      ...next,
      stockNo: next.stockNo ?? "",
      freeParkingUntil: parseLogisticsIsoDate(next.freeParkingUntil) || next.freeParkingUntil || "",
    };
    if (patch.pickupPointId && patch.pickupPointId !== base.pickupPointId) {
      const point = pickupPoint;
      if (point) {
        next = {
          ...next,
          pickupPointId: point.id,
          pickupSnapshot: snapshotLogisticsPoint(point),
          pickupAddress:
            next.pickupAddress ||
            [point.street, [point.postcode, point.city].filter(Boolean).join(" "), point.country].filter(Boolean).join(", "),
          pickupLat: next.pickupLat ?? point.lat,
          pickupLng: next.pickupLng ?? point.lng,
        };
      }
    }
    // Ierakstam un atgriežam normalizētu ierakstu, lai klients nesaņem neparsētus laukus (piem., null datumus).
    next = normalizeOrder(next) ?? next;
    const out = prev ? items.map((p) => (p.id === id ? next : p)) : [...items, next];
    return { result: next, items: out };
  });
}

/** Dzēš tikai ar roku ievadītu (citu klientu) auto. Izsoļu un privātos pasūtījumus nedzēš. */
export async function removeManualLogisticsOrder(id: string): Promise<"removed" | "not_found" | "not_manual"> {
  return mutateItems<LogisticsOrder, "removed" | "not_found" | "not_manual">(ORDERS_FILE, normalizeOrder, (items) => {
    const prev = items.find((p) => p.id === id);
    if (!prev) return { result: "not_found" };
    if (prev.source !== "manual") return { result: "not_manual" };
    return { result: "removed", items: items.filter((p) => p.id !== id) };
  });
}

export async function setLogisticsOrderArchiveState(
  id: string,
  action: "picked_up" | "delivered" | "archive" | "wake" | "other_company",
): Promise<LogisticsOrder | null> {
  return mutateItems<LogisticsOrder, LogisticsOrder | null>(ORDERS_FILE, normalizeOrder, (items) => {
    const prev = items.find((p) => p.id === id);
    if (!prev) return { result: null };
    const now = new Date().toISOString();
    const next =
      action === "wake"
        ? wakeLogisticsOrder(prev, now)
        : action === "other_company"
          ? markLogisticsOrderOtherCompany(prev, now)
          : archiveLogisticsOrder(prev, action === "archive" ? "archived" : action, now);
    return { result: next, items: items.map((p) => (p.id === id ? next : p)) };
  });
}

export async function countActiveLogisticsOrders(): Promise<number> {
  const orders = await listLogisticsOrders();
  return orders.filter(isLogisticsOrderActive).length;
}

/**
 * Pēc Auto1 Transport Invoice PDF augšupielādes mēģina nolasīt kopsummu un ielikt
 * "Pašizmaksas transports" laukā - tikai, ja lauks vēl tukšs vai iepriekš bija auto-aizpildīts
 * (lietotāja ar roku ievadītu vērtību nekad nepārraksta).
 */
export async function applyTransportInvoiceAutofill(orderId: string, bytes: Buffer, fileName: string): Promise<LogisticsOrder | null> {
  const order = await getLogisticsOrder(orderId);
  if (!order || !shouldAutofillTransportCost(order)) return null;
  const arrayBuffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const result = await parseTransportInvoicePdf(arrayBuffer, fileName);
  if (!result.ok) return null;
  return upsertLogisticsOrder({ id: orderId, transportCostEur: result.amountEur, transportCostAuto: true });
}

export async function listPreviousLogisticsPoints(nowMs = Date.now()): Promise<LogisticsPreviousPointRow[]> {
  const [orders, points] = await Promise.all([listLogisticsOrders(), listLogisticsPoints()]);
  return previousLogisticsPoints({ orders, points, nowMs });
}

async function ensureAuctionSources(r: Exclude<ResolvedStorage, { kind: "disabled" }>): Promise<void> {
  const raw = await readJson(r, SOURCES_FILE);
  const existing = isObj(raw) && Array.isArray(raw.items)
    ? raw.items.map((row) => normalizeLogisticsAuctionSource(row)).filter((p): p is LogisticsAuctionSource => p !== null)
    : [];
  const merged = mergeLogisticsAuctionSources(existing);
  if (existing.length === merged.length && existing.every((row, i) => row.id === merged[i]?.id)) return;
  await writeJson(r, SOURCES_FILE, { version: 1, items: merged });
}

export async function listLogisticsAuctionSources(): Promise<LogisticsAuctionSource[]> {
  const r = resolveStorage();
  if (r.kind === "disabled") return [];
  await ensureAuctionSources(r);
  const raw = await readJson(r, SOURCES_FILE);
  const items = isObj(raw) && Array.isArray(raw.items) ? raw.items : [];
  return mergeLogisticsAuctionSources(
    items.map((row) => normalizeLogisticsAuctionSource(row)).filter((p): p is LogisticsAuctionSource => p !== null),
  );
}

export async function writeLogisticsAuctionSources(items: LogisticsAuctionSource[]): Promise<void> {
  const r = resolveStorage();
  if (r.kind === "disabled") throw new Error("store_disabled");
  await writeJson(r, SOURCES_FILE, { version: 1, items });
}

export async function upsertLogisticsAuctionSource(
  patch: Partial<LogisticsAuctionSource> & Pick<LogisticsAuctionSource, "name">,
): Promise<LogisticsAuctionSource> {
  const items = await listLogisticsAuctionSources();
  const now = new Date().toISOString();
  const id = patch.id?.trim() || "";
  const prev = id ? items.find((p) => p.id === id) : items.find((p) => p.name.trim().toLowerCase() === patch.name.trim().toLowerCase());
  const next = normalizeLogisticsAuctionSource(
    {
      ...(prev ?? {}),
      ...patch,
      id: prev?.id || id,
      builtin: patch.builtin ?? prev?.builtin ?? false,
      createdAt: prev?.createdAt ?? now,
      updatedAt: now,
      enabled: patch.enabled ?? prev?.enabled ?? true,
    },
    now,
  );
  if (!next) throw new Error("invalid_source");
  const out = prev ? items.map((p) => (p.id === prev.id ? next : p)) : [...items, next];
  await writeLogisticsAuctionSources(out);
  return next;
}

export async function setLogisticsAuctionSourceEnabled(id: string, enabled: boolean): Promise<LogisticsAuctionSource | null> {
  const items = await listLogisticsAuctionSources();
  const prev = items.find((p) => p.id === id);
  if (!prev) return null;
  const next = { ...prev, enabled, updatedAt: new Date().toISOString() };
  await writeLogisticsAuctionSources(items.map((p) => (p.id === id ? next : p)));
  return next;
}

export async function removeLogisticsAuctionSource(id: string): Promise<boolean> {
  const items = await listLogisticsAuctionSources();
  const prev = items.find((p) => p.id === id);
  if (!prev || prev.builtin) return false;
  await writeLogisticsAuctionSources(items.filter((p) => p.id !== id));
  return true;
}

export async function readGeocodeCache(): Promise<Record<string, LogisticsGeocodeCacheEntry>> {
  const r = resolveStorage();
  if (r.kind === "disabled") return {};
  const raw = await readJson(r, GEOCODE_FILE);
  if (!isObj(raw) || !isObj(raw.entries)) return {};
  const out: Record<string, LogisticsGeocodeCacheEntry> = {};
  for (const [k, v] of Object.entries(raw.entries)) {
    if (!isObj(v)) continue;
    const lat = numOrNull(v.lat);
    const lng = numOrNull(v.lng);
    if (lat == null || lng == null) continue;
    out[k] = {
      query: str(v.query, 240) || k,
      lat,
      lng,
      formatted: str(v.formatted, 240),
      precision:
        v.precision === "rooftop" || v.precision === "street" || v.precision === "city" || v.precision === "region"
          ? v.precision
          : "unknown",
      status: v.status === "ok" || v.status === "neprecizs" || v.status === "manuali" ? v.status : "ok",
      cachedAt: str(v.cachedAt, 40),
    };
  }
  return out;
}

export async function writeGeocodeCacheEntry(key: string, entry: LogisticsGeocodeCacheEntry): Promise<void> {
  const r = resolveStorage();
  if (r.kind === "disabled") return;
  const prev = await readGeocodeCache();
  prev[key] = entry;
  await writeJson(r, GEOCODE_FILE, { version: 1, entries: prev });
}

function usageFile(month: string): string {
  return `${USAGE_FILE_PREFIX}${month}.json`;
}

export async function readLogisticsMapsUsage(month = logisticsMapsMonthKey()): Promise<LogisticsMapsUsageMonth> {
  const r = resolveStorage();
  const empty = emptyLogisticsMapsUsageMonth(month);
  if (r.kind === "disabled") return empty;
  const raw = await readJson(r, usageFile(month));
  if (!isObj(raw) || raw.version !== 1) return empty;
  const days: LogisticsMapsUsageMonth["days"] = {};
  if (isObj(raw.days)) {
    for (const [k, v] of Object.entries(raw.days)) {
      if (!isObj(v)) continue;
      days[k] = {
        ...emptyLogisticsMapsDayUsage(),
        mapsJs: typeof v.mapsJs === "number" ? v.mapsJs : 0,
        geocoding: typeof v.geocoding === "number" ? v.geocoding : 0,
        geocodePlace: typeof v.geocodePlace === "number" ? v.geocodePlace : 0,
        searchDestinations: typeof v.searchDestinations === "number" ? v.searchDestinations : 0,
        directions: typeof v.directions === "number" ? v.directions : 0,
        autocomplete: typeof v.autocomplete === "number" ? v.autocomplete : 0,
      };
    }
  }
  return {
    version: 1,
    month,
    mapsJs: typeof raw.mapsJs === "number" ? raw.mapsJs : 0,
    geocoding: typeof raw.geocoding === "number" ? raw.geocoding : 0,
    geocodePlace: typeof raw.geocodePlace === "number" ? raw.geocodePlace : 0,
    searchDestinations: typeof raw.searchDestinations === "number" ? raw.searchDestinations : 0,
    directions: typeof raw.directions === "number" ? raw.directions : 0,
    autocomplete: typeof raw.autocomplete === "number" ? raw.autocomplete : 0,
    days,
  };
}

export async function consumeLogisticsMapsQuota(
  api: LogisticsMapsApi,
  at = new Date(),
): Promise<{ ok: true; usage: LogisticsMapsUsageMonth } | { ok: false; notice: string; usage: LogisticsMapsUsageMonth }> {
  const month = logisticsMapsMonthKey(at);
  return withQuotaLock(`maps-${month}`, async () => {
    const usage = await readLogisticsMapsUsage(month);
    const decision = decideLogisticsMapsQuota({ usage, api, at });
    if (!decision.allowed) {
      return { ok: false as const, notice: decision.notice, usage };
    }
    const next = incrementLogisticsMapsUsage(usage, api, at);
    const r = resolveStorage();
    if (r.kind !== "disabled") await writeJson(r, usageFile(month), next);
    return { ok: true as const, usage: next };
  });
}

export function googleMapsBrowserKey(): string {
  return (
    process.env.GOOGLE_MAPS_API_KEY?.trim() ||
    process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY?.trim() ||
    ""
  );
}

export function googleMapsServerKey(): string {
  return process.env.GOOGLE_MAPS_SERVER_KEY?.trim() || process.env.GOOGLE_MAPS_GEOCODING_API_KEY?.trim() || googleMapsBrowserKey();
}

export async function readLogisticsJsonFile(filename: string): Promise<unknown | null> {
  const r = resolveStorage();
  if (r.kind === "disabled") return null;
  return readJson(r, filename);
}

export async function writeLogisticsJsonFile(filename: string, body: unknown): Promise<void> {
  const r = resolveStorage();
  if (r.kind === "disabled") throw new Error("store_disabled");
  await writeJson(r, filename, body);
}

/**
 * Lasīt-pārbaudīt-rakstīt (compare-and-swap) vienam JSON failam: Blob ar `ifMatch`, mapē ar satura hash.
 * Lasīšanas kļūda tiek izmesta (nevis uzskatīta par tukšu), lai paralēli ievadīti dati netiktu pārrakstīti.
 * `mutate` atgriež `next: undefined`, ja nekas nav jāraksta.
 */
export async function mutateLogisticsJsonFile<R>(
  filename: string,
  mutate: (current: unknown | null) => { next?: unknown; result: R } | Promise<{ next?: unknown; result: R }>,
  maxAttempts = 8,
): Promise<R> {
  const r = resolveStorage();
  if (r.kind === "disabled") throw new Error("store_disabled");
  const hash = (t: string) => createHash("sha256").update(t).digest("hex");
  const parse = (text: string): unknown => {
    try {
      return JSON.parse(text) as unknown;
    } catch (err) {
      throw new BlobReadFailedError(err instanceof Error ? err.message : "json_parse_failed");
    }
  };
  const fp = r.kind === "fs" ? path.join(r.dir, filename) : "";
  const readFsText = async (): Promise<string | null> => {
    try {
      return await fs.readFile(fp, "utf8");
    } catch (err) {
      if (isNodeNotFoundError(err)) return null;
      throw err;
    }
  };
  return compareAndSwap<unknown, R>({
    read: async () => {
      if (r.kind === "blob") {
        const snap = await readPrivateBlobText({ pathname: `${r.prefix}${filename}`, token: r.token });
        if (snap.state === "missing") return { value: null, etag: null };
        return { value: parse(snap.text), etag: snap.etag };
      }
      const text = await readFsText();
      return text == null ? { value: null, etag: null } : { value: parse(text), etag: hash(text) };
    },
    write: async (next, etag) => {
      const text = JSON.stringify(next, null, 2);
      if (r.kind === "blob") {
        await putBlobBodyIfMatch({
          pathname: `${r.prefix}${filename}`,
          body: text,
          token: r.token,
          etag,
          seen: etag != null,
          contentType: "application/json; charset=utf-8",
        });
        return;
      }
      // Lokālā mape: pārbaude + pārsaukšana zem procesa slēdzenes (vairāku procesu gadījums nav vajadzīgs).
      const prev = fsWriteLocks.get(fp) ?? Promise.resolve();
      const run = prev.catch(() => undefined).then(async () => {
        const current = await readFsText();
        if ((current == null ? null : hash(current)) !== etag) throw new ConditionalWriteConflict();
        await fs.mkdir(path.dirname(fp), { recursive: true });
        const tmp = `${fp}.${process.pid}.${randomUUID()}.tmp`;
        await fs.writeFile(tmp, text, "utf8");
        await fs.rename(tmp, fp);
      });
      fsWriteLocks.set(fp, run);
      await run;
    },
    update: async (current) => {
      const d = await mutate(current);
      return d.next === undefined ? { result: d.result } : { next: d.next, result: d.result };
    },
    maxAttempts,
  });
}

export async function putLogisticsBinaryFile(
  relPath: string,
  bytes: Buffer,
  contentType: string,
): Promise<{ pathname: string }> {
  const r = resolveStorage();
  if (r.kind === "disabled") throw new Error("store_disabled");
  const safe = relPath.replace(/^\/+/, "").replace(/\.\./g, "");
  if (r.kind === "blob") {
    const pathname = `${r.prefix}${safe}`;
    await put(pathname, bytes, {
      access: "private",
      token: r.token,
      contentType,
      addRandomSuffix: false,
      allowOverwrite: true,
    });
    return { pathname: safe };
  }
  const fp = path.join(r.dir, safe);
  await fs.mkdir(path.dirname(fp), { recursive: true });
  await fs.writeFile(fp, bytes);
  return { pathname: safe };
}

export async function getLogisticsBinaryFile(relPath: string): Promise<{ bytes: Buffer; contentType: string } | null> {
  const r = resolveStorage();
  if (r.kind === "disabled") return null;
  const safe = relPath.replace(/^\/+/, "").replace(/\.\./g, "");
  if (r.kind === "blob") {
    try {
      const got = await get(`${r.prefix}${safe}`, { access: "private", token: r.token, useCache: false });
      if (!got?.stream || got.statusCode !== 200) return null;
      const bytes = Buffer.from(await new Response(got.stream).arrayBuffer());
      return { bytes, contentType: got.blob.contentType || "application/octet-stream" };
    } catch {
      return null;
    }
  }
  try {
    const bytes = await fs.readFile(path.join(r.dir, safe));
    return { bytes, contentType: "application/octet-stream" };
  } catch {
    return null;
  }
}
