import type { CheckoutLineKind } from "@/lib/stripe-session";
import { parseAuditResultColor } from "@/lib/admin-audit-result-color";
import { parseAdminOrderIngest, type AdminOrderIngest } from "@/lib/admin-mobile-ingest";
import { parseOrderAdminNote, type OrderAdminNote } from "@/lib/order-admin-note";
import { parseCtrTodoRow, type CtrTodoRow } from "@/lib/checkthisreg-task";

/**
 * RSC → client `AdminOrdersTable`: tikai string | number | null | boolean (bez Date, Decimal, Stripe instancēm).
 * Nav `server-only` — tipu var droši importēt klienta komponentā.
 */
export type SerializedAdminOrderTableRow = {
  id: string;
  created: number;
  amountTotal: number | null;
  currency: string | null;
  paymentStatus: string;
  customerName: string | null;
  customerEmail: string | null;
  customerPhone: string | null;
  vin: string | null;
  /** CSDD „Marka, modelis” — kad ievadīts darba zonā. */
  makeModel: string | null;
  /** Kur klients uzzināja. Tukšs, kamēr Stripe indekss vēl nav atsvaidzināts. */
  heardAbout?: string | null;
  /** 48 h termiņš atzīmēts kā izpildīts (servera persistents). */
  auditComplete?: boolean;
  /** «Izpildīts» apzināti noņemts; pilnībā atmaksāts pasūtījums tad paliek aktīvs. */
  reopened?: boolean;
  /** Piepirkuma apmaksas brīdis. 48 h skaita no šī, nevis no pirmā pasūtījuma. */
  deadlineFromUnix?: number;
  /** Saraksta kārtošana. Piepirkums paceļ vecu pasūtījumu starp neizpildītajiem. */
  activityUnix?: number;
  /** Piem. "Piepirkums 24,99 € + 75,00 €". */
  upsellBadge?: string | null;
  /** Operātora audita rezultāta krāsa (zaļš / oranžs / sarkans) — reklāmas grupēšanai. */
  auditResultColor?: "green" | "orange" | "red" | null;
  /** Ja ir, tabula var novirzīt „Atvērt” uz `/admin/konsultacijas` PROVIN SELECT sesijām. */
  checkoutLine?: CheckoutLineKind;
  isDemo?: boolean;
  /** Manuāli izveidots pasūtījums — tabulā Summa/Laiks ir labojami. */
  isManual?: boolean;
  partnerId?: string | null;
  partnerCompanyName?: string | null;
  /** Rēķina uzņēmums - tikai meklēšanai, nav partnera pazīme. */
  companyName?: string | null;
  partnerAuditPurpose?: "client" | "internal" | null;
  /** Partnera piezīmes (partner_id=…) — B2B VIN izcelšanai, ja lauki vēl nav indeksā. */
  notes?: string | null;
  /** Kredītu paka: informatīva rinda, nav atverams pasūtījums. */
  isB2bPack?: boolean;
  /** Partnera maka papildinājums (Stripe), ne VIN darbs. */
  isB2bTopup?: boolean;
  packQty?: number | null;
  invoicePdfUrl: string | null;
  /** „Atkārtots VIN”: cik citos darbos (pasūtījumi, ātrie vērtējumi) šis VIN jau ir. */
  repeatVin?: number;
  /** Klienta kartīte: iepriekšējie pasūtījumi ar to pašu e-pastu. */
  clientOrders?: { id: string; created: number; vin: string | null; amountTotal: number | null; currency: string | null }[];
  /** Stripe atmaksa / strīds: īss teksts („Atmaksāts”, „Strīds”). */
  paymentAdjustmentLabel?: string;
  paymentAdjustmentTone?: "refund" | "dispute";
  /** Audits 20.11: pilnībā atmaksāts / zaudēts strīds - nav aktīvs, nekavē. */
  fullyReversed?: boolean;
  /** Dīlera datu ielases problēma («Nav VIN», «Dīlera ielase: kļūda» u.c.) - sarkana atzīme. */
  dealerJobAlert?: string;
  /** Izsoļu arhīva piedāvājuma statuss (Nils 23.11): «Gaida klienta izvēli», «Izvēlējās atmaksu» (sarkans) u.c. */
  archiveStatus?: { label: string; tone: "wait" | "todo" | "alert" | "done" | "muted" };
  /** Telefona saraksts: ielases indikācija (dīlera darbs vai VIN SCAN). */
  ingest?: AdminOrderIngest;
  /** Iekšēja admina piezīme - krāsains punkts pie klienta (tikai adminā). */
  adminNote?: OrderAdminNote;
  /** «Jāpasūta CheckThisReg» (28.11 makets C): auto nosaukums ātrajai saitei. */
  ctrTodo?: CtrTodoRow;
  /** «Steidzami» piepirkums: solītais termiņš (ISO) - žetons «STEIDZAMI» ar atpakaļskaitīšanu, saraksta augšā. */
  urgentDeadlineIso?: string;
  /** Piemaksa atmaksāta automātiski (cron). */
  urgentRefunded?: boolean;
};

type RowInput = {
  id: unknown;
  created: unknown;
  amountTotal: unknown;
  currency: unknown;
  paymentStatus: unknown;
  customerName?: unknown;
  customerEmail: unknown;
  customerPhone?: unknown;
  vin: unknown;
  makeModel?: unknown;
  heardAbout?: unknown;
  auditComplete?: unknown;
  reopened?: unknown;
  deadlineFromUnix?: unknown;
  activityUnix?: unknown;
  upsellBadge?: unknown;
  auditResultColor?: unknown;
  checkoutLine?: unknown;
  isDemo?: unknown;
  isManual?: unknown;
  partnerId?: unknown;
  partnerCompanyName?: unknown;
  companyName?: unknown;
  partnerAuditPurpose?: unknown;
  notes?: unknown;
  isB2bPack?: unknown;
  isB2bTopup?: unknown;
  fulfillment?: unknown;
  packQty?: unknown;
  invoicePdfUrl?: unknown;
  repeatVin?: unknown;
  clientOrders?: unknown;
  paymentAdjustment?: unknown;
  dealerJobAlert?: unknown;
  archiveStatus?: unknown;
  ingest?: unknown;
  adminNote?: unknown;
  ctrTodo?: unknown;
  urgent?: unknown;
  urgentRefunded?: unknown;
};

function paymentAdjustmentFields(
  raw: unknown,
): Pick<SerializedAdminOrderTableRow, "paymentAdjustmentLabel" | "paymentAdjustmentTone" | "fullyReversed"> {
  if (!raw || typeof raw !== "object") return {};
  const o = raw as Record<string, unknown>;
  const label = typeof o.label === "string" ? o.label.trim() : "";
  if (!label) return {};
  return {
    paymentAdjustmentLabel: label,
    paymentAdjustmentTone: o.tone === "dispute" ? "dispute" : "refund",
    ...(o.fullyReversed === true ? { fullyReversed: true } : {}),
  };
}

function optionalCheckoutLine(o: RowInput): CheckoutLineKind | undefined {
  const c = o.checkoutLine;
  if (
    c === "audit" ||
    c === "consultation" ||
    c === "provin_select" ||
    c === "mini" ||
    c === "premium" ||
    c === "dealer" ||
    c === "business"
  ) {
    return c;
  }
  return undefined;
}

function urgentFields(raw: unknown, refunded: unknown): Pick<SerializedAdminOrderTableRow, "urgentDeadlineIso" | "urgentRefunded"> {
  if (!raw || typeof raw !== "object") return {};
  const iso = (raw as { deadlineIso?: unknown }).deadlineIso;
  if (typeof iso !== "string" || !Number.isFinite(Date.parse(iso))) return {};
  return { urgentDeadlineIso: iso, ...(refunded === true ? { urgentRefunded: true } : {}) };
}

export function serializeAdminOrderTableRows(rows: RowInput[]): SerializedAdminOrderTableRow[] {
  return rows.map((o) => {
    const createdRaw = o.created;
    const created =
      typeof createdRaw === "number" && Number.isFinite(createdRaw)
        ? Math.trunc(createdRaw)
        : typeof createdRaw === "string"
          ? Math.trunc(Number(createdRaw)) || 0
          : 0;
    const amt = o.amountTotal;
    const amountTotal =
      amt == null || amt === undefined ? null : Number(amt);
    const amountOk = amountTotal != null && Number.isFinite(amountTotal) ? amountTotal : null;
    const checkoutLine = optionalCheckoutLine(o);
    const deadlineRaw = o.deadlineFromUnix;
    const deadlineFromUnix =
      typeof deadlineRaw === "number" && Number.isFinite(deadlineRaw) && deadlineRaw > 0
        ? Math.trunc(deadlineRaw)
        : undefined;
    const activityRaw = o.activityUnix;
    const activityUnix =
      typeof activityRaw === "number" && Number.isFinite(activityRaw) && activityRaw > 0
        ? Math.trunc(activityRaw)
        : undefined;
    const upsellBadge =
      typeof o.upsellBadge === "string" && o.upsellBadge.trim() ? o.upsellBadge.trim() : undefined;
    return {
      id: String(o.id ?? ""),
      created,
      amountTotal: amountOk,
      currency: o.currency == null || o.currency === undefined ? null : String(o.currency),
      paymentStatus: String(o.paymentStatus ?? "unknown"),
      customerName:
        o.customerName == null || o.customerName === undefined ? null : String(o.customerName),
      customerEmail:
        o.customerEmail == null || o.customerEmail === undefined ? null : String(o.customerEmail),
      customerPhone:
        o.customerPhone == null || o.customerPhone === undefined ? null : String(o.customerPhone),
      vin: o.vin == null || o.vin === undefined ? null : String(o.vin),
      makeModel:
        o.makeModel == null || o.makeModel === undefined || !String(o.makeModel).trim()
          ? null
          : String(o.makeModel).trim(),
      heardAbout:
        o.heardAbout == null || o.heardAbout === undefined || !String(o.heardAbout).trim()
          ? null
          : String(o.heardAbout).trim(),
      ...(Boolean(o.auditComplete) ? { auditComplete: true as const } : {}),
      ...(o.reopened === true ? { reopened: true as const } : {}),
      ...urgentFields(o.urgent, o.urgentRefunded),
      ...(Array.isArray(o.clientOrders) && o.clientOrders.length > 0
        ? { clientOrders: o.clientOrders as SerializedAdminOrderTableRow["clientOrders"] }
        : {}),
      ...(typeof o.repeatVin === "number" && o.repeatVin > 0 ? { repeatVin: Math.trunc(o.repeatVin) } : {}),
      ...(deadlineFromUnix ? { deadlineFromUnix } : {}),
      ...(activityUnix ? { activityUnix } : {}),
      ...(upsellBadge ? { upsellBadge } : {}),
      ...(parseAuditResultColor(o.auditResultColor)
        ? { auditResultColor: parseAuditResultColor(o.auditResultColor)! }
        : {}),
      ...(checkoutLine ? { checkoutLine } : {}),
      ...(Boolean(o.isDemo) ? { isDemo: true as const } : {}),
      ...(Boolean(o.isManual) ? { isManual: true as const } : {}),
      ...(typeof o.partnerId === "string" && o.partnerId.trim()
        ? { partnerId: o.partnerId.trim() }
        : {}),
      ...(typeof o.partnerCompanyName === "string" && o.partnerCompanyName.trim()
        ? { partnerCompanyName: o.partnerCompanyName.trim() }
        : {}),
      ...(typeof o.companyName === "string" && o.companyName.trim() ? { companyName: o.companyName.trim() } : {}),
      ...(o.partnerAuditPurpose === "client" || o.partnerAuditPurpose === "internal"
        ? { partnerAuditPurpose: o.partnerAuditPurpose }
        : {}),
      ...(typeof o.notes === "string" && o.notes.trim() ? { notes: o.notes.trim() } : {}),
      ...(Boolean(o.isB2bPack) ? { isB2bPack: true as const } : {}),
      ...(Boolean(o.isB2bTopup) || o.fulfillment === "b2b_wallet_topup" ? { isB2bTopup: true as const } : {}),
      ...(typeof o.packQty === "number" && Number.isFinite(o.packQty) && o.packQty > 0
        ? { packQty: Math.trunc(o.packQty) }
        : {}),
      ...paymentAdjustmentFields(o.paymentAdjustment),
      ...(typeof o.dealerJobAlert === "string" && o.dealerJobAlert.trim()
        ? { dealerJobAlert: o.dealerJobAlert.trim().slice(0, 60) }
        : {}),
      ...(() => {
        const a = o.archiveStatus as { label?: unknown; tone?: unknown } | null | undefined;
        const tones = ["wait", "todo", "alert", "done", "muted"] as const;
        return a && typeof a.label === "string" && a.label.trim() && tones.includes(a.tone as (typeof tones)[number])
          ? { archiveStatus: { label: a.label.trim().slice(0, 60), tone: a.tone as (typeof tones)[number] } }
          : {};
      })(),
      ...(() => {
        const ingest = parseAdminOrderIngest(o.ingest);
        return ingest ? { ingest } : {};
      })(),
      ...(() => {
        const adminNote = parseOrderAdminNote(o.adminNote);
        return adminNote ? { adminNote } : {};
      })(),
      ...(() => {
        const ctrTodo = parseCtrTodoRow(o.ctrTodo);
        return ctrTodo ? { ctrTodo } : {};
      })(),
      invoicePdfUrl:
        o.invoicePdfUrl == null || o.invoicePdfUrl === undefined ? null : String(o.invoicePdfUrl),
    };
  });
}
