/**
 * VIN apstiprinājums / brīdinājums pirms apmaksas (Nils 23.12.2026: «nepārspīlē ar kritērijiem, primāri izmantojam CSDD API»).
 *
 * - CSDD auto atrod -> apstiprinājums ar marku un modeli (klients pats redz, vai tas ir pareizais auto).
 * - CSDD auto nav -> klusē: ievestu auto tur nav, tā nav kļūda. Tāpat pie CSDD kļūdas, noildzes vai kvotas.
 * - Acīmredzama VIN kļūda (nav 17 zīmes, ir I / O / Q) -> viens neitrāls teikums (tie paši teksti, kas lauka pārbaudē).
 * Eiropas kontrolciparu nelieto. Avots ir esošais `/api/checkout/mini-csdd`; otra CSDD ceļa nav.
 */
import type { CsddTechDataResult } from "@/lib/csdd-tech-data";
import { getVinOrPlateErrorKind, isValidVin, normalizeVin } from "@/lib/order-field-validation";
import { validateTp5InlineFields } from "@/lib/test-pricing-5-inline-checkout";

export type CheckoutCsddStatus = "found" | "not_found" | "unknown";
export type CheckoutCsddInfo = { status: CheckoutCsddStatus; vehicle: string };

export const CHECKOUT_CSDD_UNKNOWN: CheckoutCsddInfo = { status: "unknown", vehicle: "" };

/** «BMW 530D»; tukšs, ja CSDD marku nedod. */
function vehicleName(make: string, model: string): string {
  const clean = (s: string) => s.replace(/[<>]/g, "").replace(/\s+/g, " ").trim();
  const mk = clean(make);
  const md = clean(model);
  if (!mk) return "";
  return (md.toUpperCase().startsWith(mk.toUpperCase()) ? md : `${mk} ${md}`.trim()).slice(0, 60);
}

/** CSDD atbilde -> tas, ko drīkst zināt klienta pārlūks (tikai marka un modelis). */
export function checkoutCsddFromLookup(result: CsddTechDataResult): CheckoutCsddInfo {
  if (result.found) return { status: "found", vehicle: vehicleName(result.data.make, result.data.model) };
  return { status: /netika atrasts/i.test(result.message) ? "not_found" : "unknown", vehicle: "" };
}

export function parseCheckoutCsddResponse(data: unknown): CheckoutCsddInfo {
  const raw = data && typeof data === "object" ? (data as { csdd?: unknown }).csdd : null;
  if (!raw || typeof raw !== "object") return CHECKOUT_CSDD_UNKNOWN;
  const { status, vehicle } = raw as { status?: unknown; vehicle?: unknown };
  if (status !== "found" && status !== "not_found") return CHECKOUT_CSDD_UNKNOWN;
  return { status, vehicle: status === "found" && typeof vehicle === "string" ? vehicle.slice(0, 60) : "" };
}

const CONFIRM: Record<string, (vehicle: string) => string> = {
  lv: (v) => `CSDD reģistrā: ${v}`,
  en: (v) => `In the CSDD register: ${v}`,
  ru: (v) => `В реестре CSDD: ${v}`,
  de: (v) => `Im CSDD-Register: ${v}`,
};

export type CheckoutVinNotice = { kind: "confirm" | "warn"; text: string } | null;

export function checkoutVinNotice(input: {
  vin: string;
  csdd: CheckoutCsddInfo | null;
  /** Lauks pamests: tikai tad brīdina par garumu (kamēr raksta - netraucē). */
  left: boolean;
  locale?: string;
}): CheckoutVinNotice {
  const kind = getVinOrPlateErrorKind(input.vin);
  if (kind === null) {
    if (input.csdd?.status !== "found" || !input.csdd.vehicle) return null;
    return { kind: "confirm", text: (CONFIRM[input.locale ?? "lv"] ?? CONFIRM.lv!)(input.csdd.vehicle) };
  }
  if (kind === "empty") return null;
  if (kind !== "vinLetters" && !input.left) return null;
  const check = validateTp5InlineFields("", input.vin, input.locale);
  return check.ok || !check.errors.vin ? null : { kind: "warn", text: check.errors.vin };
}

/** Cik ilgi pagaidīt pēc pēdējās zīmes: pilns VIN - gandrīz uzreiz, numurzīme var vēl turpināties («AB1» -> «AB1234»). */
export function checkoutCsddDelayMs(vin: string): number {
  return isValidVin(normalizeVin(vin)) ? 250 : 1200;
}
