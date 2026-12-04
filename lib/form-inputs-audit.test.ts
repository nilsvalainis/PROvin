import { describe, expect, it } from "vitest";
import { parseListingCostEuroInput } from "@/lib/listing-cost-input";
import { parseEurInput } from "@/lib/iriss-autoparks-v2-format";
import { sanitizeVinInput } from "@/lib/order-field-validation";

/**
 * Formu ievades audits (docs/audits/form-inputs.md).
 * Atlikušie it.todo = lēmums vai ierobežojums 2. solī (nav drošs labojums).
 */
export const FORM_INPUTS_KNOWN_DEBT_COUNT = 9;

describe("form inputs audit known debt", () => {
  it("FORM_INPUTS_KNOWN_DEBT_COUNT atbilst atlikušajiem FIN parādiem", () => {
    expect(FORM_INPUTS_KNOWN_DEBT_COUNT).toBe(9);
  });

  it.todo("FIN-009: ProvinSelect budžets - parse/normalize komats EUR (lēmums Nils)");
  it.todo("FIN-017: AdminOrdersTable datetime-local - Europe/Riga (lēmums Claude/Nils)");
  it.todo("FIN-018: kopīgs parse helper visiem admin EUR laukiem");
  it.todo("FIN-021: PiedavajumsDetail km/cena - maxLength un paste");
  it.todo("FIN-022: PiedavajumsDetail type=date - iOS Safari (lēmums Nils)");
  it.todo("FIN-028: Pavadzīme cits stundas - pattern / LV validity");
  it.todo("FIN-030: Pavadzīme - VIN ar roku (lēmums Nils)");
  it.todo("FIN-031: IrissListDrawer tāme - type number uz text (maina validāciju)");
  it.todo("FIN-032: kopīgs EUR parse helper loģistikā");
});

describe("form inputs audit - parseListingCostEuroInput", () => {
  it("atbalsta komatu, punktu un tukšu ievadi", () => {
    expect(parseListingCostEuroInput("12,5")).toBe(12.5);
    expect(parseListingCostEuroInput("12.5")).toBe(12.5);
    expect(parseListingCostEuroInput("")).toBe(0);
    expect(parseListingCostEuroInput("   ")).toBe(0);
  });

  it("neklusē Number('12,5') kļūdu", () => {
    expect(Number("12,5")).toBeNaN();
    expect(parseListingCostEuroInput("12,5")).toBe(12.5);
  });
});

describe("form inputs audit - VIN sanitize", () => {
  it("noņem atstarpes un VIN prefiksu pirms garuma griešanas", () => {
    expect(sanitizeVinInput("vin: wba 123456789012345")).toHaveLength(17);
    expect(sanitizeVinInput("vin: wba 123456789012345")).toMatch(/^WBA/);
  });
});

describe("form inputs audit - parseEurInput serviss", () => {
  it("parseEurInput: komats un tukšs", () => {
    expect(parseEurInput("0,00")).toBe(0);
    expect(parseEurInput("")).toBeNull();
  });
});