import { describe, expect, it } from "vitest";

/**
 * Formu ievades audits (docs/audits/form-inputs.md).
 * Katrs it.todo = viens FIN-xxx parāds 2. solim. Šeit tikai skaita, lai parāds neizplūstu.
 */
export const FORM_INPUTS_KNOWN_DEBT_COUNT = 30;

describe("form inputs audit known debt", () => {
  it("FORM_INPUTS_KNOWN_DEBT_COUNT atbilst dokumentēto FIN parādu skaitam (bez atsaucēm FIN-019, FIN-026)", () => {
    expect(FORM_INPUTS_KNOWN_DEBT_COUNT).toBe(30);
  });

  it.todo("FIN-001: OrderForm VIN - autoComplete off, autoCapitalize characters");
  it.todo("FIN-002: OrderForm tālrunis - inputMode tel, enterKeyHint");
  it.todo("FIN-003: OrderForm sludinājuma URL - inputMode url, autoComplete url");
  it.todo("FIN-004: OrderForm 1. solis - label vai aria-label VIN/URL");
  it.todo("FIN-005: HeroOrderCardV6 VIN - autoCapitalize characters");
  it.todo("FIN-006: Tp5MobilePricingCard VIN - autoCapitalize characters");
  it.todo("FIN-007: HomeRiskAuditGuide VIN - autoCapitalize, autoCorrect off");
  it.todo("FIN-008: ProvinSelect max nobraukums - inputMode numeric");
  it.todo("FIN-009: ProvinSelect budžets - parse/normalize komats EUR");
  it.todo("FIN-010: ClientLinkForm VIN - autoCapitalize characters");
  it.todo("FIN-011: ClientLinkForm e-pasts - localizedEmailInputProps");
  it.todo("FIN-012: BusinessLinkForm VIN - autoCapitalize characters");
  it.todo("FIN-013: B2bPartnerHome listing URL - inputMode url");
  it.todo("FIN-014: B2bPartnerWalletHome listing - inputMode url");
  it.todo("FIN-015: B2bPartnerTopup - autoComplete off summas laukam");
  it.todo("FIN-016: B2bPartnerQuote reģ. nr. - ne inputMode numeric");
  it.todo("FIN-017: AdminOrdersTable datetime-local - Europe/Riga konsekvence");
  it.todo("FIN-018: AdminOrdersTable EUR - kopīgs parse helper citiem laukiem");
  it.todo("FIN-020: PiedavajumsDetail VIN - sanitizeVinInput un atribūti");
  it.todo("FIN-021: PiedavajumsDetail km/cena - maxLength un paste");
  it.todo("FIN-022: PiedavajumsDetail type=date - iOS Safari termiņš");
  it.todo("FIN-023: PdImportPanel URL - type url, autoComplete off");
  it.todo("FIN-024: IrissSludinajumiCosts - parseEurInput, ne Number komats");
  it.todo("FIN-025: AutoparksV2List jauns VIN - sanitize, autoComplete off");
  it.todo("FIN-027: AutoparksV2Serviss summa - parseEurInput saglabāšanā");
  it.todo("FIN-028: Pavadzīme cits stundas - pattern vai LV validity");
  it.todo("FIN-029: Pavadzīme marka/modelis - spellCheck false");
  it.todo("FIN-030: Pavadzīme - ja VIN ar roku, FIN-001 komplekts");
  it.todo("FIN-031: IrissListDrawer tāme - text decimal, parseEurInput");
  it.todo("FIN-032: IrissLogistikaNewPurchase - kopīgs EUR parse helper");
});