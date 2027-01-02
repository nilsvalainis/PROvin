import "server-only";
import { createHash } from "node:crypto";
import { filledIrissListingLinks } from "@/lib/iriss-listing-link-lists";
import { isSingleVehicleListingUrl } from "@/lib/iriss-listings-ecarstrade-criteria";
import { cleanHttpUrl, detectIrissListingPlatform } from "@/lib/iriss-listings-platform";
import { enrichListingSearchUrl } from "@/lib/iriss-listings-search-filter";
import { listingUrlWithSearchPriceBounds } from "@/lib/iriss-listings-fresh-price";
import { irissOrderSearchBrandModel } from "@/lib/iriss-extra-models";
import { parseIrissCriteriaV1 } from "@/lib/iriss-criteria-types";
import { irissRadarSpecFromCriteria, type IrissRadarSpec } from "@/lib/iriss-radar-engine";
import { isIrissScanOrderId } from "@/lib/iriss-scan-listings";
import type { IrissOrderFit } from "@/lib/iriss-order-fit";
import { orderAuctionLinkPriceBounds, type MarketplaceOrderCriteria } from "@/lib/marketplace/query-from-order";
import { isIrissMarketplaceListingPlatform, type IrissListingPlatform } from "@/lib/iriss-listings-types";
import { isIrissPasutijumsSearchOn, type IrissPasutijumsListRow } from "@/lib/iriss-pasutijumi-types";

export type IrissListingSource = {
  id: string;
  orderId: string;
  orderBrandModel: string;
  /** Marka/modelis ar papildu modeļiem no «Komplektācijas»; piesaistes vārtiem. Nav = `orderBrandModel`. */
  matchBrandModel?: string;
  platform: IrissListingPlatform;
  sourceUrl: string;
  /** Radars ar kW sarakstu / tilpuma diapazonu: precīzā atlase pie mums (`lib/iriss-radar-engine.ts`). */
  radar?: IrissRadarSpec;
};

/** Tas pats meklējums neatkarīgi no parametru secības un beigu slīpsvītras. */
export function normalizeListingUrl(raw: string): string {
  try {
    const u = new URL(raw);
    u.hash = "";
    u.hostname = u.hostname.toLowerCase();
    if (u.pathname.length > 1) u.pathname = u.pathname.replace(/\/+$/, "");
    const pairs = [...u.searchParams.entries()].sort((a, b) => (a[0] === b[0] ? a[1].localeCompare(b[1]) : a[0].localeCompare(b[0])));
    u.search = "";
    for (const [k, v] of pairs) u.searchParams.append(k, v);
    return u.toString();
  } catch {
    return raw.trim();
  }
}

/** Nolasīšanas atslēga: bez `iriss_*` / start (ET post-filtri pēc fetch). */
export function listingFetchUrl(raw: string): string {
  try {
    const u = new URL(raw);
    u.hash = "";
    u.hostname = u.hostname.toLowerCase();
    if (u.pathname.length > 1) u.pathname = u.pathname.replace(/\/+$/, "");
    const pairs = [...u.searchParams.entries()]
      .filter(([k]) => !k.startsWith("iriss_") && k !== "start" && k !== "perpage" && k !== "page")
      .sort((a, b) => (a[0] === b[0] ? a[1].localeCompare(b[1]) : a[0].localeCompare(b[0])));
    u.search = "";
    for (const [k, v] of pairs) u.searchParams.append(k, v);
    return u.toString();
  } catch {
    return raw.trim();
  }
}

export type IrissListingSourceGroup = {
  key: string;
  platform: IrissListingPlatform;
  /** Pirmā pasūtījuma URL, ar ko faktiski lasām. */
  sourceUrl: string;
  orders: IrissListingSource[];
};

/** Viens unikāls meklēšanas URL = viena nolasīšana, rezultāts visiem pasūtījumiem grupā. */
export function groupIrissListingSources(sources: IrissListingSource[]): IrissListingSourceGroup[] {
  const map = new Map<string, IrissListingSourceGroup>();
  for (const src of sources) {
    const key = `${src.platform}|${listingFetchUrl(src.sourceUrl)}`;
    const hit = map.get(key);
    if (hit) {
      hit.orders.push(src);
      continue;
    }
    map.set(key, { key, platform: src.platform, sourceUrl: listingFetchUrl(src.sourceUrl), orders: [src] });
  }
  return [...map.values()];
}

export function irissListingSourceId(orderId: string, sourceUrl: string): string {
  return createHash("sha1").update(orderId).update("|").update(sourceUrl).digest("hex").slice(0, 20);
}

export function irissListingVehicleId(platform: IrissListingPlatform, externalId: string): string {
  return createHash("sha1").update(platform).update("|").update(externalId).digest("hex").slice(0, 20);
}

type SourceRow = Pick<IrissPasutijumsListRow, "id" | "brandModel" | "listStatus" | "deletedAt" | "searchOverride"> & {
  listingLinkAutobid?: unknown;
  listingLinkOpenline?: unknown;
  listingLinkAuto1?: unknown;
  listingLinkEcarstrade?: unknown;
  listingLinksOther?: unknown;
  /** Budžets / kritēriji: saites cenas robežas rēķina no jauna (glabātās saites cenas neņem). */
  totalBudget?: string;
  criteria?: MarketplaceOrderCriteria["criteria"];
  modelExtension?: string;
  fit?: IrissOrderFit;
};

function radarPriceTo(raw: unknown): number | null {
  const criteria = parseIrissCriteriaV1(raw);
  const f = criteria?.filters.find((x) => x.enabled) ?? criteria?.filters[0];
  const to = f?.budgetTo.value;
  return typeof to === "number" && Number.isFinite(to) && to > 0 ? to : null;
}

/**
 * Avoti tikai pasūtījumiem ar ieslēgtu meklēšanu (`isIrissPasutijumsSearchOn`: slēdzis, citādi statusa noklusējums). Ņem visas Autobid / Openlane / Auto1 / eCarsTrade
 * (un „Citi”, ja hosts ir izsole) saites. Identisks URL starp pasūtījumiem paliek viena nolasīšana.
 * mobile.de / AutoScout24 šeit neiekļaujam: maksas avoti tikai ar pogu Ielādēt.
 * Cenas parametrus saitē aizstāj ar svaigām robežām no budžeta (`orderAuctionLinkPriceBounds`).
 */
export function buildIrissListingSources(rows: SourceRow[]): IrissListingSource[] {
  const out: IrissListingSource[] = [];
  const seen = new Set<string>();
  const boundsCache = new Map<string, { from: number | null; to: number | null }>();
  const boundsFor = (row: SourceRow) => {
    const hit = boundsCache.get(row.id);
    if (hit) return hit;
    // Radara cena ir sludinājuma cena (Nils), nevis klienta budžets ar importa izmaksām.
    const bounds = isIrissScanOrderId(row.id)
      ? { from: null, to: radarPriceTo(row.criteria) }
      : orderAuctionLinkPriceBounds({ brandModel: row.brandModel, totalBudget: row.totalBudget ?? "", criteria: row.criteria ?? null });
    boundsCache.set(row.id, bounds);
    return bounds;
  };
  const push = (row: SourceRow, platform: IrissListingPlatform | null, raw: string) => {
    if (!platform || isIrissMarketplaceListingPlatform(platform)) return;
    const cleaned = cleanHttpUrl(raw);
    if (!cleaned) return;
    /** Openlane findcar?auctionId=... ir viena auto lapa un ingestā timeout. */
    if (isSingleVehicleListingUrl(cleaned)) return;
    const detected = detectIrissListingPlatform(cleaned);
    /** Saite nepareizajā laukā (piem. Autobid URL Openlane laukā): uzticamies hostam. */
    const effective = detected ?? platform;
    const brand = row.brandModel.trim();
    const matchBrand = row.fit?.brandModel || irissOrderSearchBrandModel(brand, row.modelExtension);
    const enriched = enrichListingSearchUrl(effective, cleaned, brand);
    const sourceUrl = listingUrlWithSearchPriceBounds(enriched, boundsFor(row));
    const key = `${row.id}|${sourceUrl}`;
    if (seen.has(key)) return;
    seen.add(key);
    const radar = isIrissScanOrderId(row.id) ? irissRadarSpecFromCriteria(row.criteria) : null;
    out.push({
      ...(radar ? { radar } : {}),
      id: irissListingSourceId(row.id, sourceUrl),
      orderId: row.id,
      orderBrandModel: brand,
      ...(matchBrand !== brand ? { matchBrandModel: matchBrand } : {}),
      platform: effective,
      sourceUrl,
    });
  };
  const pushAll = (row: SourceRow, platform: IrissListingPlatform, raw: unknown) => {
    for (const url of filledIrissListingLinks(raw)) push(row, platform, url);
  };
  for (const row of rows) {
    if (!isIrissPasutijumsSearchOn(row)) continue;
    pushAll(row, "autobid", row.listingLinkAutobid);
    pushAll(row, "openline", row.listingLinkOpenline);
    pushAll(row, "auto1", row.listingLinkAuto1);
    pushAll(row, "ecarstrade", row.listingLinkEcarstrade);
    for (const other of filledIrissListingLinks(row.listingLinksOther)) {
      const url = cleanHttpUrl(other);
      if (!url) continue;
      push(row, detectIrissListingPlatform(url), url);
    }
  }
  return out;
}
