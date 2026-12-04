/**
 * Lietotāja ievades audits: regresija + atlikušie parādi (it.todo).
 */

import { describe, expect, it } from "vitest";
import {
  parseDotOrIsoDateToMs,
  cleanDateStr,
  rigaCalendarDayToMs,
} from "@/lib/clean-date-str";
import { parseDateLoose } from "@/lib/quick-eval-cards";
import { parseAmountBounds } from "@/lib/currency-eur-convert";
import { inspectIrissPhone, normalizePhoneForLv } from "@/lib/iriss-phone-normalize";
import { parseEurInput, parseNumberFieldInput } from "@/lib/iriss-autoparks-v2-format";
import {
  getOrderContactFieldErrors,
  isValidOrderEmail,
  isValidOrderPhone,
  isValidPlateNumber,
  isValidVin,
  normalizePlateNumber,
  normalizeVin,
  sanitizeVinInput,
  stripOrderPhoneFormatting,
} from "@/lib/order-field-validation";
import { parseOdometerKm, parseMileageDateForSort } from "@/lib/unified-mileage";

/** Jāatbilst `it.todo("DEBT-*")` skaitam zemāk (bez `lēmums Claude/Nils`). */
export const USER_INPUT_KNOWN_DEBT_COUNT = 15;

describe("esošie palīgi (aktīvi)", () => {
  it("normalizeVin un numurzīme noņem NBSP un zero-width", () => {
    const base = "W0VZCYHZXN6843259";
    expect(normalizeVin(`VIN: ${base}`)).toBe(base);
    expect(normalizeVin(`${base.slice(0, 4)}\u00a0${base.slice(4)}`)).toBe(base);
    expect(normalizeVin(`${base.slice(0, 4)}\u200b${base.slice(4)}`)).toBe(base);
    expect(sanitizeVinInput(` ${base}EXTRA`)).toBe(base);
    expect(normalizePlateNumber("kg\u00a0982")).toBe("KG982");
  });

  it("isValidVin noraida O/Q/I; numurzīme ar defisi", () => {
    expect(isValidVin("1HGCM82633A004352")).toBe(true);
    expect(isValidVin("1HGCM82633A00435O")).toBe(false);
    expect(isValidPlateNumber("kg-982")).toBe(true);
  });

  it("parseOdometerKm: cipari, robežas 100–2M", () => {
    expect(parseOdometerKm("171 048 km")).toBe(171048);
    expect(parseOdometerKm("-500")).toBe(500);
    expect(parseOdometerKm("50")).toBeNull();
    expect(parseOdometerKm("99 999 999")).toBeNull();
  });

  it("parseEurInput un parseNumberFieldInput (LV)", () => {
    expect(parseEurInput("1 234,50 €")).toBe(1234.5);
    expect(parseEurInput("17.900")).toBe(17900);
    expect(parseEurInput("12,5")).toBe(12.5);
    expect(parseNumberFieldInput("171 048 km")).toBe(171048);
    expect(parseNumberFieldInput("abc")).toBe("invalid");
  });

  it("parseAmountBounds atpazīst LV tūkstošus", () => {
    const b = parseAmountBounds("510 000 - 520 000 CZK");
    expect(b).not.toBeNull();
    expect(b!.lo).toBe(510_000);
    expect(b!.hi).toBe(520_000);
  });

  it("parseDotOrIsoDateToMs: 00. diena, Rīga, nederīgs kalendārs", () => {
    expect(cleanDateStr("00.08.2021")).toBe("01.08.2021");
    expect(parseMileageDateForSort("07.2026")).toBe(rigaCalendarDayToMs(2026, 7, 1));
    expect(parseDotOrIsoDateToMs("15.06.2024")).toBe(rigaCalendarDayToMs(2024, 6, 15));
    expect(parseDotOrIsoDateToMs("31.02.2024")).toBe(0);
    expect(parseDateLoose("31.02.2024")).toBeNull();
    expect(parseDateLoose("29.02.2023")).toBeNull();
  });

  it("parseFloat bez LV komata dod tikai veselu daļu (nekanons)", () => {
    expect(parseFloat("12,5")).toBe(12);
  });

  it("IRISS tālrunis: LV 8 cipari → +371", () => {
    const r = inspectIrissPhone("29123456");
    expect(r.appliedLvPrefix).toBe(true);
    expect(r.hrefValue).toBe("+37129123456");
    expect(normalizePhoneForLv("29123456")).toBe("+37129123456");
  });

  it("pasūtījuma tālrunis: NBSP tīrīšana, bez +371 pievienošanas", () => {
    expect(stripOrderPhoneFormatting("29\u00a012\u00a034\u00a056")).toBe("29123456");
    expect(isValidOrderPhone("29\u00a012 345 6")).toBe(true);
    const err = getOrderContactFieldErrors("", "");
    expect(err.email).toMatch(/e-past/i);
    expect(err.phone).toMatch(/tālruņ/i);
    expect(isValidOrderEmail("klienta.vards@example.com")).toBe(true);
  });
});

describe("DEBT reģistrs (atlikuši)", () => {
  it.todo("DEBT-003: type=\"date\" lietotāja datumi bez Rīgas dienas nobīdes");
  it.todo("DEBT-004: B2B arhīva datumu filtri ar kopīgu helper");
  it.todo("DEBT-008: pkd-commission-invoice-pdf EUR parse (PDF kods)");
  it.todo("DEBT-011: dealer-check-store mileage teksts / robežas");
  it.todo("DEBT-012: PiedavajumsDetail mileageKm parse");
  it.todo("DEBT-013: vienota tālruņa politika order vs IRISS");
  it.todo("DEBT-014: admin-whatsapp-phone dublēts ar kopīgu helper");
  it.todo("DEBT-015: meta-capi tālrunis vs checkout glabātais");
  it.todo("DEBT-016: Business link companyReg validācija");
  it.todo("DEBT-017: invoice-buyer reģ. nr. normalizācija");
  it.todo("DEBT-018: B2B quote vatNumber validācija");
  it.todo("DEBT-019: IBAN MOD-97 ja parādās lietotāja lauks");
  it.todo("DEBT-021: admin VIN lauki vienmēr sanitizeVinInput");
  it.todo("DEBT-022: e-pasta lowercase politika checkout vs admin");
  it.todo("DEBT-023: e-pasta NBSP/zero-width normalizācija");
});

describe("lēmumi Claude/Nils", () => {
  it.todo("lēmums Claude/Nils: vai checkout e-pastu glabāt un salīdzināt tikai ar trim vai arī lowercase");
  it.todo("lēmums Claude/Nils: vai pasūtījuma tālrunim obligāti pievienot +371 pirms Stripe");
  it.todo("lēmums Claude/Nils: nederīgs DD.MM datums - noraidīt vai pieņemt ar brīdinājumu");
  it.todo("lēmums Claude/Nils: kur un kad ievadīt/partnera IBAN ar MOD-97 validāciju");
});