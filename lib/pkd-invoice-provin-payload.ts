import type { InvoiceOrderPayload } from "@/lib/generate-invoice-html";
import type { PkdCommissionInvoiceInput } from "@/lib/pkd-commission-invoice-pdf";

/** «69.99» / «69,99» / «1 234,50» -> centi; nederīgs -> null. */
export function parseAmountEurToCents(raw: string): number | null {
  const s = raw.replace(/\s| |€|EUR/gi, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  return Math.round(Number(s) * 100);
}

/** «24.12.2026.» -> «Līdz 24.12.2026»; cits teksts paliek kā ievadīts. */
export function paymentDueText(raw: string): string {
  const t = raw.trim();
  const m = t.match(/^(\d{1,2}\.\d{1,2}\.\d{4})\.?$/);
  return m ? `Līdz ${m[1]}` : t;
}

/** «54103129111, PVN reģ. Nr. LV54103129111» -> reģ. nr. un PVN nr. atsevišķi. */
export function splitRegAndVat(raw: string): { reg: string; vat: string | null } {
  const m = raw.match(/^(.*?)[,;]?\s*PVN[^A-Z0-9]*(?:reģ\.?\s*)?(?:nr\.?\s*)?:?\s*([A-Z]{2}[0-9A-Z]{6,14})\s*$/i);
  if (m) return { reg: m[1].trim().replace(/[,;]\s*$/, ""), vat: m[2].toUpperCase() };
  return { reg: raw.trim(), vat: null };
}

/**
 * Admina «Rēķini» (PKD) ievade -> PROVIN rēķina PDF dati (tas pats dizains, ko klienti saņem pēc apmaksas).
 * Apraksta pirmā rinda = virsraksts, pārējās = apakšrinda.
 */
export function pkdInputToProvinInvoicePayload(input: PkdCommissionInvoiceInput): InvoiceOrderPayload | null {
  const cents = parseAmountEurToCents(input.amountEur);
  if (cents == null) return null;
  const descLines = input.serviceDescription
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);
  const title = descLines[0] ?? "";
  const sub = descLines.slice(1).join("  ·  ");
  const buyer = splitRegAndVat(input.recipientReg);
  const seller = splitRegAndVat(input.supplierReg);
  const bankLines = [
    `Saņēmējs: ${input.supplierName}`,
    `Banka: ${input.supplierBank}${input.supplierSwift ? `, SWIFT ${input.supplierSwift}` : ""}`,
    `Konts: ${input.supplierBankAccount}`,
    `Maksājuma mērķis: Rēķins ${input.invoiceNumber}`,
  ];
  return {
    id: input.invoiceNumber,
    created: Math.floor(Date.now() / 1000),
    amountTotal: cents,
    currency: "eur",
    customerEmail: null,
    customerDetailsEmail: null,
    vin: null,
    companyName: input.recipientCompany,
    companyReg: buyer.reg || null,
    companyVat: buyer.vat,
    companyAddress: input.recipientAddress,
    invoiceNumber: input.invoiceNumber,
    manual: {
      dateText: input.invoiceDate.replace(/\.$/, ""),
      paymentText: paymentDueText(input.paymentDue),
      title,
      sub,
      sellerName: input.supplierName,
      sellerReg: seller.reg,
      sellerAddress: input.supplierAddress,
      bankLines,
    },
  };
}
