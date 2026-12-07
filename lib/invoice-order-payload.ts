/** Rēķina HTML/PDF ievade (bez ģenerēšanas, lai neveidotu ciklu ar B2B top-up). */

export type InvoiceOrderPayload = {
  id: string;
  created: number;
  amountTotal: number;
  currency: string | null;
  customerEmail: string | null;
  customerDetailsEmail: string | null;
  vin: string | null;
  customerName?: string | null;
  customerPhone?: string | null;
  companyName?: string | null;
  companyReg?: string | null;
  companyAddress?: string | null;
  /** Formāts PRV-YYYY-XXXX vai IRS-YYYY-XXXX (B2B top-up). */
  invoiceNumber: string;
  /** IRISS maka papildināšana: bez VIN, bez PVN rindām. */
  variant?: "b2b_topup";
};