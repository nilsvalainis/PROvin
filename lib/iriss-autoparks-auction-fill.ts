/**
 * Autoparks Pamatdatu/Tehnisko lauku un titulbildes plāns no izsoles avotiem (bez tīkla).
 * Avoti: Loģistikas pasūtījums, sludinājuma karte, izsoles detaļu lapa, OC PDF teksts, VIN atmiņa.
 */

import type { IrissAuctionDetailExtras } from "@/lib/iriss-auction-detail";
import { irissAuctionDetailToSeed, lvRegistrationDate, type IrissRelayAuctionDetail } from "@/lib/iriss-auction-detail";
import type { IrissAuctionLink } from "@/lib/iriss-auction-link";
import type { AutoparksCar } from "@/lib/iriss-autoparks";
import type { AutoparksCarV2 } from "@/lib/iriss-autoparks-v2";
import { normalizeInspectionUntil, v2CountInput, v2PlausibleTech, V2_COUNT_MAX } from "@/lib/iriss-autoparks-v2";
import {
  planBulkImportRow,
  type BulkImportCurrentValues,
  type BulkImportFieldKey,
  type BulkImportPlan,
} from "@/lib/iriss-autoparks-v2-bulk-import";
import { effectiveAutoparksCar } from "@/lib/iriss-autoparks-effective";
import type { IrissOrderRoomHit } from "@/lib/iriss-order-room";
import type { OrderConfirmationFields } from "@/lib/iriss-autoparks-order-confirmation-parse";
import type { IrissPdAuto1Blocks } from "@/lib/iriss-piedavajumi-auto1";
import type { LogisticsOrder } from "@/lib/iriss-logistics-types";
import type { VinMemoryField } from "@/lib/vin-memory";
import type { StockPhotoCandidate } from "@/lib/iriss-autoparks-v2-photo";
import { pickStockMainPhoto } from "@/lib/iriss-autoparks-v2-photo-pick";

export const AUCTION_FILL_SOURCE_ORDER = [
  "vin_memory",
  "logistics_order",
  "listing_card",
  "autobid_lot",
  "auction_detail",
  "order_confirmation_pdf",
] as const;
export type AuctionFillSourceKind = (typeof AUCTION_FILL_SOURCE_ORDER)[number];

/** `vin` tiek lietots slāņu saplākšanā; bulk importā nav atsevišķa atslēgas. */
export type AuctionFillMergeKey = BulkImportFieldKey | AuctionExtraFieldKey | "vin";
export type AuctionFillFieldRow = Partial<Record<AuctionFillMergeKey, string | number>>;

export const AUCTION_EXTRA_FIELD_KEYS = ["fuel", "gearbox", "engine", "tyreSize", "keysCount", "ownersCount", "inspectionUntil", "purchaseAuction"] as const;
export type AuctionExtraFieldKey = (typeof AUCTION_EXTRA_FIELD_KEYS)[number];

/** MM.GGGG / DD.MM.GGGG -> YYYY-MM-DD (v2 tech.firstRegDate). */
export function auctionFirstRegToIso(raw: string): string {
  const t = raw.trim();
  if (!t) return "";
  const m = t.match(/^(\d{1,2})\.(\d{1,2})\.((?:19|20)\d{2})$/);
  if (m) return `${m[3]}-${m[2]!.padStart(2, "0")}-${m[1]!.padStart(2, "0")}`;
  const m2 = t.match(/^(\d{1,2})\.((?:19|20)\d{2})$/);
  if (m2) return `${m2[2]}-${m2[1]!.padStart(2, "0")}-01`;
  const m3 = t.match(/^((?:19|20)\d{2})-(\d{2})-(\d{2})/);
  if (m3) return `${m3[1]}-${m3[2]}-${m3[3]}`;
  return "";
}

function parseDisplacementCm3(raw: string): number | null {
  const digits = raw.replace(/[^\d]/g, "");
  if (digits.length < 3) return null;
  return v2PlausibleTech("displacementCm3", Number(digits.slice(0, 5)));
}

function parsePowerKw(raw: string): number | null {
  const m = raw.match(/(\d{2,4})\s*kw/i);
  const n = m ? Number(m[1]) : Number(raw.replace(/[^\d]/g, ""));
  return v2PlausibleTech("powerKw", n);
}

export function auctionFillRowFromVinMemory(fields: readonly VinMemoryField[] | undefined): AuctionFillFieldRow {
  const out: AuctionFillFieldRow = {};
  if (!fields?.length) return out;
  const map = new Map(fields.map((f) => [f.key.toLowerCase(), f.value]));
  const pick = (...keys: string[]) => {
    for (const k of keys) {
      const v = map.get(k);
      if (v?.trim()) return v.trim();
    }
    return "";
  };
  const km = Number(pick("mileage", "mileagekm", "km", "odometer").replace(/[^\d]/g, ""));
  if (Number.isFinite(km) && km > 0) {
    const p = v2PlausibleTech("mileageKm", km);
    if (p != null) out.mileageKm = p;
  }
  const kw = parsePowerKw(pick("power", "powerkw", "kw"));
  if (kw != null) out.powerKw = kw;
  const cm3 = parseDisplacementCm3(pick("displacement", "engine", "capacity", "ccm"));
  if (cm3 != null) out.displacementCm3 = cm3;
  const firstReg = auctionFirstRegToIso(pick("firstregistration", "firstreg"));
  if (firstReg) out.firstRegDate = firstReg;
  const year = pick("year", "modelyear");
  if (/^(19|20)\d{2}$/.test(year)) out.year = year;
  const color = pick("color", "colour");
  if (color) out.color = color.slice(0, 40);
  const fuel = pick("fuel", "fueltype");
  if (fuel) out.fuel = fuel.slice(0, 40);
  const gearbox = pick("gearbox", "transmission");
  if (gearbox) out.gearbox = gearbox.slice(0, 40);
  return out;
}

export function auctionFillRowFromLogistics(order: Pick<LogisticsOrder, "make" | "model" | "vin" | "title" | "mileageKm" | "auction" | "listingParsed">): AuctionFillFieldRow {
  const out: AuctionFillFieldRow = {};
  if (order.make?.trim()) out.make = order.make.trim().slice(0, 60);
  if (order.model?.trim()) out.model = order.model.trim().slice(0, 80);
  if (order.vin?.trim()) out.vin = order.vin.trim().toUpperCase().slice(0, 32);
  const year = order.title.match(/\b(19|20)\d{2}\b/)?.[0];
  if (year) out.year = year;
  if (order.mileageKm != null) {
    const p = v2PlausibleTech("mileageKm", order.mileageKm);
    if (p != null) out.mileageKm = p;
  }
  const lp = order.listingParsed;
  if (lp) {
    if (!out.make && lp.make) out.make = lp.make.slice(0, 60);
    if (!out.model && lp.model) out.model = lp.model.slice(0, 80);
    if (!out.vin && lp.vin) out.vin = lp.vin.toUpperCase().slice(0, 32);
    if (out.mileageKm == null && lp.mileageKm != null) {
      const p = v2PlausibleTech("mileageKm", lp.mileageKm);
      if (p != null) out.mileageKm = p;
    }
  }
  if (order.auction?.trim()) out.purchaseAuction = order.auction.trim().slice(0, 40);
  return out;
}

export function auctionFillRowFromHit(hit: IrissOrderRoomHit, extras: IrissAuctionDetailExtras | null, auto1: IrissPdAuto1Blocks | null): AuctionFillFieldRow {
  const out: AuctionFillFieldRow = {};
  if (hit.vin) out.vin = hit.vin;
  const titleParts = hit.title.trim().split(/\s+/);
  if (titleParts[0]) out.make = titleParts[0]!.slice(0, 60);
  if (titleParts.length > 1) out.model = titleParts.slice(1).join(" ").slice(0, 80);
  if (hit.year) out.year = hit.year;
  const firstReg = auctionFirstRegToIso(hit.firstRegistration ? lvRegistrationDate(hit.firstRegistration) : "");
  if (firstReg) out.firstRegDate = firstReg;
  if (hit.mileageKm != null) {
    const p = v2PlausibleTech("mileageKm", hit.mileageKm);
    if (p != null) out.mileageKm = p;
  }
  if (hit.color) out.color = hit.color.slice(0, 40);
  if (hit.fuel) out.fuel = hit.fuel.slice(0, 40);
  if (hit.transmission) out.gearbox = hit.transmission.slice(0, 40);
  const kw = parsePowerKw(hit.powerKw || "");
  if (kw != null) out.powerKw = kw;
  const cm3 = parseDisplacementCm3(extras?.engineDisplacement ?? "");
  if (cm3 != null) out.displacementCm3 = cm3;
  const keys = v2CountInput(extras?.keyCount ?? "", V2_COUNT_MAX.keysCount);
  if (keys !== "invalid" && keys != null) out.keysCount = keys;
  const owners = extras?.technicalFacts?.match(/Īpašnieku skaits:\s*(\d+)/i)?.[1];
  if (owners) {
    const n = v2CountInput(owners, V2_COUNT_MAX.ownersCount);
    if (n !== "invalid" && n != null) out.ownersCount = n;
  }
  const insp = extras?.technicalFacts?.match(/TA derīga līdz:\s*([^.;]+)/i)?.[1]?.trim();
  if (insp) {
    const norm = normalizeInspectionUntil(insp);
    if (norm !== "invalid" && norm) out.inspectionUntil = norm;
  }
  if (auto1?.tech?.length) {
    for (const { label, value } of auto1.tech) {
      const n = label.toLowerCase();
      if (!out.tyreSize && /riep|tire|tyre/i.test(n) && value.trim()) out.tyreSize = value.trim().slice(0, 40);
      if (!out.engine && /tilpums|capacity|displacement/i.test(n) && value.trim()) {
        const cm = parseDisplacementCm3(value);
        if (cm != null && out.displacementCm3 == null) out.displacementCm3 = cm;
      }
    }
  }
  return out;
}

export function auctionFillRowFromOrderConfirmation(fields: OrderConfirmationFields): AuctionFillFieldRow {
  const out: AuctionFillFieldRow = {};
  if (fields.vin) out.vin = fields.vin;
  if (fields.make) out.make = fields.make;
  if (fields.model) out.model = fields.model;
  if (fields.year) out.year = fields.year;
  if (fields.firstRegDate) out.firstRegDate = fields.firstRegDate;
  if (fields.mileageKm != null) out.mileageKm = fields.mileageKm;
  if (fields.powerKw != null) out.powerKw = fields.powerKw;
  if (fields.displacementCm3 != null) out.displacementCm3 = fields.displacementCm3;
  if (fields.color) out.color = fields.color;
  if (fields.fuel) out.fuel = fields.fuel;
  if (fields.gearbox) out.gearbox = fields.gearbox;
  return out;
}

export function auctionFillRowFromDetail(detail: IrissRelayAuctionDetail, link: IrissAuctionLink, auto1: IrissPdAuto1Blocks | null = null): AuctionFillFieldRow {
  const { hit, extras } = irissAuctionDetailToSeed(detail, link);
  return auctionFillRowFromHit(hit, extras, auto1);
}

export type AuctionFillLayer = { kind: AuctionFillSourceKind; fields: AuctionFillFieldRow };

/** Zemākais indekss = zemākā prioritāte; pēdējais aizpilda tukšos laukus. */
export function mergeAuctionFillLayers(layers: readonly AuctionFillLayer[]): { merged: AuctionFillFieldRow; byField: Partial<Record<string, AuctionFillSourceKind>> } {
  const merged: AuctionFillFieldRow = {};
  const byField: Partial<Record<string, AuctionFillSourceKind>> = {};
  const ordered = [...layers].sort((a, b) => AUCTION_FILL_SOURCE_ORDER.indexOf(a.kind) - AUCTION_FILL_SOURCE_ORDER.indexOf(b.kind));
  for (const layer of ordered) {
    for (const [k, v] of Object.entries(layer.fields) as Array<[keyof AuctionFillFieldRow, string | number]>) {
      if (v == null || v === "") continue;
      merged[k] = v;
      byField[String(k)] = layer.kind;
    }
  }
  return { merged, byField };
}

export function bulkImportCurrentFromCar(car: AutoparksCar, v2: AutoparksCarV2): BulkImportCurrentValues {
  const eff = effectiveAutoparksCar(car, v2);
  return {
    mileageKm: v2.tech.mileageKm ?? eff.mileageKm,
    firstRegDate: v2.tech.firstRegDate,
    displacementCm3: v2.tech.displacementCm3,
    powerKw: v2.tech.powerKw,
    tyreSize: v2.tech.tyreSize,
    make: v2.fields.make || eff.make,
    model: v2.fields.model || eff.model,
    plate: v2.fields.plate || eff.plate,
    year: v2.fields.year || eff.year,
    color: v2.fields.color || eff.color,
  };
}

export type AuctionExtraPlan = Partial<Record<AuctionExtraFieldKey, { value: string | number; source: AuctionFillSourceKind }>>;

export function planAuctionExtraFields(v2: AutoparksCarV2, merged: AuctionFillFieldRow, byField: Partial<Record<string, AuctionFillSourceKind>>): AuctionExtraPlan {
  const out: AuctionExtraPlan = {};
  const put = (key: AuctionExtraFieldKey, value: string | number | undefined | null) => {
    if (value == null || value === "") return;
    const cur =
      key === "fuel"
        ? v2.tech.fuel
        : key === "gearbox"
          ? v2.tech.gearbox
          : key === "engine"
            ? v2.tech.engine
            : key === "tyreSize"
              ? v2.tech.tyreSize
              : key === "keysCount"
                ? v2.tech.keysCount
                : key === "ownersCount"
                  ? v2.tech.ownersCount
                  : key === "inspectionUntil"
                    ? v2.tech.inspectionUntil
                    : key === "purchaseAuction"
                      ? v2.purchase.auction
                      : "";
    if (cur != null && cur !== "") return;
    const src = byField[key] ?? byField.purchaseAuction ?? "auction_detail";
    out[key] = { value, source: src };
  };
  put("fuel", merged.fuel);
  put("gearbox", merged.gearbox);
  if (merged.displacementCm3 != null) put("engine", String(merged.displacementCm3));
  put("tyreSize", merged.tyreSize);
  if (merged.keysCount != null) put("keysCount", merged.keysCount);
  if (merged.ownersCount != null) put("ownersCount", merged.ownersCount);
  put("inspectionUntil", merged.inspectionUntil);
  put("purchaseAuction", merged.purchaseAuction);
  return out;
}

export type AutoparksAuctionFillPlan = {
  carId: string;
  bulk: BulkImportPlan;
  bulkFieldSources: Partial<Record<BulkImportFieldKey, AuctionFillSourceKind>>;
  vin?: { value: string; source: AuctionFillSourceKind };
  extras: AuctionExtraPlan;
  titlePhoto:
    | { action: "skip"; reason: string }
    | { action: "set"; dropboxId: string; label: string; source: "stock_bildes-izsole" | "stock_other" };
};

export function planAutoparksAuctionFill(
  car: AutoparksCar,
  v2: AutoparksCarV2,
  layers: readonly AuctionFillLayer[],
  titleCandidate: StockPhotoCandidate | null,
): AutoparksAuctionFillPlan {
  const { merged, byField } = mergeAuctionFillLayers(layers);
  const bulkFields: Record<string, unknown> = { ...merged };
  delete bulkFields.fuel;
  delete bulkFields.gearbox;
  delete bulkFields.engine;
  delete bulkFields.tyreSize;
  delete bulkFields.keysCount;
  delete bulkFields.ownersCount;
  delete bulkFields.inspectionUntil;
  delete bulkFields.purchaseAuction;
  delete bulkFields.vin;
  const bulk = planBulkImportRow(bulkImportCurrentFromCar(car, v2), bulkFields, false);
  const vin =
    merged.vin && !v2.fields.vin?.trim()
      ? { value: String(merged.vin).toUpperCase().slice(0, 32), source: byField.vin ?? "logistics_order" }
      : undefined;
  const bulkFieldSources: Partial<Record<BulkImportFieldKey, AuctionFillSourceKind>> = {};
  for (const k of Object.keys(bulk.updates) as BulkImportFieldKey[]) {
    bulkFieldSources[k] = byField[k] ?? "logistics_order";
  }
  const extras = planAuctionExtraFields(v2, merged, byField);
  let titlePhoto: AutoparksAuctionFillPlan["titlePhoto"];
  if (v2.mainPhoto?.dropboxId) {
    titlePhoto = { action: "skip", reason: "jau_ir_titulbilde" };
  } else if (!titleCandidate) {
    titlePhoto = { action: "skip", reason: "nav_stock_bildes" };
  } else {
    const lower = titleCandidate.name.toLowerCase();
    const source = /(?:^|\/)(?:1|01)\.(jpe?g|png|webp|heic)$/i.test(lower) || /^1\.(jpe?g|png)/i.test(lower) ? "stock_bildes-izsole" : "stock_other";
    titlePhoto = { action: "set", dropboxId: titleCandidate.id, label: titleCandidate.name, source };
  }
  return { carId: car.id, bulk, bulkFieldSources, vin, extras, titlePhoto };
}

/** STOCK bilžu saraksts (mockējams testos) -> galvenās bildes kandidāts. */
export function pickTitlePhotoFromStockCandidates(candidates: readonly StockPhotoCandidate[]): StockPhotoCandidate | null {
  return pickStockMainPhoto(candidates.map((c) => ({ id: c.id, name: c.name })));
}

export type { OrderConfirmationFields };