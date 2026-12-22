/** Pircēja rekvizīti rēķinā (B2B uzņēmums vai B2C persona). */

export type InvoiceBuyerFields = {
  companyName: string | null;
  companyReg: string | null;
  companyAddress: string | null;
  /** PVN nr. no pasūtīšanas formas vai Stripe „Pērku kā uzņēmums” (neobligāts). */
  companyVat?: string | null;
  contactName: string | null;
  email: string | null;
  phone: string | null;
};

const COMPANY_NAME_MAX = 200;
const COMPANY_REG_MAX = 32;
const COMPANY_ADDRESS_MAX = 300;
const COMPANY_VAT_MAX = 64;

function clip(value: string | null | undefined, max: number): string | null {
  const t = value?.trim() ?? "";
  if (!t) return null;
  return t.slice(0, max);
}

/** Stripe `billing_address_collection: auto` bieži savāc tikai valsti - viens «LV» nav pircēja adrese. */
function addressOrNull(value: string | null | undefined): string | null {
  const t = clip(value, COMPANY_ADDRESS_MAX);
  return t && /^[A-Z]{2}$/.test(t) ? null : t;
}

export function normalizeInvoiceBuyer(input: {
  companyName?: string | null;
  companyReg?: string | null;
  companyAddress?: string | null;
  companyVat?: string | null;
  contactName?: string | null;
  email?: string | null;
  phone?: string | null;
}): InvoiceBuyerFields {
  return {
    companyName: clip(input.companyName, COMPANY_NAME_MAX),
    companyReg: clip(input.companyReg, COMPANY_REG_MAX),
    companyAddress: addressOrNull(input.companyAddress),
    companyVat: clip(input.companyVat, COMPANY_VAT_MAX),
    contactName: clip(input.contactName, COMPANY_NAME_MAX),
    email: clip(input.email, 254),
    phone: clip(input.phone, 40),
  };
}

/** Stripe Checkout `metadata` atslēgas pircēja rekvizītiem. */
export function invoiceBuyerMetadataFromUnknown(raw: {
  companyName?: unknown;
  companyReg?: unknown;
  companyAddress?: unknown;
  companyVat?: unknown;
}): Record<string, string> {
  return invoiceBuyerMetadata({
    companyName: typeof raw.companyName === "string" ? raw.companyName : null,
    companyReg: typeof raw.companyReg === "string" ? raw.companyReg : null,
    companyAddress: typeof raw.companyAddress === "string" ? raw.companyAddress : null,
    companyVat: typeof raw.companyVat === "string" ? raw.companyVat : null,
  });
}

export function invoiceBuyerMetadata(input: {
  companyName?: string | null;
  companyReg?: string | null;
  companyAddress?: string | null;
  companyVat?: string | null;
}): Record<string, string> {
  const buyer = normalizeInvoiceBuyer(input);
  const out: Record<string, string> = {};
  if (buyer.companyName) out.company_name = buyer.companyName;
  if (buyer.companyReg) out.company_reg = buyer.companyReg;
  if (buyer.companyAddress) out.company_address = buyer.companyAddress;
  if (buyer.companyVat) out.company_vat = buyer.companyVat;
  return out;
}

export function invoiceBuyerLines(buyer: InvoiceBuyerFields): string[] {
  const lines: string[] = [];
  if (buyer.companyName) lines.push(buyer.companyName);
  if (buyer.companyReg) lines.push(`Reģ. nr.: ${buyer.companyReg}`);
  if (buyer.companyVat) lines.push(`PVN nr.: ${buyer.companyVat}`);
  if (buyer.companyAddress) lines.push(buyer.companyAddress);
  if (buyer.contactName && buyer.contactName !== buyer.companyName) {
    lines.push(buyer.contactName);
  }
  if (buyer.email) lines.push(buyer.email);
  if (buyer.phone) lines.push(buyer.phone);
  return lines;
}

const REPLACES_NOTE_MAX = 300;

/** Admina saglabāts pircēja rekvizītu pārraksts (orderEdits.invoiceBuyer) - labo jau izrakstītu rēķinu pēc fakta. */
export type InvoiceBuyerOverride = {
  companyName: string;
  companyReg: string | null;
  companyAddress: string | null;
  replacesInvoiceNote: string | null;
};

/** Stingra parsēšana. Bez uzņēmuma nosaukuma -> null (pārraksts neeksistē). */
export function parseInvoiceBuyerOverride(v: unknown): InvoiceBuyerOverride | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const str = (x: unknown) => (typeof x === "string" ? x : null);
  const companyName = clip(str(o.companyName), COMPANY_NAME_MAX);
  if (!companyName) return null;
  return {
    companyName,
    companyReg: clip(str(o.companyReg), COMPANY_REG_MAX),
    companyAddress: clip(str(o.companyAddress), COMPANY_ADDRESS_MAX),
    replacesInvoiceNote: clip(str(o.replacesInvoiceNote), REPLACES_NOTE_MAX),
  };
}

/**
 * Ja melnrakstā ir invoiceBuyer ar uzņēmuma nosaukumu - pārraksta pircēja uzņēmuma laukus.
 * customerName paliek kontaktpersona; rēķina numurs un pārējais netiek aiztikts.
 */
export function applyInvoiceBuyerOverride<
  T extends {
    companyName?: string | null;
    companyReg?: string | null;
    companyAddress?: string | null;
    companyVat?: string | null;
    replacesInvoiceNote?: string | null;
  },
>(order: T, draft: { orderEdits?: { invoiceBuyer?: unknown } | null } | null | undefined): T {
  const ov = parseInvoiceBuyerOverride(draft?.orderEdits?.invoiceBuyer);
  if (!ov) return order;
  return {
    ...order,
    /** Pārrakstīts uzņēmums - Stripe PVN nr. var piederēt citam uzņēmumam, tāpēc to nerāda. */
    ...("companyVat" in order ? { companyVat: null } : {}),
    companyName: ov.companyName,
    companyReg: ov.companyReg,
    companyAddress: ov.companyAddress,
    replacesInvoiceNote: ov.replacesInvoiceNote,
  };
}

export function invoiceReplacesNoteLine(note: string | null | undefined): string | null {
  const t = clip(note, REPLACES_NOTE_MAX);
  return t ? `Šis rēķins aizstāj iepriekš izrakstīto rēķinu: ${t}` : null;
}
