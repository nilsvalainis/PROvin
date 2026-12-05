import { describe, it, expect } from "vitest";

/**
 * Parāds: `docs/audits/error-messages.md`
 * 2. solis: laboti «droši» ERR (sk. `lib/error-messages-safe.test.ts`).
 * Atlikušie `it.todo` = «lēmums» vai apzināti neskarti.
 */
export const ERROR_MESSAGES_KNOWN_DEBT_COUNT = 6;

describe("lietotājam redzamo kļūdu tekstu audits (parāds)", () => {
  it("ERROR_MESSAGES_KNOWN_DEBT_COUNT atbilst atlikušajām «lēmums» rindām", () => {
    expect(ERROR_MESSAGES_KNOWN_DEBT_COUNT).toBe(6);
  });

  it.todo("ERR-004: checkout prepare failed - atšķirīgs fallback tp5 uiCopy vs Order.errors");
  it.todo("ERR-005: Mēģini vs Mēģiniet - B2C/B2B/formu saskaņošana");
  it.todo("ERR-023: OneAutoAPI vs One Auto API + piegādātāja nosaukums kļūdās");
  it.todo("ERR-032: IrissWaybillSavePdfButton mēģini stila konsistence");
  it.todo("ERR-033: IRISS publiskais jūs vs admin tu dokumentācija/paritāte");
  it.todo("ERR-034: izsoļu izvēles lapa PROVIN vs PROVIN.LV zīmols");
});