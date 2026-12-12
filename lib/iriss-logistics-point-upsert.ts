import {
  isLogisticsAuction,
  type LogisticsAuction,
  type LogisticsHoursSlot,
  type LogisticsParkingRule,
  type LogisticsPoint,
} from "@/lib/iriss-logistics-types";

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function strMax(v: unknown, max: number): string {
  if (typeof v !== "string") return "";
  return v.trim().slice(0, max);
}

function numOrNull(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string") {
    const n = Number.parseFloat(v.replace(",", ".").replace(/\s/g, ""));
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function parseHours(raw: unknown): LogisticsHoursSlot[] {
  if (!Array.isArray(raw)) return [];
  const out: LogisticsHoursSlot[] = [];
  for (const item of raw) {
    if (!isObj(item)) continue;
    const days = strMax(item.days, 16);
    if (!days) continue;
    const slot: LogisticsHoursSlot = { days };
    const from = strMax(item.from, 8);
    const to = strMax(item.to, 8);
    if (from) slot.from = from;
    if (to) slot.to = to;
    out.push(slot);
  }
  return out;
}

function parseParkingRule(raw: unknown): LogisticsParkingRule | null {
  if (!isObj(raw)) return null;
  return {
    freeDays: numOrNull(raw.freeDays),
    adminFee: numOrNull(raw.adminFee),
    perDay: numOrNull(raw.perDay),
    starts: strMax(raw.starts, 40) || "after_payment",
  };
}

function stringList(raw: unknown, max: number): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((x) => strMax(x, max)).filter(Boolean);
}

/** POST `points`: atlasa tikai `LogisticsPoint` satura laukus (bez id, createdAt, updatedAt, updatedBy, workspace). */
export type LogisticsPointUpsertPatch = Omit<
  Partial<LogisticsPoint>,
  "id" | "createdAt" | "updatedAt" | "updatedBy" | "workspace"
>;

export function parseLogisticsPointUpsertInput(raw: unknown): {
  name: string;
  auction: LogisticsAuction;
  patch: LogisticsPointUpsertPatch;
} {
  const row = isObj(raw) ? raw : {};
  const name = strMax(row.name, 160);
  const auction = isLogisticsAuction(row.auction) ? row.auction : "cits";
  const patch: LogisticsPointUpsertPatch = {};

  if ("street" in row) patch.street = strMax(row.street, 160);
  if ("postcode" in row) patch.postcode = strMax(row.postcode, 16);
  if ("city" in row) patch.city = strMax(row.city, 80);
  if ("country" in row) patch.country = strMax(row.country, 4).toUpperCase() || "DE";
  if ("lat" in row) patch.lat = numOrNull(row.lat);
  if ("lng" in row) patch.lng = numOrNull(row.lng);
  if ("hours" in row) patch.hours = parseHours(row.hours);
  if ("hoursText" in row) patch.hoursText = strMax(row.hoursText, 240);
  if ("contactName" in row) patch.contactName = strMax(row.contactName, 80);
  if ("phone" in row) patch.phone = strMax(row.phone, 40);
  if ("email" in row) patch.email = strMax(row.email, 120);
  if ("parkingRule" in row) patch.parkingRule = parseParkingRule(row.parkingRule);
  if ("rules" in row) patch.rules = strMax(row.rules, 800);
  if ("requiredDocs" in row) patch.requiredDocs = stringList(row.requiredDocs, 80);
  if ("notes" in row) patch.notes = strMax(row.notes, 1200);
  if ("pickupCodes" in row) patch.pickupCodes = stringList(row.pickupCodes, 80);
  if (row.active === true) patch.active = true;
  else if (row.active === false) patch.active = false;

  return { name, auction, patch };
}