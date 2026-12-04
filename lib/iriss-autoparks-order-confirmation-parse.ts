/**
 * Auto1 / Autobid Order Confirmation PDF teksts -> Pamatdatu/Tehnisko lauku melnraksts.
 * Tīra funkcija (bez PDF bibliotēkām) - izmanto jau izvilkto tekstu.
 */

import { v2PlausibleTech } from "@/lib/iriss-autoparks-v2";

const VIN_RE = /\b([A-HJ-NPR-Z0-9]{17})\b/;

/** «64,312 km» / «64312 KM» no OC teksta. */
export function parseOrderConfirmationMileageKm(text: string): number | null {
  const flat = text.replace(/\s+/g, " ");
  const m =
    flat.match(/(?:odometer|mileage|kilometers?|km reading)[:\s]*([\d\s.,']+)\s*km\b/i) ??
    flat.match(/\b([\d\s.,']+)\s*km\b/i);
  if (!m?.[1]) return null;
  const n = Number(m[1].replace(/\D/g, ""));
  return v2PlausibleTech("mileageKm", n);
}

/** «140 kW» / «140 KW»; nepieņem veselus skaitļus bez kW (izvairās no VIN fragmentiem). */
export function parseOrderConfirmationPowerKw(text: string): number | null {
  const flat = text.replace(/\s+/g, " ");
  const m = flat.match(/(?:power|engine power|max(?:imum)? power)[:\s]*(\d{2,4})\s*kw\b/i) ?? flat.match(/\b(\d{2,4})\s*kw\b/i);
  if (!m?.[1]) return null;
  return v2PlausibleTech("powerKw", Number(m[1]));
}

/** «1995 ccm» / «1.995 cm3». */
export function parseOrderConfirmationDisplacementCm3(text: string): number | null {
  const flat = text.replace(/\s+/g, " ");
  const m =
    flat.match(/(?:cylinder capacity|engine capacity|displacement|capacity)[:\s]*(\d{1,2}[\s.,]?\d{3})\s*(?:ccm|cm3|cc)\b/i) ??
    flat.match(/\b(\d{3,4})\s*(?:ccm|cm3|cc)\b/i);
  if (!m?.[1]) return null;
  const digits = m[1].replace(/[^\d]/g, "");
  const n = Number(digits);
  return v2PlausibleTech("displacementCm3", n);
}

/** Pirmā reģistrācija: DD.MM.YYYY, MM.YYYY vai YYYY-MM-DD -> YYYY-MM-DD (vai YYYY-MM-01). */
export function orderConfirmationFirstRegIso(text: string): string {
  const flat = text.replace(/\s+/g, " ");
  let m = flat.match(/(?:first registration|date of first registration|erstzulassung)[:\s]*(\d{1,2}[./-]\d{1,2}[./-](?:19|20)\d{2})/i);
  if (m?.[1]) {
    const p = m[1].replace(/-/g, ".").split(/[./]/);
    if (p.length === 3) return `${p[2]}-${p[1]!.padStart(2, "0")}-${p[0]!.padStart(2, "0")}`;
  }
  m = flat.match(/(?:first registration|erstzulassung)[:\s]*(\d{1,2}[./](?:19|20)\d{2})/i);
  if (m?.[1]) {
    const p = m[1].split(/[./]/);
    if (p.length === 2) return `${p[1]}-${p[0]!.padStart(2, "0")}-01`;
  }
  m = flat.match(/(?:first registration)[:\s]*((?:19|20)\d{2}-\d{2}-\d{2})/i);
  if (m?.[1]) return m[1].slice(0, 10);
  return "";
}

export type OrderConfirmationFields = {
  vin?: string;
  make?: string;
  model?: string;
  year?: string;
  firstRegDate?: string;
  mileageKm?: number;
  powerKw?: number;
  displacementCm3?: number;
  color?: string;
  fuel?: string;
  gearbox?: string;
};

/**
 * Vispārīgs OC/Bestätigung teksts -> lauki. Ja VIN nav ticams, atgriež tikai laukus bez VIN.
 */
export function parseOrderConfirmationText(text: string): OrderConfirmationFields {
  if (!text.trim()) return {};
  const flat = text.replace(/\r\n/g, "\n");
  const oneLine = flat.replace(/\s+/g, " ");
  const vin = (oneLine.match(VIN_RE)?.[1] ?? "").toUpperCase();
  const out: OrderConfirmationFields = {};
  if (vin) out.vin = vin;
  const year =
    oneLine.match(/(?:build year|model year|year)[:\s]*((?:19|20)\d{2})\b/i)?.[1] ??
    oneLine.match(/\b((?:19|20)\d{2})\b/)?.[1] ??
    "";
  if (/^(19|20)\d{2}$/.test(year)) out.year = year;
  const firstReg = orderConfirmationFirstRegIso(flat);
  if (firstReg) out.firstRegDate = firstReg;
  const km = parseOrderConfirmationMileageKm(flat);
  if (km != null) out.mileageKm = km;
  const kw = parseOrderConfirmationPowerKw(flat);
  if (kw != null) out.powerKw = kw;
  const cm3 = parseOrderConfirmationDisplacementCm3(flat);
  if (cm3 != null) out.displacementCm3 = cm3;
  const makeModel =
    oneLine.match(/(?:make\s*[/&]\s*model|vehicle)[:\s]*([A-Za-z0-9][A-Za-z0-9\s./+-]{2,60}?)(?:\s{2,}|VIN\b|Chassis|$)/i)?.[1]?.trim() ?? "";
  if (makeModel) {
    const parts = makeModel.split(/\s+/);
    if (parts.length >= 2) {
      out.make = parts[0]!.slice(0, 60);
      out.model = parts.slice(1).join(" ").slice(0, 80);
    } else if (parts.length === 1) out.make = parts[0]!.slice(0, 60);
  }
  const color = oneLine.match(/(?:colour|color|farbe)[:\s]*([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ\s-]{1,40})/i)?.[1]?.trim();
  if (color) out.color = color.slice(0, 40);
  const fuel = oneLine.match(/(?:fuel type|fuel|kraftstoff)[:\s]*([A-Za-z][A-Za-z\s-]{2,30})/i)?.[1]?.trim();
  if (fuel) out.fuel = fuel.slice(0, 40);
  const gearbox = oneLine.match(/(?:gear\s*box|gearbox|transmission)[:\s]*([A-Za-z][A-Za-z\s-]{2,30})/i)?.[1]?.trim();
  if (gearbox) out.gearbox = gearbox.slice(0, 40);
  return out;
}