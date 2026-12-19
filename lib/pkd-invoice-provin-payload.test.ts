import { describe, expect, it } from "vitest";
import { parseAmountEurToCents, paymentDueText, pkdInputToProvinInvoicePayload, splitRegAndVat } from "@/lib/pkd-invoice-provin-payload";

const base = {
  invoiceNumber: "PKD-2026-010",
  invoiceDate: "19.12.2026.",
  paymentDue: "5 dienas (līdz 24.12.2026.)",
  serviceDescription: "Transportlīdzekļa vēstures pārbaude - PROVIN Business.\nMercedes-Benz GLS 400, VIN: W1N1679231A531288.",
  amountEur: "69.99",
  supplierName: "Nils Valainis",
  supplierReg: "09118711109, PVN reģ. Nr. LV09118711109",
  supplierAddress: "Tukums",
  supplierBank: "A/S Industra Bank",
  supplierSwift: "MULTLV2X",
  supplierBankAccount: "LV00TEST0000000000000",
  supplierEmail: "info@provin.lv",
  supplierPhone: "+371 29 502 039",
  recipientCompany: 'SIA "CarBuy"',
  recipientReg: "54103129111, PVN reģ. Nr. LV54103129111",
  recipientAddress: "Dārzciema iela 58, Rīga, LV-1073",
};

describe("PKD rēķins PROVIN dizainā", () => {
  it("summa ar punktu vai komatu", () => {
    expect(parseAmountEurToCents("69.99")).toBe(6999);
    expect(parseAmountEurToCents("69,99 €")).toBe(6999);
    expect(parseAmountEurToCents("abc")).toBeNull();
  });
  it("termiņš kā datums", () => {
    expect(paymentDueText("24.12.2026.")).toBe("Līdz 24.12.2026");
    expect(paymentDueText("14 dienas")).toBe("14 dienas");
  });
  it("reģ. nr. un PVN nr. atdala", () => {
    expect(splitRegAndVat("54103129111, PVN reģ. Nr. LV54103129111")).toEqual({ reg: "54103129111", vat: "LV54103129111" });
    expect(splitRegAndVat("5492391545")).toEqual({ reg: "5492391545", vat: null });
  });
  it("veido neapmaksātu rēķinu ar termiņu un bankas rekvizītiem", () => {
    const p = pkdInputToProvinInvoicePayload(base)!;
    expect(p.amountTotal).toBe(6999);
    expect(p.companyVat).toBe("LV54103129111");
    expect(p.manual?.paymentText).toBe("5 dienas (līdz 24.12.2026.)");
    expect(p.manual?.title).toBe("Transportlīdzekļa vēstures pārbaude - PROVIN Business.");
    expect(p.manual?.sellerReg).toBe("09118711109");
    expect(p.manual?.bankLines.join(" ")).toContain("Rēķins PKD-2026-010");
  });
});
