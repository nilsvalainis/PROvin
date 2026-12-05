import { parseAdminOrderAttribution } from "@/lib/ad-attribution";
import type { ClientLangStoredSignals } from "@/lib/client-lang-detect";
import { parseClientLangStoredSignals } from "@/lib/client-lang-detect";
import { stripHeardAboutFromClientNotes } from "@/lib/stripe-session";

/** Servera pasūtījums, serializējams uz klientu (bez server-only importiem). */
export type AdminOrderDetailClientModel = {
  id: string;
  created: number;
  amountTotal: number | null;
  currency: string | null;
  paymentStatus: string;
  customerEmail: string | null;
  customerDetailsEmail: string | null;
  phone: string | null;
  customerDetailsPhone: string | null;
  customerName: string | null;
  contactMethod: string | null;
  vin: string | null;
  listingUrl: string | null;
  notes: string | null;
  /** Iekšēji: kur klients uzzināja par PROVIN. Nav PDF. */
  heardAbout?: string | null;
  /** Jauns pasūtījums: first-party avots. Veciem: nav datu. */
  attribution?: {
    channel: string | null;
    campaign: string | null;
    term: string | null;
    content: string | null;
    firstLanding: string | null;
    lastLanding: string | null;
    landing: string | null;
  } | null;
  internalComment?: string | null;
  attachments?: { label: string; fileName: string }[];
  isDemo?: boolean;
  /** Admin panelī manuāli izveidots pasūtījums (ne no Stripe). */
  isManual?: boolean;
  fulfillment?: string | null;
  partnerId?: string | null;
  partnerCompanyName?: string | null;
  partnerAuditPurpose?: "client" | "internal" | null;
  /** OneAuto licences 9. p.: RU/BY klients - OneAuto netiek izsaukts. */
  oneautoRegionBlocked?: "RU" | "BY" | null;
  /** Stripe `metadata.checkout_line` - MINI vs AUDITS PDF nosaukumam. */
  checkoutLine?: string | null;
  /** Stripe `session.locale` - vietnes valoda pasūtot (klienta PDF / e-pastu noklusētā valoda). */
  locale?: string | null;
  /** Latvijas signāli klienta valodai (valstu kodi, numurzīme). */
  clientLangSignals?: ClientLangStoredSignals | null;
  selectBrandModel?: string | null;
  selectProductionYearsDpf?: string | null;
  selectPlannedBudget?: string | null;
  selectEngineType?: string | null;
  selectTransmission?: string | null;
  selectMaxMileage?: string | null;
  selectExteriorColor?: string | null;
  selectInteriorMaterial?: string | null;
  selectRequiredEquipment?: string | null;
  selectDesiredEquipment?: string | null;
  /** Stripe atmaksa / strīds (piem. „Atmaksāts”, „Strīds”). */
  paymentAdjustmentLabel?: string | null;
  /** Rēķins izrakstīts pirms atmaksas/strīda: kredītrēķins vēl jāveido. */
  invoiceNeedsCreditNote?: boolean;
  /** Pilnībā atmaksāts vai zaudēts strīds (isAdminOrderInactive) - termiņa vietā statuss. */
  fullyReversed?: boolean;
};

function str(v: unknown): string {
  return typeof v === "string" ? v : "";
}

function numOrNull(v: unknown): number | null {
  if (typeof v !== "number" || !Number.isFinite(v)) return null;
  return v;
}

function numOrZero(v: unknown): number {
  if (typeof v !== "number" || !Number.isFinite(v)) return 0;
  return v;
}

function attachmentList(v: unknown): { label: string; fileName: string }[] {
  if (!Array.isArray(v)) return [];
  return v
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const o = item as Record<string, unknown>;
      const label = str(o.label);
      const fileName = str(o.fileName);
      if (!label && !fileName) return null;
      return { label, fileName };
    })
    .filter((x): x is { label: string; fileName: string } => x != null);
}

function paymentAdjustmentFields(raw: unknown): { paymentAdjustmentLabel?: string; invoiceNeedsCreditNote?: true; fullyReversed?: true } {
  if (!raw || typeof raw !== "object") return {};
  const o = raw as Record<string, unknown>;
  const label = str(o.label).trim();
  if (!label) return {};
  return {
    paymentAdjustmentLabel: label,
    ...(o.invoiceNeedsCreditNote === true ? { invoiceNeedsCreditNote: true as const } : {}),
    ...(o.fullyReversed === true ? { fullyReversed: true as const } : {}),
  };
}

/** Normalizē Stripe / demo pasūtījumu props klienta komponentam. */
export function toAdminOrderDetailClientModel(order: Record<string, unknown>): AdminOrderDetailClientModel {
  return {
    id: str(order.id) || "unknown",
    created: numOrZero(order.created),
    amountTotal: numOrNull(order.amountTotal),
    currency: str(order.currency) || null,
    paymentStatus: str(order.paymentStatus) || "unknown",
    customerEmail: str(order.customerEmail) || null,
    customerDetailsEmail: str(order.customerDetailsEmail) || null,
    phone: str(order.phone) || null,
    customerDetailsPhone: str(order.customerDetailsPhone) || null,
    customerName: str(order.customerName) || null,
    contactMethod: str(order.contactMethod) || null,
    vin: str(order.vin) || null,
    listingUrl: str(order.listingUrl) || null,
    notes: stripHeardAboutFromClientNotes(str(order.notes) || null),
    heardAbout: str(order.heardAbout) || null,
    attribution: parseAdminOrderAttribution(order.attribution),
    internalComment: str(order.internalComment) || null,
    attachments: attachmentList(order.attachments),
    isDemo: Boolean(order.isDemo),
    ...paymentAdjustmentFields(order.paymentAdjustment),
    ...(Boolean(order.isManual) ? { isManual: true as const } : {}),
    ...(typeof order.fulfillment === "string" && order.fulfillment.trim()
      ? { fulfillment: order.fulfillment.trim() }
      : {}),
    ...(typeof order.partnerCompanyName === "string" && order.partnerCompanyName.trim()
      ? { partnerCompanyName: order.partnerCompanyName.trim() }
      : {}),
    ...(order.oneautoRegionBlocked === "RU" || order.oneautoRegionBlocked === "BY"
      ? { oneautoRegionBlocked: order.oneautoRegionBlocked }
      : {}),
    ...(typeof order.partnerId === "string" && order.partnerId.trim()
      ? { partnerId: order.partnerId.trim() }
      : {}),
    ...(order.partnerAuditPurpose === "client" || order.partnerAuditPurpose === "internal"
      ? { partnerAuditPurpose: order.partnerAuditPurpose }
      : {}),
    ...(typeof order.checkoutLine === "string" && order.checkoutLine.trim()
      ? { checkoutLine: order.checkoutLine.trim() }
      : {}),
    ...(str(order.locale).trim() ? { locale: str(order.locale).trim().toLowerCase() } : {}),
    ...(() => {
      const sig = parseClientLangStoredSignals(order.clientLangSignals);
      return sig ? { clientLangSignals: sig } : {};
    })(),
    selectBrandModel: str(order.selectBrandModel) || null,
    selectProductionYearsDpf: str(order.selectProductionYearsDpf) || null,
    selectPlannedBudget: str(order.selectPlannedBudget) || null,
    selectEngineType: str(order.selectEngineType) || null,
    selectTransmission: str(order.selectTransmission) || null,
    selectMaxMileage: str(order.selectMaxMileage) || null,
    selectExteriorColor: str(order.selectExteriorColor) || null,
    selectInteriorMaterial: str(order.selectInteriorMaterial) || null,
    selectRequiredEquipment: str(order.selectRequiredEquipment) || null,
    selectDesiredEquipment: str(order.selectDesiredEquipment) || null,
  };
}
