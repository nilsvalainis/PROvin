import { LOGISTICS_SHARED_CAR_FIELDS } from "@/lib/iriss-logistics-viens-avots";
import {
  parseLogisticsIsoDate,
  parseLogisticsOrderStatus,
  type LogisticsGeocodeStatus,
  type LogisticsOrder,
  type LogisticsOrderStatus,
} from "@/lib/iriss-logistics-types";

const ORDER_ARCHIVE_ACTIONS = ["wake", "picked_up", "delivered", "archive", "other_company"] as const;
export type LogisticsOrderArchiveAction = (typeof ORDER_ARCHIVE_ACTIONS)[number];

const CABINET_PATCH_FIELDS = [
  "status",
  "pickupDate",
  "pickupAddress",
  "pickupLat",
  "pickupLng",
  "geocodeStatus",
  "pickupRef",
  "freeParkingUntil",
  "notes",
  "transportCostEur",
  "transportCostAuto",
  "pickupPointId",
] as const;

/** PATCH `orders/[id]`: tikai lauki, ko Loģistikas UI sūta, plus kopējie auto lauki (viens avots). */
export const LOGISTICS_ORDER_PATCH_FIELDS = [...CABINET_PATCH_FIELDS, ...LOGISTICS_SHARED_CAR_FIELDS] as const;
export type LogisticsOrderPatchField = (typeof LOGISTICS_ORDER_PATCH_FIELDS)[number];

/** PATCH saturs pēc whitelist (gads/krāsa iet uz Autoparku, nav `LogisticsOrder` kolonnās). */
export type LogisticsOrderApiPatch = Partial<LogisticsOrder> & { year?: string; color?: string };

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function strMax(v: unknown, max: number): string | undefined {
  if (typeof v !== "string") return undefined;
  const t = v.trim();
  return t ? t.slice(0, max) : "";
}

function numOrNull(v: unknown): number | null | undefined {
  if (v === null) return null;
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim()) {
    const n = Number.parseFloat(v.replace(",", ".").replace(/\s/g, ""));
    return Number.isFinite(n) ? n : undefined;
  }
  return undefined;
}

function geocodeFromBody(v: unknown): LogisticsGeocodeStatus | undefined {
  if (v === "ok" || v === "neprecizs" || v === "manuali" || v === "pending" || v === "failed") return v;
  return undefined;
}

function isArchiveAction(v: unknown): v is LogisticsOrderArchiveAction {
  return typeof v === "string" && (ORDER_ARCHIVE_ACTIONS as readonly string[]).includes(v);
}

export function parseLogisticsOrderPatchBody(raw: unknown): {
  action: LogisticsOrderArchiveAction | null;
  patch: LogisticsOrderApiPatch;
} {
  if (!isObj(raw)) return { action: null, patch: {} };
  const action = isArchiveAction(raw.action) ? raw.action : null;
  const patch: LogisticsOrderApiPatch = {};

  const statusRaw = raw.status;
  if (statusRaw !== undefined) {
    const status: LogisticsOrderStatus | null =
      typeof statusRaw === "string" ? parseLogisticsOrderStatus(statusRaw) : null;
    if (status) patch.status = status;
  }

  const pickupDate = strMax(raw.pickupDate, 40);
  if (pickupDate !== undefined) {
    const iso = parseLogisticsIsoDate(pickupDate);
    patch.pickupDate = iso ?? pickupDate;
  }

  const pickupAddress = strMax(raw.pickupAddress, 240);
  if (pickupAddress !== undefined) patch.pickupAddress = pickupAddress;

  const pickupLat = numOrNull(raw.pickupLat);
  if (pickupLat !== undefined) patch.pickupLat = pickupLat;

  const pickupLng = numOrNull(raw.pickupLng);
  if (pickupLng !== undefined) patch.pickupLng = pickupLng;

  const geocodeStatus = geocodeFromBody(raw.geocodeStatus);
  if (geocodeStatus !== undefined) patch.geocodeStatus = geocodeStatus;

  const pickupRef = strMax(raw.pickupRef, 80);
  if (pickupRef !== undefined) patch.pickupRef = pickupRef;

  const freeParkingUntil = strMax(raw.freeParkingUntil, 40);
  if (freeParkingUntil !== undefined) {
    const iso = parseLogisticsIsoDate(freeParkingUntil);
    patch.freeParkingUntil = iso ?? freeParkingUntil;
  }

  const notes = strMax(raw.notes, 4000);
  if (notes !== undefined) patch.notes = notes;

  const transportCostEur = numOrNull(raw.transportCostEur);
  if (transportCostEur !== undefined) patch.transportCostEur = transportCostEur;

  if (raw.transportCostAuto === true) patch.transportCostAuto = true;
  else if (raw.transportCostAuto === false) patch.transportCostAuto = false;

  const pickupPointId = strMax(raw.pickupPointId, 80);
  if (pickupPointId !== undefined) patch.pickupPointId = pickupPointId;

  for (const key of LOGISTICS_SHARED_CAR_FIELDS) {
    if (!(key in raw)) continue;
    if (key === "mileageKm") {
      const km = numOrNull(raw.mileageKm);
      if (km !== undefined) patch.mileageKm = km;
      continue;
    }
    const s = strMax(raw[key], key === "vin" ? 17 : key === "year" ? 8 : 80);
    if (s === undefined) continue;
    if (key === "vin") patch.vin = s.toUpperCase();
    else if (key === "make") patch.make = s;
    else if (key === "model") patch.model = s;
    else if (key === "year") patch.year = s;
    else if (key === "color") patch.color = s;
  }

  return { action, patch };
}