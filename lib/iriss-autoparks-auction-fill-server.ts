import "server-only";

import { fetchIrissAuctionDetailViaRelay } from "@/lib/iriss-auction-detail-relay";
import { findListingForAuctionLink, parseIrissAuctionLink } from "@/lib/iriss-auction-link";
import type { AutoparksCar } from "@/lib/iriss-autoparks";
import {
  auctionFillRowFromDetail,
  auctionFillRowFromHit,
  auctionFillRowFromLogistics,
  auctionFillRowFromOrderConfirmation,
  auctionFillRowFromVinMemory,
  type AuctionFillLayer,
  type AutoparksAuctionFillPlan,
  pickTitlePhotoFromStockCandidates,
  planAutoparksAuctionFill,
} from "@/lib/iriss-autoparks-auction-fill";
import { parseOrderConfirmationText } from "@/lib/iriss-autoparks-order-confirmation-parse";
import { classifyIegadeDocType } from "@/lib/iriss-autoparks-v2-iegade-files";
import { autoparksV2StockPhotoCandidates, setAutoparksV2MainPhoto } from "@/lib/iriss-autoparks-v2-photo";
import { carV2Of } from "@/lib/iriss-autoparks-v2";
import type { BulkImportFieldKey } from "@/lib/iriss-autoparks-v2-bulk-import";
import { readAutoparksV2Car, readAutoparksV2State, updateCarV2, type AutoparksV2Actor } from "@/lib/iriss-autoparks-v2-store";
import { readAutoparksState } from "@/lib/iriss-autoparks-store";
import { getLogisticsBinaryFile, getLogisticsOrder } from "@/lib/iriss-logistics-store";
import type { LogisticsOrder } from "@/lib/iriss-logistics-types";
import { readIrissListingsLatestViewWithMarketplace } from "@/lib/marketplace/view";
import { irissPdAutobidImport } from "@/lib/iriss-piedavajumi-autobid";
import { irissPdAuto1BlocksFromDetail } from "@/lib/iriss-piedavajumi-auto1";
import { irissPdImportFromListing } from "@/lib/iriss-piedavajumi-from-listing";
import type { IrissPdDetectedLink } from "@/lib/iriss-piedavajumi-sources";
import type { IrissOrderRoomHit } from "@/lib/iriss-order-room";
import type { VinMemoryField } from "@/lib/vin-memory";
import { normalizeVin } from "@/lib/vin-memory";
import { readVinMemory } from "@/lib/vin-memory-store";

export type AuctionFillGatherOpts = {
  /** Ja `false`, neizmanto releju (backfill offline režīmā). */
  allowRelay?: boolean;
  vinMemoryFields?: VinMemoryField[];
};

function hitFromPdVehicle(
  link: { platform: string; key: string; url: string },
  v: {
    title: string;
    year: string;
    firstRegistration: string;
    mileageKm: string;
    fuel: string;
    transmission: string;
    powerKw: string;
    color: string;
    body: string;
    vin: string;
    location: string;
  },
): IrissOrderRoomHit {
  const mileage = v.mileageKm ? Number(v.mileageKm.replace(/[^\d]/g, "")) : null;
  return {
    id: `fill:${link.platform}:${link.key}`,
    platform: link.platform === "openline" ? "openline" : link.platform === "autobid" ? "autobid" : "auto1",
    externalId: link.key,
    detailUrl: link.url,
    orderIds: [],
    title: v.title,
    year: v.year,
    firstRegistration: v.firstRegistration,
    mileageKm: mileage && mileage > 0 ? mileage : null,
    fuel: v.fuel,
    transmission: v.transmission,
    powerKw: v.powerKw,
    color: v.color,
    bodyType: v.body,
    imageUrl: "",
    imageUrls: [],
    imageCount: 0,
    vin: v.vin,
    price: null,
    priceStart: null,
    priceMinimal: null,
    priceCurrent: null,
    priceBuyNow: null,
    priceEstimate: null,
    priceTotal: null,
    stockNumber: "",
    auctionId: "",
    auctionStage: "",
    auctionStartAt: "",
    auctionEndAt: "",
    countryCode: "",
    vatNote: "",
    change: "unchanged",
    firstSeenAt: "",
    lastSeenAt: "",
    location: v.location,
    priceHistory: [],
  };
}

async function orderConfirmationLayer(car: AutoparksCar): Promise<AuctionFillLayer | null> {
  const v1 = await readAutoparksState();
  const oc = v1.files.find(
    (f) =>
      f.carId === car.id &&
      !f.deletedAt &&
      classifyIegadeDocType(f.title || f.fileName) === "purchase_confirm" &&
      f.blobPath,
  );
  if (!oc?.blobPath) return null;
  const got = await getLogisticsBinaryFile(oc.blobPath).catch(() => null);
  if (!got?.bytes?.length) return null;
  const { extractPdfTextOnServer } = await import("@/lib/pdf-text-extract-server");
  const buf = Uint8Array.from(got.bytes).buffer;
  const text = await extractPdfTextOnServer(buf, { fileName: oc.fileName }).catch(() => "");
  if (!text.trim()) return null;
  return { kind: "order_confirmation_pdf", fields: auctionFillRowFromOrderConfirmation(parseOrderConfirmationText(text)) };
}

export async function gatherAuctionFillLayersForCar(car: AutoparksCar, opts: AuctionFillGatherOpts = {}): Promise<AuctionFillLayer[]> {
  const layers: AuctionFillLayer[] = [];
  const order = car.orderId ? await getLogisticsOrder(car.orderId).catch(() => null) : null;
  if (order) layers.push({ kind: "logistics_order", fields: auctionFillRowFromLogistics(order) });

  const v2 = carV2Of(await readAutoparksV2State(), car.id);
  const vin = normalizeVin(v2.fields.vin || car.vin);
  if (vin) {
    let memFields = opts.vinMemoryFields;
    if (!memFields) {
      const mem = await readVinMemory(vin).catch(() => null);
      memFields = (mem?.observations ?? []).flatMap((o) => o.fields ?? []);
    }
    if (memFields.length) layers.push({ kind: "vin_memory", fields: auctionFillRowFromVinMemory(memFields) });
  }

  const latest = await readIrissListingsLatestViewWithMarketplace().catch(() => null);
  const url = order?.auctionUrl || order?.listingUrl || "";
  const link = url ? parseIrissAuctionLink(url) : null;

  if (order && link && latest?.vehicles?.length) {
    const listing = findListingForAuctionLink(latest.vehicles, link);
    if (listing) {
      const imp = irissPdImportFromListing(listing);
      layers.push({ kind: "listing_card", fields: auctionFillRowFromHit(hitFromPdVehicle(link, imp.vehicle), null, null) });
    }
  }

  if (opts.allowRelay !== false && link) {
    if (link.platform === "autobid") {
      const det: IrissPdDetectedLink = { source: "autobid", url: link.url, key: link.key };
      const listing = link && latest?.vehicles ? findListingForAuctionLink(latest.vehicles, link) : null;
      const imp = listing ? irissPdImportFromListing(listing) : null;
      const ab = irissPdAutobidImport(det, imp, null);
      layers.push({ kind: "autobid_lot", fields: auctionFillRowFromHit(hitFromPdVehicle(link, ab.vehicle), null, null) });
    } else if (link.platform === "auto1" || link.platform === "openline") {
      const relay = await fetchIrissAuctionDetailViaRelay(link).catch(() => ({ ok: false as const, error: "relay_error", note: "" }));
      if (relay.ok) {
        const auto1 = link.platform === "auto1" ? irissPdAuto1BlocksFromDetail(relay.detail) : null;
        layers.push({ kind: "auction_detail", fields: auctionFillRowFromDetail(relay.detail, link, auto1) });
      }
    }
  }

  const oc = await orderConfirmationLayer(car);
  if (oc) layers.push(oc);

  return layers;
}

export async function buildAutoparksAuctionFillPlanForCar(
  carId: string,
  opts: AuctionFillGatherOpts = {},
): Promise<AutoparksAuctionFillPlan | null> {
  const found = await readAutoparksV2Car(carId);
  if (!found) return null;
  const layers = await gatherAuctionFillLayersForCar(found.car, opts);
  const candidates = await autoparksV2StockPhotoCandidates(found.car).catch(() => []);
  const picked = pickTitlePhotoFromStockCandidates(candidates);
  return planAutoparksAuctionFill(found.car, found.v2, layers, picked);
}

export async function applyAutoparksAuctionFillPlan(plan: AutoparksAuctionFillPlan, actor: AutoparksV2Actor): Promise<{ updatedFields: string[] }> {
  const updated: string[] = [];
  const keys = Object.keys(plan.bulk.updates) as BulkImportFieldKey[];

  if (keys.length || Object.keys(plan.extras).length || plan.vin) {
    await updateCarV2(
      plan.carId,
      (c) => {
        const hist: Array<{ field: string; from: unknown; to: unknown }> = [];
        if (plan.vin && !c.fields.vin?.trim()) {
          const from = c.fields.vin;
          c.fields.vin = plan.vin.value;
          c.sources["fields.vin"] = "listing";
          hist.push({ field: "fields.vin", from, to: plan.vin.value });
          updated.push("vin");
        }
        for (const k of keys) {
          const value = plan.bulk.updates[k]!;
          switch (k) {
            case "mileageKm":
            case "displacementCm3":
            case "powerKw":
              c.tech[k] = typeof value === "number" ? value : Number(value);
              c.sources[`tech.${k}`] = "listing";
              hist.push({ field: `tech.${k}`, from: c.tech[k], to: value });
              updated.push(k);
              break;
            case "firstRegDate":
              c.tech.firstRegDate = String(value);
              c.sources["tech.firstRegDate"] = "listing";
              hist.push({ field: "tech.firstRegDate", from: "", to: value });
              updated.push(k);
              break;
            default:
              if (k in c.fields) {
                c.fields[k as keyof typeof c.fields] = String(value);
                c.sources[`fields.${k}`] = "listing";
                hist.push({ field: `fields.${k}`, from: "", to: value });
                updated.push(k);
              }
          }
        }
        for (const [key, spec] of Object.entries(plan.extras)) {
          const val = spec!.value;
          if (key === "fuel" && !c.tech.fuel) {
            c.tech.fuel = String(val);
            updated.push("fuel");
          } else if (key === "gearbox" && !c.tech.gearbox) {
            c.tech.gearbox = String(val);
            updated.push("gearbox");
          } else if (key === "engine" && !c.tech.engine) {
            c.tech.engine = String(val);
            updated.push("engine");
          } else if (key === "tyreSize" && !c.tech.tyreSize) {
            c.tech.tyreSize = String(val);
            updated.push("tyreSize");
          } else if (key === "keysCount" && c.tech.keysCount == null) {
            c.tech.keysCount = Number(val);
            updated.push("keysCount");
          } else if (key === "ownersCount" && c.tech.ownersCount == null) {
            c.tech.ownersCount = Number(val);
            updated.push("ownersCount");
          } else if (key === "inspectionUntil" && !c.tech.inspectionUntil) {
            c.tech.inspectionUntil = String(val);
            updated.push("inspectionUntil");
          } else if (key === "purchaseAuction" && !c.purchase.auction) {
            c.purchase.auction = String(val);
            updated.push("purchaseAuction");
          }
          void spec;
        }
        return { result: c, history: hist, write: updated.length > 0 };
      },
      actor,
    );
  }

  if (plan.titlePhoto.action === "set") {
    const found = await readAutoparksV2Car(plan.carId);
    if (found && !found.v2.mainPhoto?.dropboxId) {
      const res = await setAutoparksV2MainPhoto(found.car, plan.titlePhoto.dropboxId, actor);
      if (res.ok) updated.push(`mainPhoto:${plan.titlePhoto.label}`);
    }
  }

  return { updatedFields: updated };
}

export async function ensureAutoparksAuctionFillAfterPurchase(input: {
  carId: string;
  order: LogisticsOrder;
  actor: AutoparksV2Actor;
}): Promise<void> {
  void input.order;
  const plan = await buildAutoparksAuctionFillPlanForCar(input.carId, { allowRelay: true });
  if (!plan) return;
  await applyAutoparksAuctionFillPlan(plan, input.actor).catch((e) => {
    console.warn("[autoparks auction fill]", e instanceof Error ? e.message : e);
  });
}

export async function ensureAutoparksAuctionFillAfterDropboxLink(carId: string, actor: AutoparksV2Actor): Promise<void> {
  const plan = await buildAutoparksAuctionFillPlanForCar(carId, { allowRelay: false });
  if (!plan) return;
  await applyAutoparksAuctionFillPlan(plan, actor);
}