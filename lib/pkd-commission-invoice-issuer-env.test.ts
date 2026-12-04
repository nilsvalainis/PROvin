import { afterEach, describe, expect, it, vi } from "vitest";
import {
  fallbackPkdCommissionInvoiceDraft,
  missingPkdIssuerFields,
  pkdIssuerFromEnv,
  PKD_ISSUER_ENV,
} from "@/lib/pkd-commission-invoice-store";

const EMPTY = { supplierReg: "", supplierAddress: "", supplierBankAccount: "", supplierPhone: "" };

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("PKD rēķina izdevēja rekvizīti no env (repo publisks)", () => {
  it("bez env - tukši lauki un saraksts ar trūkstošajiem env nosaukumiem", () => {
    for (const k of Object.values(PKD_ISSUER_ENV)) vi.stubEnv(k, "");
    expect(pkdIssuerFromEnv()).toEqual({ regNo: "", address: "", iban: "", phone: "" });
    const d = fallbackPkdCommissionInvoiceDraft("PKD-2026-009");
    expect(d?.supplierReg).toBe("");
    expect(d?.supplierBankAccount).toBe("");
    expect(missingPkdIssuerFields(EMPTY)).toEqual([
      "PKD_ISSUER_REG_NO",
      "PKD_ISSUER_ADDRESS",
      "PKD_ISSUER_IBAN",
      "PKD_ISSUER_PHONE",
    ]);
  });

  it("ar env - jauns melnraksts ņem vērtības no env, trūkstošo nav", () => {
    vi.stubEnv("PKD_ISSUER_REG_NO", " 00000000000 ");
    vi.stubEnv("PKD_ISSUER_ADDRESS", "Testa iela 1, Rīga");
    vi.stubEnv("PKD_ISSUER_IBAN", "LV00TEST0000000000000");
    vi.stubEnv("PKD_ISSUER_PHONE", "+37120000001");
    const d = fallbackPkdCommissionInvoiceDraft("PKD-2026-009");
    expect(d?.supplierReg).toBe("00000000000");
    expect(d?.supplierAddress).toBe("Testa iela 1, Rīga");
    expect(d?.supplierBankAccount).toBe("LV00TEST0000000000000");
    expect(d?.supplierPhone).toBe("+37120000001");
    expect(missingPkdIssuerFields(EMPTY)).toEqual([]);
  });

  it("saglabātā melnrakstā aizpildīts lauks nav «nav iestatīts», pat ja env nav", () => {
    for (const k of Object.values(PKD_ISSUER_ENV)) vi.stubEnv(k, "");
    expect(
      missingPkdIssuerFields({ supplierReg: "x", supplierAddress: "y", supplierBankAccount: "", supplierPhone: "z" }),
    ).toEqual(["PKD_ISSUER_IBAN"]);
  });
});
