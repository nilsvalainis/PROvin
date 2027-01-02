/**
 * Hetzner pārlūka releja klients (relay/provin-listings). Tīrs modulis ar injicējamu fetch, lai testi strādā bez tīkla.
 *
 * Releja atbilde: { ok, status: ok|login_required|blocked|error, note, items[], raw?, pagesFetched, pageCount, elapsedMs }.
 * `items[]` ir releja v2 formāts (bez id / orderId); šeit to pārveido par IrissFetchedVehicle.
 * Autobid caur releju: items tukšs, raw.nuxtPages[] parsē ar `parseAutobidNuxtJson`.
 */

import { parseAutobidNuxtJson } from "@/lib/iriss-listings-autobid";
import { sanitizeAutobidNuxtPages } from "@/lib/iriss-listings-autobid-sanitize";
import { ecarstradeHasAnyPrice, mergeEcarstradeHtmlPrices, parseEcarstradeSearchHtml, type EcarstradeVehicle } from "@/lib/iriss-listings-ecarstrade";
import { parseEngineCc, parseEngineClassLiters } from "@/lib/iriss-listings-engine-cc";
import { fillListingPowerKwField } from "@/lib/iriss-listings-exclude-rules";
import { resolveListingDetailUrl } from "@/lib/iriss-listings-detail-url";
import { applyAuto1VinHints } from "@/lib/iriss-listings-auto1-vin";
import { pickListingBodyType, pickListingColor, pickListingDoorCount, pickListingVin } from "@/lib/iriss-listings-extract";
import { formatFetchError } from "@/lib/iriss-listings-fetch-error";
import { listingYearDigits } from "@/lib/iriss-listings-list-view";
import { fillOpenlaneFuelTransmission } from "@/lib/iriss-listings-openlane-spec";
import type { IrissFetchedVehicle } from "@/lib/iriss-listings-reconcile";
import { irissListingVehicleId } from "@/lib/iriss-listings-sources";
import type { IrissListingPlatform, IrissListingSourceStatus } from "@/lib/iriss-listings-types";

export type IrissRelayPlatform = "openlane" | "auto1" | "autobid" | "ecarstrade";

export type IrissRelayConfig = {
  baseUrl: string;
  token: string;
  timeoutMs: number;
};

export type IrissRelayFetchResult = {
  status: IrissListingSourceStatus;
  note: string;
  vehicles: IrissFetchedVehicle[];
  rawPages: string[];
  pagesFetched: number;
  pageCount: number;
  elapsedMs: number;
};

export type IrissRelaySessionState = "ok" | "login_required" | "unknown";

export type IrissRelayHealth = {
  reachable: boolean;
  note: string;
  checkedAt: string;
  platforms: Partial<Record<IrissRelayPlatform, { session: IrissRelaySessionState; sessionCheckedAt: string; lastFetchAt: string; lastFetchStatus: string; lastError: string }>>;
  manualLogin: { platform: IrissRelayPlatform; startedAt: string; vncReady: boolean } | null;
};

export type IrissRelayLoginStart = {
  ok: boolean;
  platform: IrissRelayPlatform | "";
  vncToken: string;
  vncUrl: string;
  vncPath: string;
  vncReady: boolean;
  vncError: string;
  minutes: number;
  startedAt: string;
  reused: boolean;
  note: string;
};

export type IrissRelayLoginClose = {
  ok: boolean;
  platform: IrissRelayPlatform | "";
  loggedIn: boolean;
  session: IrissRelaySessionState | "unknown";
  why: string;
  note: string;
};

export type IrissRelaySessionCheck = {
  ok: boolean;
  status: IrissListingSourceStatus;
  note: string;
};

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

type Rec = Record<string, unknown>;
const isObj = (v: unknown): v is Rec => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === "string" ? v.trim() : typeof v === "number" && Number.isFinite(v) ? String(v) : "");
const numOrNull = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** Vercel platformas nosaukums "openline" (vēsturisks) -> releja "openlane". */
export function relayPlatformFor(platform: IrissListingPlatform): IrissRelayPlatform {
  if (platform === "openline") return "openlane";
  if (platform === "auto1" || platform === "autobid" || platform === "ecarstrade") return platform;
  return "autobid";
}

export function listingPlatformFromRelay(platform: IrissRelayPlatform): IrissListingPlatform {
  return platform === "openlane" ? "openline" : platform;
}

export function readIrissRelayConfig(env: Record<string, string | undefined> = process.env): IrissRelayConfig | null {
  const baseUrl = (env.IRISS_LISTINGS_RELAY_URL ?? "").trim().replace(/\/+$/, "");
  const token = (env.IRISS_LISTINGS_RELAY_TOKEN ?? "").trim();
  if (!baseUrl || !token) return null;
  const t = Number.parseInt(env.IRISS_LISTINGS_RELAY_TIMEOUT_MS ?? "", 10);
  return { baseUrl, token, timeoutMs: Number.isFinite(t) ? Math.min(290_000, Math.max(10_000, t)) : 180_000 };
}

export function mapRelayStatus(status: unknown): IrissListingSourceStatus {
  switch (str(status)) {
    case "ok":
      return "ok";
    case "login_required":
      return "login_required";
    case "blocked":
      return "blocked_by_waf";
    default:
      return "fetch_failed";
  }
}

/** Tilpums un Euro klase no releja items (eCarsTrade kartīte, Auto1/Openlane saraksts), ja relejs tos dod. */
function relayEngineFields(item: Record<string, unknown>) {
  const cc = parseEngineCc(item.engineCc);
  const liters = cc == null ? parseEngineClassLiters(item.engineClass) ?? null : null;
  const emission = str(item.emissionStandard);
  return {
    ...(cc != null ? { engineCc: cc, engineCcSource: str(item.engineCcSource) === "detail" ? ("detail" as const) : ("card" as const) } : {}),
    ...(liters != null ? { engineLiters: liters } : {}),
    ...(emission ? { emissionStandard: emission } : {}),
  };
}

export function mapRelayItem(item: unknown, platform: IrissListingPlatform, orderId: string, orderBrandModel: string): IrissFetchedVehicle | null {
  if (!isObj(item)) return null;
  const externalId = str(item.externalId);
  if (!externalId) return null;
  const firstRegistration = str(item.firstRegistration);
  const year = str(item.year) || listingYearDigits({ year: "", firstRegistration });
  const stockNumber = str(item.stockNumber);
  const auctionId = str(item.auctionId);
  const title = str(item.title);
  let fuel = str(item.fuel);
  let transmission = str(item.transmission);
  if (platform === "openline") {
    const filled = fillOpenlaneFuelTransmission({ fuel, transmission, title, raw: item });
    fuel = filled.fuel;
    transmission = filled.transmission;
  }
  const vin = pickListingVin(item);
  return {
    id: irissListingVehicleId(platform, externalId),
    platform,
    externalId,
    detailUrl: resolveListingDetailUrl({
      platform,
      detailUrl: str(item.detailUrl),
      stockNumber,
      auctionId,
      externalId,
    }),
    orderId,
    orderBrandModel,
    title,
    manufacturer: str(item.manufacturer),
    year,
    firstRegistration,
    mileageKm: numOrNull(item.mileageKm),
    fuel,
    transmission,
    powerKw: fillListingPowerKwField({ powerKw: str(item.powerKw), title, engineText: str(item.engine) }),
    location: str(item.location),
    countryCode: str(item.countryCode),
    sourceCountry: str(item.sourceCountry) || undefined,
    owningCountry: str(item.owningCountry) || undefined,
    imageUrl: str(item.imageUrl),
    ...(str(item.thumbUrl) || str(item.thumbnailUrl) || str(item.imageThumbUrl)
      ? { thumbUrl: str(item.thumbUrl) || str(item.thumbnailUrl) || str(item.imageThumbUrl) }
      : {}),
    imageUrls: Array.isArray(item.imageUrls) ? item.imageUrls.map(str).filter(Boolean).slice(0, 40) : undefined,
    documentImageUrls: Array.isArray(item.documentImageUrls)
      ? item.documentImageUrls.map(str).filter(Boolean).slice(0, 20)
      : undefined,
    vin: vin || undefined,
    vinSource: str(item.vinSource) === "ocr_photo" ? "ocr_photo" : vin ? "source" : undefined,
    color: pickListingColor(item) || str(item.color) || undefined,
    bodyType: pickListingBodyType(item) || str(item.bodyType) || undefined,
    doorCount: pickListingDoorCount(item) || str(item.doorCount) || undefined,
    ...relayEngineFields(item),
    isMargin: typeof item.isMargin === "boolean" ? item.isMargin : null,
    salesVatType: numOrNull(item.salesVatType),
    taxDeduction: typeof item.taxDeduction === "boolean" ? item.taxDeduction : null,
    vatRate: numOrNull(item.vatRate),
    bidCount: numOrNull(item.bidCount),
    auctionType: str(item.auctionType),
    damageRaw: str(item.damageRaw),
    stockNumber,
    currency: str(item.currency) || "EUR",
    priceStart: numOrNull(item.priceStart),
    priceMinimal: numOrNull(item.priceMinimal),
    priceCurrent: numOrNull(item.priceCurrent),
    priceBuyNow: numOrNull(item.priceBuyNow),
    priceEstimate: numOrNull(item.priceEstimate),
    priceTotal: numOrNull(item.priceTotal),
    vatNote: str(item.vatNote),
    auctionId,
    auctionStartAt: str(item.auctionStartAt),
    auctionEndAt: str(item.auctionEndAt),
    auctionStage: str(item.auctionStage),
  };
}

function mapEcarstradeRelayVehicle(v: EcarstradeVehicle, orderId: string, orderBrandModel: string): IrissFetchedVehicle {
  return {
    id: irissListingVehicleId("ecarstrade", v.externalId),
    platform: "ecarstrade",
    externalId: v.externalId,
    detailUrl: v.detailUrl,
    orderId,
    orderBrandModel,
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
    color: v.color || undefined,
    bodyType: v.bodyType || undefined,
    ...(v.engineCc != null ? { engineCc: v.engineCc, engineCcSource: "card" as const } : {}),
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
  };
}

/**
 * Tas pats auto vairākās lapās: paturam kartīti ar cenu. Visas lapas HTML cenai nederīgs
 * (tajā ir citu auto PIRKT pogas).
 */
function pickEcarstradeCard(prev: EcarstradeVehicle | undefined, next: EcarstradeVehicle): EcarstradeVehicle {
  if (!prev) return next;
  return !ecarstradeHasAnyPrice(prev) && ecarstradeHasAnyPrice(next) ? next : prev;
}

function ecarstradeVehiclesFromRelayHtml(
  raw: Rec,
  orderId: string,
  orderBrandModel: string,
): { vehicles: IrissFetchedVehicle[]; rawPages: string[]; searchPageCount: number } {
  const byId = new Map<string, EcarstradeVehicle>();
  const rawPages: string[] = [];
  const searchPages = Array.isArray(raw.searchPages) ? raw.searchPages : [];
  for (const html of searchPages) {
    if (typeof html !== "string" || !html.trim()) continue;
    rawPages.push(html.slice(0, 1_500_000));
    for (const v of parseEcarstradeSearchHtml(html)) byId.set(v.externalId, pickEcarstradeCard(byId.get(v.externalId), v));
  }
  const detailPages = Array.isArray(raw.detailPages) ? raw.detailPages : [];
  for (const row of detailPages) {
    if (!isObj(row) || typeof row.html !== "string") continue;
    const html = row.html;
    rawPages.push(html.slice(0, 800_000));
    const id = str(row.id);
    const now = id ? byId.get(id) : undefined;
    if (now) {
      byId.set(now.externalId, mergeEcarstradeHtmlPrices(now, html));
      continue;
    }
    for (const v of parseEcarstradeSearchHtml(html)) byId.set(v.externalId, pickEcarstradeCard(byId.get(v.externalId), v));
  }
  return {
    vehicles: [...byId.values()].map((v) => mapEcarstradeRelayVehicle(v, orderId, orderBrandModel)),
    rawPages,
    searchPageCount: searchPages.length,
  };
}

export function mergeListingPricesFromRelay(
  base: IrissFetchedVehicle[],
  relayVehicles: IrissFetchedVehicle[],
): { vehicles: IrissFetchedVehicle[]; priced: number } {
  const byId = new Map(relayVehicles.map((v) => [v.externalId, v]));
  let priced = 0;
  const seen = new Set<string>();
  const vehicles = base.map((v) => {
    seen.add(v.externalId);
    const extra = byId.get(v.externalId);
    if (!extra) return v;
    const next = {
      ...v,
      // Kartītes HTML bez pirmās reģistrācijas (eCarsTrade) - gads no releja items[].
      year: v.year || extra.year,
      firstRegistration: v.firstRegistration || extra.firstRegistration,
      priceBuyNow: extra.priceBuyNow ?? v.priceBuyNow,
      priceCurrent: extra.priceCurrent ?? v.priceCurrent,
      priceStart: extra.priceStart ?? v.priceStart,
      priceEstimate: extra.priceEstimate ?? v.priceEstimate,
      priceTotal: extra.priceTotal ?? v.priceTotal,
    };
    const hadPrice = v.priceBuyNow != null || v.priceCurrent != null || v.priceEstimate != null;
    const hasPrice = next.priceBuyNow != null || next.priceCurrent != null || next.priceEstimate != null;
    if (!hadPrice && hasPrice) priced += 1;
    return next;
  });
  for (const extra of relayVehicles) {
    if (seen.has(extra.externalId)) continue;
    vehicles.push(extra);
    if (extra.priceBuyNow != null || extra.priceCurrent != null || extra.priceEstimate != null) priced += 1;
  }
  return { vehicles, priced };
}

/** Releja items[] (cenas) + HTML parse: tas pats id, cenas no items. */
export function unionListingVehiclesFromRelay(
  fromHtml: IrissFetchedVehicle[],
  fromItems: IrissFetchedVehicle[],
): IrissFetchedVehicle[] {
  return mergeListingPricesFromRelay(fromHtml, fromItems).vehicles;
}

function autobidVehiclesFromNuxt(nuxtPages: string[], orderId: string, orderBrandModel: string): { vehicles: IrissFetchedVehicle[]; parsedPages: number } {
  const byId = new Map<string, IrissFetchedVehicle>();
  let parsedPages = 0;
  for (const json of nuxtPages) {
    const page = parseAutobidNuxtJson(json);
    if (!page) continue;
    parsedPages += 1;
    for (const v of page.vehicles) {
      if (byId.has(v.externalId)) continue;
      byId.set(v.externalId, {
        id: irissListingVehicleId("autobid", v.externalId),
        platform: "autobid",
        externalId: v.externalId,
        detailUrl: v.detailUrl,
        orderId,
        orderBrandModel,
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
        ...(v.thumbUrl ? { thumbUrl: v.thumbUrl } : {}),
        imageUrls: v.imageUrls,
        vin: v.vin || undefined,
        color: v.color || undefined,
        bodyType: v.bodyType || undefined,
        doorCount: v.doorCount || undefined,
        ...(parseEngineClassLiters(v.engineClass) != null ? { engineLiters: parseEngineClassLiters(v.engineClass)! } : {}),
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
      });
    }
  }
  return { vehicles: [...byId.values()], parsedPages };
}

/** Releja JSON atbilde -> SourceFetch. Eksportēts testiem. */
export function mapRelayFetchResponse(
  body: unknown,
  src: { platform: IrissListingPlatform; orderId: string; orderBrandModel: string },
): IrissRelayFetchResult {
  if (!isObj(body)) {
    return { status: "fetch_failed", note: "Relejs atgrieza nederīgu JSON.", vehicles: [], rawPages: [], pagesFetched: 0, pageCount: 0, elapsedMs: 0 };
  }
  const status = mapRelayStatus(body.status);
  const elapsedMs = numOrNull(body.elapsedMs) ?? 0;
  const noteParts: string[] = [];
  const relayNote = str(body.note);
  if (relayNote) noteParts.push(relayNote);
  if (status !== "ok") {
    return { status, note: noteParts.join(" ") || "Relejs neatgrieza datus.", vehicles: [], rawPages: [], pagesFetched: 0, pageCount: 0, elapsedMs };
  }

  const raw = isObj(body.raw) ? body.raw : null;
  let vehicles: IrissFetchedVehicle[] = [];
  let rawPages: string[] = [];
  const pagesFetched = numOrNull(body.pagesFetched) ?? 0;
  const pageCount = numOrNull(body.pageCount) ?? 0;

  if (src.platform === "ecarstrade" && raw && raw.kind === "ecarstrade-html") {
    const parsed = ecarstradeVehiclesFromRelayHtml(raw, src.orderId, src.orderBrandModel);
    const fromItems = (Array.isArray(body.items) ? body.items : [])
      .map((it) => mapRelayItem(it, "ecarstrade", src.orderId, src.orderBrandModel))
      .filter((v): v is IrissFetchedVehicle => v !== null);
    vehicles = unionListingVehiclesFromRelay(parsed.vehicles, fromItems);
    rawPages = parsed.rawPages;
    if (parsed.searchPageCount > 0 && vehicles.length === 0) {
      if (!noteParts.some((n) => /kartīt|nedeva|bez login|neizdevās izvilkt/i.test(n))) {
        noteParts.push("Releja eCarsTrade HTML nedeva auto kartītes.");
      }
    }
  } else if (src.platform === "autobid" && raw && Array.isArray(raw.nuxtPages)) {
    const nuxtPages = sanitizeAutobidNuxtPages(raw.nuxtPages.filter((x): x is string => typeof x === "string" && x.length > 0));
    const parsed = autobidVehiclesFromNuxt(nuxtPages, src.orderId, src.orderBrandModel);
    vehicles = parsed.vehicles;
    rawPages = nuxtPages;
    if (nuxtPages.length > 0 && parsed.parsedPages === 0) {
      return { status: "parse_failed", note: "Releja Autobid __NUXT_DATA__ neizdevās parsēt.", vehicles: [], rawPages, pagesFetched, pageCount, elapsedMs };
    }
  } else {
    const items = Array.isArray(body.items) ? body.items : [];
    vehicles = items.map((it) => mapRelayItem(it, src.platform, src.orderId, src.orderBrandModel)).filter((v): v is IrissFetchedVehicle => v !== null);
    if (raw) {
      try {
        rawPages = [JSON.stringify(raw)];
      } catch {
        rawPages = [];
      }
    }
    if (src.platform === "auto1") {
      vehicles = applyAuto1VinHints(vehicles, raw ?? rawPages);
    }
  }
  if (vehicles.length === 0 && src.platform !== "ecarstrade" && !/0 auto/.test(noteParts.join(" "))) {
    noteParts.push("Meklējums šobrīd nedod rezultātus (0 auto).");
  }
  return { status: "ok", note: noteParts.join(" "), vehicles, rawPages, pagesFetched, pageCount, elapsedMs };
}

function httpFailure(status: number, bodyText: string): IrissRelayFetchResult {
  let note: string;
  if (status === 401 || status === 403) note = "Relejs noraidīja tokenu (IRISS_LISTINGS_RELAY_TOKEN).";
  else if (status === 429) note = "Releja dienas limits šai platformai ir sasniegts.";
  else if (status === 503) note = "Relejs aizņemts (rinda pilna); mēģini vēlāk.";
  else note = `Relejs atbildēja HTTP ${status}.`;
  let detail = "";
  try {
    const j = JSON.parse(bodyText) as unknown;
    if (isObj(j)) detail = str(j.error) || str(j.note);
  } catch {
    /* nav JSON */
  }
  return { status: "fetch_failed", note: detail ? `${note} ${detail}` : note, vehicles: [], rawPages: [], pagesFetched: 0, pageCount: 0, elapsedMs: 0 };
}

/** Relejs ok ar 0 auto (tukšs inventārs) - Vercel future_api vairs nesauc. */
export function shouldUseEcarstradeVercelFallback(rr: { status: IrissListingSourceStatus; vehicles: readonly unknown[] }): boolean {
  if (rr.vehicles.length > 0) return false;
  return rr.status !== "ok";
}

type StoredEtPriceRow = {
  platform: string;
  externalId?: string;
  priceBuyNow?: number | null;
  priceCurrent?: number | null;
  orderId?: string;
  orderIds?: readonly string[];
};

export function storedEcarstradeIdsNeedingPrice(
  vehicles: readonly StoredEtPriceRow[],
  orderIds: readonly string[],
): string[] {
  const orders = new Set(orderIds.filter(Boolean));
  const ids = new Set<string>();
  for (const v of vehicles) {
    if (v.platform !== "ecarstrade") continue;
    const owners = v.orderIds?.length ? v.orderIds : v.orderId ? [v.orderId] : [];
    if (orders.size && owners.length && !owners.some((id) => orders.has(id))) continue;
    if (v.priceBuyNow != null || v.priceCurrent != null) continue;
    const id = String(v.externalId ?? "").replace(/\D/g, "");
    if (id) ids.add(id);
  }
  return [...ids];
}

/** ET meklējumi ar saglabātiem auto bez cenas vispirms, lai pārlasīšana pārcenojotu vecās rindas. */
export function preferEcarstradeGroupsNeedingPrice<T extends { platform: string; orders: Array<{ orderId: string }> }>(
  groups: T[],
  vehicles: readonly StoredEtPriceRow[],
): T[] {
  const need: T[] = [];
  const rest: T[] = [];
  for (const g of groups) {
    const ids =
      g.platform === "ecarstrade"
        ? storedEcarstradeIdsNeedingPrice(vehicles, g.orders.map((o) => o.orderId))
        : [];
    if (ids.length) need.push(g);
    else rest.push(g);
  }
  return [...need, ...rest];
}

export async function fetchViaIrissRelay(
  cfg: IrissRelayConfig,
  src: { platform: IrissListingPlatform; sourceUrl: string; orderId: string; orderBrandModel: string },
  opts: { maxPages?: number; fetchImpl?: FetchLike; timeoutMs?: number; needPriceIds?: readonly string[] } = {},
): Promise<IrissRelayFetchResult> {
  const fetchImpl = opts.fetchImpl ?? fetch;
  const timeoutMs = Math.max(1_000, opts.timeoutMs ?? cfg.timeoutMs);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const needPriceIds = (opts.needPriceIds ?? []).map((id) => String(id).replace(/\D/g, "")).filter(Boolean).slice(0, 200);
  try {
    const res = await fetchImpl(`${cfg.baseUrl}/fetch`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${cfg.token}` },
      body: JSON.stringify({
        platform: relayPlatformFor(src.platform),
        sourceUrl: src.sourceUrl,
        orderId: src.orderId,
        maxPages: opts.maxPages,
        ...(needPriceIds.length ? { needPriceIds } : {}),
      }),
      signal: controller.signal,
      cache: "no-store",
    });
    const text = await res.text();
    if (!res.ok) return httpFailure(res.status, text);
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      return { status: "fetch_failed", note: "Relejs atgrieza nederīgu JSON.", vehicles: [], rawPages: [], pagesFetched: 0, pageCount: 0, elapsedMs: 0 };
    }
    return mapRelayFetchResponse(body, src);
  } catch (e) {
    const aborted = e instanceof Error && e.name === "AbortError";
    const note = aborted ? `Relejs neatbildēja ${Math.round(timeoutMs / 1000)} s laikā.` : `Releja savienojums neizdevās: ${formatFetchError(e, "fetch failed")}`;
    return { status: "fetch_failed", note, vehicles: [], rawPages: [], pagesFetched: 0, pageCount: 0, elapsedMs: 0 };
  } finally {
    clearTimeout(timer);
  }
}

function mapManualLogin(body: Rec): IrissRelayHealth["manualLogin"] {
  const raw = isObj(body.manualLogin) ? body.manualLogin : null;
  if (!raw) return null;
  const platform = str(raw.platform);
  if (platform !== "openlane" && platform !== "auto1" && platform !== "autobid" && platform !== "ecarstrade") return null;
  return { platform, startedAt: str(raw.startedAt), vncReady: raw.vncReady === true };
}

export function mapRelayHealth(body: unknown, checkedAt: string): IrissRelayHealth {
  if (!isObj(body) || !isObj(body.platforms)) {
    return { reachable: false, note: "Relejs atgrieza nederīgu health JSON.", checkedAt, platforms: {}, manualLogin: null };
  }
  const platforms: IrissRelayHealth["platforms"] = {};
  for (const p of ["openlane", "auto1", "autobid", "ecarstrade"] as const) {
    const s = body.platforms[p];
    if (!isObj(s)) continue;
    const session = str(s.session);
    platforms[p] = {
      session: session === "ok" || session === "login_required" ? session : "unknown",
      sessionCheckedAt: str(s.sessionCheckedAt),
      lastFetchAt: str(s.lastFetchAt),
      lastFetchStatus: str(s.lastFetchStatus),
      lastError: str(s.lastError),
    };
  }
  return { reachable: true, note: "", checkedAt, platforms, manualLogin: mapManualLogin(body) };
}

function vncTokenLooksValid(token: string): boolean {
  return /^[a-f0-9]{64}$/i.test(token);
}

/** noVNC skatītāja URL (tokens ceļā; Bearer tokens šeit nav). */
export function buildIrissRelayVncUrl(relayBaseUrl: string, vncToken: string): string {
  const base = relayBaseUrl.trim().replace(/\/+$/, "");
  const token = vncToken.trim().toLowerCase();
  if (!base || !vncTokenLooksValid(token)) return "";
  const path = `listings/vnc/${token}/`;
  return `${base}/vnc/${token}/vnc.html?autoconnect=true&reconnect=true&resize=scale&path=${encodeURIComponent(path)}`;
}

export function mapRelayLoginStart(body: unknown, relayBaseUrl: string): IrissRelayLoginStart {
  const empty: IrissRelayLoginStart = {
    ok: false,
    platform: "",
    vncToken: "",
    vncUrl: "",
    vncPath: "",
    vncReady: false,
    vncError: "",
    minutes: 0,
    startedAt: "",
    reused: false,
    note: "Relejs neatgrieza login atbildi.",
  };
  if (!isObj(body)) return empty;
  const platform = str(body.platform);
  const vncToken = str(body.vncToken).toLowerCase();
  const ok = body.ok === true && (platform === "openlane" || platform === "auto1" || platform === "autobid" || platform === "ecarstrade");
  const vncError = str(body.vncError) || str(body.error);
  return {
    ok,
    platform: ok ? platform : "",
    vncToken: vncTokenLooksValid(vncToken) ? vncToken : "",
    vncUrl: buildIrissRelayVncUrl(relayBaseUrl, vncToken),
    vncPath: str(body.vncPath),
    vncReady: body.vncReady === true,
    vncError,
    minutes: numOrNull(body.minutes) ?? 0,
    startedAt: str(body.startedAt),
    reused: body.reused === true,
    note: vncError || (ok ? "" : str(body.error) || empty.note),
  };
}

export function mapRelayLoginClose(body: unknown): IrissRelayLoginClose {
  if (!isObj(body)) return { ok: false, platform: "", loggedIn: false, session: "unknown", why: "", note: "Relejs neatgrieza close atbildi." };
  const platform = str(body.platform);
  const sessionRaw = str(body.session);
  return {
    ok: body.ok === true,
    platform: platform === "openlane" || platform === "auto1" || platform === "autobid" || platform === "ecarstrade" ? platform : "",
    loggedIn: body.loggedIn === true,
    session: sessionRaw === "ok" || sessionRaw === "login_required" ? sessionRaw : "unknown",
    why: str(body.why),
    note: str(body.note) || str(body.error),
  };
}

export function mapRelaySessionCheck(body: unknown): IrissRelaySessionCheck {
  if (!isObj(body)) return { ok: false, status: "fetch_failed", note: "Relejs neatgrieza sesijas pārbaudi." };
  return { ok: body.ok === true || str(body.status) === "ok", status: mapRelayStatus(body.status), note: str(body.note) || str(body.error) };
}

async function relayJson(
  cfg: IrissRelayConfig,
  path: string,
  body: Rec,
  opts: { fetchImpl?: FetchLike; timeoutMs?: number },
): Promise<{ status: number; body: unknown; note: string }> {
  const fetchImpl = opts.fetchImpl ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 45_000);
  try {
    const res = await fetchImpl(`${cfg.baseUrl}${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${cfg.token}` },
      body: JSON.stringify(body),
      signal: controller.signal,
      cache: "no-store",
    });
    const text = await res.text();
    let parsed: unknown = {};
    try {
      parsed = text ? JSON.parse(text) : {};
    } catch {
      return { status: res.status, body: {}, note: "Relejs atgrieza nederīgu JSON." };
    }
    const rec = isObj(parsed) ? parsed : {};
    return { status: res.status, body: parsed, note: str(rec.error) || str(rec.note) };
  } catch (e) {
    const aborted = e instanceof Error && e.name === "AbortError";
    return {
      status: 0,
      body: {},
      note: aborted ? `Relejs neatbildēja ${Math.round((opts.timeoutMs ?? 45_000) / 1000)} s laikā.` : `Releja savienojums neizdevās: ${formatFetchError(e, "fetch failed")}`,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function startIrissRelayLogin(
  cfg: IrissRelayConfig,
  platform: IrissRelayPlatform,
  opts: { fetchImpl?: FetchLike; timeoutMs?: number } = {},
): Promise<IrissRelayLoginStart> {
  const r = await relayJson(cfg, `/login/${platform}`, {}, { ...opts, timeoutMs: opts.timeoutMs ?? 45_000 });
  if (r.status === 0) return { ...mapRelayLoginStart({}, cfg.baseUrl), note: r.note };
  const mapped = mapRelayLoginStart(r.body, cfg.baseUrl);
  if (r.status >= 400 && !mapped.note) mapped.note = r.note || `Relejs atbildēja HTTP ${r.status}.`;
  if (r.status >= 400) mapped.ok = false;
  return mapped;
}

export async function closeIrissRelayLogin(
  cfg: IrissRelayConfig,
  platform: IrissRelayPlatform,
  opts: { fetchImpl?: FetchLike; timeoutMs?: number } = {},
): Promise<IrissRelayLoginClose> {
  const r = await relayJson(cfg, `/login/${platform}/close`, {}, { ...opts, timeoutMs: opts.timeoutMs ?? 90_000 });
  if (r.status === 0) return { ok: false, platform, loggedIn: false, session: "unknown", why: "", note: r.note };
  const mapped = mapRelayLoginClose(r.body);
  if (r.status >= 400) return { ...mapped, ok: false, note: mapped.note || r.note || `Relejs atbildēja HTTP ${r.status}.` };
  return mapped;
}

export async function checkIrissRelaySession(
  cfg: IrissRelayConfig,
  platform: IrissRelayPlatform,
  opts: { fetchImpl?: FetchLike; timeoutMs?: number } = {},
): Promise<IrissRelaySessionCheck> {
  const r = await relayJson(cfg, "/session/check", { platform }, { ...opts, timeoutMs: opts.timeoutMs ?? 90_000 });
  if (r.status === 0) return { ok: false, status: "fetch_failed", note: r.note };
  const mapped = mapRelaySessionCheck(r.body);
  if (r.status >= 400) return { ok: false, status: r.status === 503 ? "fetch_failed" : mapped.status, note: mapped.note || r.note || `Relejs atbildēja HTTP ${r.status}.` };
  return mapped;
}

export async function fetchIrissRelayHealth(cfg: IrissRelayConfig, opts: { fetchImpl?: FetchLike; timeoutMs?: number } = {}): Promise<IrissRelayHealth> {
  const fetchImpl = opts.fetchImpl ?? fetch;
  const checkedAt = new Date().toISOString();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 8_000);
  try {
    // Bez Bearer relejs atdod tikai { ok: true }; detaļām (sesijas, skaitītāji) vajag tokenu.
    const res = await fetchImpl(`${cfg.baseUrl}/health`, {
      method: "GET",
      headers: { authorization: `Bearer ${cfg.token}` },
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) return { reachable: false, note: `Releja health HTTP ${res.status}.`, checkedAt, platforms: {}, manualLogin: null };
    return mapRelayHealth(await res.json(), checkedAt);
  } catch (e) {
    const aborted = e instanceof Error && e.name === "AbortError";
    return { reachable: false, note: aborted ? "Relejs neatbild (health timeout)." : `Relejs nav sasniedzams: ${formatFetchError(e, "fetch failed")}`, checkedAt, platforms: {}, manualLogin: null };
  } finally {
    clearTimeout(timer);
  }
}
