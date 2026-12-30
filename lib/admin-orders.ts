import "server-only";
import type { UrgentAddonDoc } from "@/lib/urgent-addon-core";
import { readUrgentAddonDoc } from "@/lib/urgent-addon-store";
import { parseUrgentMetadata, type UrgentOrderInfo } from "@/lib/urgent-order";
import { hasWithdrawalWaiverAck } from "@/lib/email/client-email-contact";
import { checkoutSessionSiteLang } from "@/lib/checkout-session-site-lang";
import { clientLangSignalsFromSession, type ClientLangStoredSignals } from "@/lib/client-lang-detect";

import type Stripe from "stripe";
import { getCompanyLegal } from "@/lib/company";
import { getDemoConsultationDetail, getDemoConsultationRows, getDemoOrderDetail, getDemoOrderRows } from "@/lib/demo-orders";
import {
  getManualOrder,
  isManualOrderId,
  listManualOrders,
  manualOrderListPaymentStatus,
  type ManualOrderRecord,
} from "@/lib/admin-manual-orders";
import {
  isManualOrderPaymentFulfillment,
  MANUAL_ORDER_PAYMENT_FULFILLMENT,
} from "@/lib/manual-order-payment";
import {
  getCachedCheckoutSessionDetail,
  getCachedPaidCheckoutSessions,
} from "@/lib/admin-stripe-cache";
import {
  mergePaidIndexAfterStripeRefresh,
  readStripePaidIndex,
  shouldRefreshStripePaidIndexInBackground,
  shouldRefreshStripePaidIndexSync,
  upsertStripePaidIndexRow,
  writeStripePaidIndex,
} from "@/lib/admin-stripe-paid-index";
import { getStripe } from "@/lib/stripe";
import {
  paymentAdjustmentView,
  stripeClawbackCents,
  type PaymentAdjustmentTone,
  type StripePaymentAdjustment,
} from "@/lib/stripe-payment-adjustments";
import { readStripePaymentAdjustments } from "@/lib/stripe-payment-adjustments-store";
import { parseB2bPackQty } from "@/lib/b2b-partner-orders";
import { isSafeB2bPartnerId } from "@/lib/b2b-partner-account";
import { isOrderUpsellFulfillment } from "@/lib/order-upsell";
import {
  adminAttributionFromStripeMetadata,
  type AdminOrderAttribution,
} from "@/lib/ad-attribution";
import {
  getCheckoutLineFromSession,
  getOrderFieldsFromSession,
  getProvinSelectFieldsFromSession,
  resolveCheckoutSessionAmountTotalCents,
  type CheckoutLineKind,
} from "@/lib/stripe-session";

/** Noklusējums: ieslēgts (lokāli un produkcijā). Izslēgt: `ADMIN_DEMO_ORDERS=0` (vai `false` / `no` / `off`). */
export function isDemoOrdersEnabled(): boolean {
  const v = (process.env.ADMIN_DEMO_ORDERS ?? "").trim().toLowerCase();
  if (v === "0" || v === "false" || v === "no" || v === "off") return false;
  return true;
}

export type AdminOrderRow = {
  id: string;
  created: number;
  amountTotal: number | null;
  currency: string | null;
  paymentStatus: Stripe.Checkout.Session["payment_status"];
  customerEmail: string | null;
  vin: string | null;
  /** Stripe `metadata.checkout_line` (demo rindām var nebūt — tad uzskatām par auditu). */
  checkoutLine?: CheckoutLineKind;
  /** „Kur uzzināja” no Stripe. Tikai admin, ne klienta PDF. */
  heardAbout?: string | null;
  /** First-party ads source on NEW sessions only. Old rows: missing / null = nav datu. */
  attribution?: AdminOrderAttribution | null;
  /** Demonstrācijas pasūtījums (ADMIN_DEMO_ORDERS) */
  isDemo?: boolean;
  /** Admin panelī manuāli izveidots pasūtījums (ne no Stripe) — Summa/Laiks labojami. */
  isManual?: boolean;
  /** Stripe `metadata.fulfillment` (piem. `b2b_pack` = kredītu paka, nav VIN darbs). */
  fulfillment?: string | null;
  partnerId?: string | null;
  /** PROVIN Business poga partnera vietnē (`metadata.partner_ref`, uzskaitei; nav partnera kredīta pasūtījums). */
  partnerRef?: string | null;
  packQty?: number | null;
  companyName?: string | null;
  auditPurpose?: "client" | "internal";
  /** Stripe atmaksa vai strīds (webhook `charge.refunded` / `charge.dispute.*`). */
  paymentAdjustment?: AdminPaymentAdjustment | null;
  /** «Steidzami» piepirkums (Stripe metadata): solītais termiņš un piemaksa, fiksēti pasūtījuma brīdī. */
  urgent?: AdminOrderUrgent | null;
};

/** `autoRefund` - pasūtījums pēc jaunajiem noteikumiem, nokavētu piemaksu drīkst atmaksāt automātiski. */
export type AdminOrderUrgent = {
  deadlineIso: string;
  priceCents: number;
  autoRefund?: true;
  /** Piemaksa samaksāta pēc pasūtījuma (pateicības lapā): savs Stripe maksājums, `amountTotal` to neietver. */
  addon?: { sessionId: string; netCents: number };
};

function adminOrderUrgent(u: UrgentOrderInfo): AdminOrderUrgent {
  return { deadlineIso: u.deadlineIso, priceCents: u.priceCents, ...(u.autoRefund ? { autoRefund: true as const } : {}) };
}

export type AdminPaymentAdjustment = {
  label: string;
  tone: PaymentAdjustmentTone;
  /** Stripe paņemtā summa (atmaksa + zaudēts strīds), centi. Statistikā atņem no summas. */
  clawbackCents: number;
  /** Rēķins jau izrakstīts: vajag kredītrēķinu (to veido Nils). */
  invoiceNeedsCreditNote: boolean;
  /** Audits 20.11: pilnībā atmaksāts vai zaudēts strīds - pasūtījums neskaitās aktīvs (nav «kavē»). */
  fullyReversed?: boolean;
};

/** Audits 20.11: pilnībā atmaksāts vai zaudēts strīds (no `paymentAdjustment`). */
export function adminOrderFullyReversed(row: { paymentAdjustment?: AdminPaymentAdjustment | null }): boolean {
  return row.paymentAdjustment?.fullyReversed === true;
}

export function toAdminPaymentAdjustment(adj: StripePaymentAdjustment | null | undefined): AdminPaymentAdjustment | null {
  const view = paymentAdjustmentView(adj);
  if (!view || !adj) return null;
  return {
    label: view.label,
    tone: view.tone,
    clawbackCents: stripeClawbackCents(adj),
    invoiceNeedsCreditNote: adj.invoiceNeedsCreditNote === true,
    ...(view.fullyReversed ? { fullyReversed: true } : {}),
  };
}

/** Statistikai: summa (ar atsevišķi maksātu «Steidzami» piemaksu) mīnus Stripe atmaksa / zaudēts strīds. */
export function adminOrderNetAmountCents(row: Pick<AdminOrderRow, "amountTotal" | "paymentAdjustment" | "urgent">): number | null {
  if (row.amountTotal == null) return null;
  return Math.max(0, row.amountTotal - (row.paymentAdjustment?.clawbackCents ?? 0)) + (row.urgent?.addon?.netCents ?? 0);
}

type PaymentAdjustmentsDoc = Awaited<ReturnType<typeof readStripePaymentAdjustments>>;

async function readPaymentAdjustmentsSafe(): Promise<PaymentAdjustmentsDoc | null> {
  try {
    return await readStripePaymentAdjustments();
  } catch (err) {
    console.warn("[admin-orders] payment adjustments read failed", err);
    return null;
  }
}

type PaymentOverlays = [PaymentAdjustmentsDoc | null, UrgentAddonDoc | null];

function readPaymentOverlays(): Promise<PaymentOverlays> {
  return Promise.all([
    readPaymentAdjustmentsSafe(),
    readUrgentAddonDoc().catch((err) => {
      console.warn("[admin-orders] urgent addons read failed", err instanceof Error ? err.message : err);
      return null;
    }),
  ]);
}

/** Pievieno atmaksu/strīdu atzīmes un pēc apmaksas piemaksāto «Steidzami». Lasīšanas kļūda nebloķē sarakstu. */
async function withPaymentOverlays<T extends AdminOrderRow>(
  rows: T[],
  overlays: Promise<PaymentOverlays> = readPaymentOverlays(),
): Promise<T[]> {
  const [adjustments, addons] = await overlays;
  return rows.map((r) => {
    const adj = toAdminPaymentAdjustment(adjustments?.bySession[r.id]);
    const paid = addons?.orders[r.id]?.paid;
    if (!adj && !paid) return r;
    return {
      ...r,
      ...(adj ? { paymentAdjustment: adj } : {}),
      ...(paid
        ? {
            urgent: {
              deadlineIso: paid.deadlineIso,
              priceCents: paid.priceCents,
              autoRefund: true as const,
              addon: {
                sessionId: paid.sessionId,
                netCents: Math.max(0, paid.priceCents - stripeClawbackCents(adjustments?.bySession[paid.sessionId])),
              },
            },
          }
        : {}),
    };
  });
}

export type AdminOrderDetail = AdminOrderRow & {
  listingUrl: string | null;
  customerName: string | null;
  companyName?: string | null;
  companyReg?: string | null;
  companyAddress?: string | null;
  /** Stripe „Pērku kā uzņēmums” PVN nr. (`customer_details.tax_ids`). */
  companyVat?: string | null;
  /** Stripe `customer_details.address.country` (ISO-2) - OneAuto RU/BY ierobežojumam. */
  billingCountry?: string | null;
  phone: string | null;
  /** Kā klients vēlas sazināties (no pasūtījuma formas / metadata). */
  contactMethod: string | null;
  notes: string | null;
  /** Avots (TikTok u.c.). Nav klienta komentāra daļa. */
  heardAbout?: string | null;
  customerDetailsEmail: string | null;
  customerDetailsPhone: string | null;
  /** Tavs komentārs apstrādei (vēlāk — saglabāšana DB) */
  internalComment?: string | null;
  /** Pievienotie avoti / atskaites (vēlāk — failu glabātuve) */
  attachments?: { label: string; fileName: string }[];
  /** PROVIN SELECT — no Stripe `metadata` pēc apmaksas. */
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
  /** Stripe `session.locale` - vietnes valoda pasūtot (klienta e-pastu valoda). */
  locale?: string | null;
  /** Stripe `metadata.promo` (piem. `bf2026` - Black Friday dīlera dati). */
  promo?: string | null;
  /** Stripe `metadata.withdrawal_waiver_ack` = «true» - klients checkout piekrita tūlītējai izpildei (līguma rinda e-pastā). */
  withdrawalWaiverAck?: boolean;
  /** Latvijas signāli klienta valodai (tikai valstu kodi un numurzīme; IP adrese netiek glabāta). */
  clientLangSignals?: ClientLangStoredSignals | null;
};

/** Neļauj admin panelim gaidīt Stripe atbildi bezgalīgi (noklusējuma SDK ~80s ir par garu). */
const STRIPE_CHECKOUT_LIST_TIMEOUT_MS = 12_000;
const STRIPE_CHECKOUT_PAGE_SIZE = 100;
/** Līdz ~8000 Checkout sesijām (apmaksātās filtrē pēc lapas). */
const STRIPE_CHECKOUT_MAX_PAGES = 80;

function manualOrderToAdminOrderRow(rec: ManualOrderRecord): AdminOrderRow {
  return {
    id: rec.id,
    created: rec.created,
    amountTotal: rec.amountTotal,
    currency: rec.currency,
    paymentStatus: manualOrderListPaymentStatus(rec),
    customerEmail: null,
    vin: null,
    checkoutLine: rec.checkoutLine ?? "audit",
    isManual: true,
    ...(rec.partnerId ? { partnerId: rec.partnerId } : {}),
    ...(rec.companyName ? { companyName: rec.companyName } : {}),
    ...(rec.auditPurpose ? { auditPurpose: rec.auditPurpose } : {}),
  };
}

function sessionToAdminOrderRow(s: Stripe.Checkout.Session): AdminOrderRow | null {
  if (s.payment_status !== "paid") return null;
  if (isOrderUpsellFulfillment(s.metadata?.fulfillment, s.metadata?.upgrade_of)) return null;
  if (isManualOrderPaymentFulfillment(s.metadata?.fulfillment)) return null;
  const order = getOrderFieldsFromSession(s);
  const partnerRaw = s.metadata?.partner_id?.trim() ?? "";
  const partnerId = isSafeB2bPartnerId(partnerRaw) ? partnerRaw : null;
  return {
    id: s.id,
    created: s.created,
    amountTotal: s.amount_total,
    currency: s.currency?.toUpperCase() ?? null,
    paymentStatus: s.payment_status,
    customerEmail: s.customer_email ?? s.customer_details?.email ?? null,
    vin: order.vin,
    checkoutLine: getCheckoutLineFromSession(s),
    heardAbout: order.heardAbout,
    attribution: adminAttributionFromStripeMetadata(s.metadata),
    fulfillment: s.metadata?.fulfillment?.trim() || null,
    partnerId,
    partnerRef: isSafeB2bPartnerId(s.metadata?.partner_ref?.trim() ?? "") ? s.metadata!.partner_ref!.trim() : null,
    packQty: parseB2bPackQty(s.metadata?.pack_qty),
    companyName: order.companyName,
    ...(() => {
      const u = parseUrgentMetadata(s.metadata);
      return u ? { urgent: adminOrderUrgent(u) } : {};
    })(),
  };
}

/** Visi apmaksātie Stripe Checkout — ar lapošanu (ne tikai pirmās 50–100). */
async function fetchPaidCheckoutSessionsUncached(): Promise<AdminOrderRow[]> {
  const stripe = getStripe();
  const rows: AdminOrderRow[] = [];
  let startingAfter: string | undefined;

  for (let page = 0; page < STRIPE_CHECKOUT_MAX_PAGES; page++) {
    const res = await stripe.checkout.sessions.list(
      {
        limit: STRIPE_CHECKOUT_PAGE_SIZE,
        status: "complete",
        ...(startingAfter ? { starting_after: startingAfter } : {}),
      },
      { timeout: STRIPE_CHECKOUT_LIST_TIMEOUT_MS },
    );
    if (res.data.length === 0) break;
    for (const s of res.data) {
      const row = sessionToAdminOrderRow(s);
      if (row) rows.push(row);
    }
    if (!res.has_more) break;
    startingAfter = res.data[res.data.length - 1]?.id;
    if (!startingAfter) break;
  }

  return rows.sort((a, b) => b.created - a.created);
}

async function refreshStripePaidIndexFromStripe(): Promise<AdminOrderRow[]> {
  const rows = await fetchPaidCheckoutSessionsUncached();
  const current = (await readStripePaidIndex())?.rows ?? [];
  const merged = mergePaidIndexAfterStripeRefresh(rows, current);
  await writeStripePaidIndex(merged);
  return merged;
}

async function resolvePaidCheckoutSessions(): Promise<AdminOrderRow[]> {
  const index = await readStripePaidIndex();
  if (index && index.rows.length > 0 && !shouldRefreshStripePaidIndexSync(index)) {
    if (shouldRefreshStripePaidIndexInBackground(index)) {
      try {
        const { after } = await import("next/server");
        // Atgriež solījumu: `after` tur instanci dzīvu, līdz indekss tiešām ir pārrakstīts.
        after(() =>
          refreshStripePaidIndexFromStripe().catch((err) => {
            console.warn("[admin-orders] background stripe index refresh failed", err);
          }),
        );
      } catch {
        /* test / non-next runtime */
      }
    }
    return index.rows.filter(
      (r) => r.fulfillment !== "order_upsell" && r.fulfillment !== MANUAL_ORDER_PAYMENT_FULFILLMENT,
    );
  }
  return refreshStripePaidIndexFromStripe();
}

export async function listPaidCheckoutSessions(): Promise<AdminOrderRow[]> {
  return getCachedPaidCheckoutSessions(resolvePaidCheckoutSessions);
}

/** Webhook — pievieno/atjaunina vienu rindu indeksā bez pilna Stripe skenējuma. */
export async function upsertPaidCheckoutSessionFromStripe(session: Stripe.Checkout.Session): Promise<void> {
  const row = sessionToAdminOrderRow(session);
  if (row) await upsertStripePaidIndexRow(row);
}

async function ensurePaidIndexHasSession(session: Stripe.Checkout.Session): Promise<void> {
  const row = sessionToAdminOrderRow(session);
  if (!row) return;
  const index = await readStripePaidIndex();
  if (index?.rows.some((r) => r.id === row.id)) return;
  await upsertStripePaidIndexRow(row);
}

const URGENT_LEGAL_TTL_MS = 60_000;
let urgentLegalMemo: { at: number; value: boolean } | null = null;

/**
 * Ja ir vismaz viens reāls apmaksāts Stripe Checkout sesijas ieraksts, bet .env nav pilnu
 * uzņēmuma rekvizītu — admin panelī jāparāda obligāts brīdinājums (pirms mārketinga / Live).
 */
export async function needsUrgentCompanyLegalOnAdmin(): Promise<boolean> {
  if (getCompanyLegal().isComplete) return false;
  if (urgentLegalMemo && Date.now() - urgentLegalMemo.at < URGENT_LEGAL_TTL_MS) {
    return urgentLegalMemo.value;
  }
  const index = await readStripePaidIndex();
  if (index?.rows.some((r) => r.paymentStatus === "paid" && !r.isDemo)) {
    urgentLegalMemo = { at: Date.now(), value: true };
    return true;
  }
  try {
    const stripe = getStripe();
    const res = await stripe.checkout.sessions.list(
      { limit: 1, status: "complete" },
      { timeout: STRIPE_CHECKOUT_LIST_TIMEOUT_MS },
    );
    const value = res.data.some((s) => s.payment_status === "paid");
    urgentLegalMemo = { at: Date.now(), value };
    return value;
  } catch {
    urgentLegalMemo = { at: Date.now(), value: false };
    return false;
  }
}

export async function listAdminOrders(): Promise<{
  rows: AdminOrderRow[];
  stripeError: string | null;
}> {
  let real: AdminOrderRow[] = [];
  let stripeError: string | null = null;
  // Trīs neatkarīgi dokumenti - visus sāk uzreiz (agrāk viens pēc otra: 3 Blob turp-atpakaļ).
  let manualFailed = false;
  const manualP = listManualOrders().catch((err) => {
    console.error("[admin-orders] manual orders read failed", err instanceof Error ? err.message : err);
    manualFailed = true;
    return [] as ManualOrderRecord[];
  });
  const overlaysP = readPaymentOverlays();
  try {
    real = await listPaidCheckoutSessions();
  } catch {
    stripeError =
      "Neizdevās ielādēt pasūtījumus no Stripe. Pārbaudi, vai serverī ir iestatīts STRIPE_SECRET_KEY.";
  }

  const manual: AdminOrderRow[] = (await manualP).map(manualOrderToAdminOrderRow);

  /** Ja Stripe saraksts neizdodas, rādām demo pat tad, ja ADMIN_DEMO_ORDERS=0 — lai admin nav tukšs. */
  const includeDemo = isDemoOrdersEnabled() || stripeError !== null;
  // Lasīšanas kļūda nav «manuālo pasūtījumu nav» - admins to redz.
  if (manualFailed && !stripeError) stripeError = "Neizdevās nolasīt manuālos pasūtījumus - saraksts ir nepilnīgs. Pārlādē lapu.";
  const demo = includeDemo ? (getDemoOrderRows() as AdminOrderRow[]) : [];
  /** Visi apmaksātie Checkout (`audit`, `consultation`, `provin_select`) — PROVIN SELECT arī `/admin/konsultacijas`, bet šeit kopējā plūsma. Paraugi (isDemo) nav piesprausti augšā — tieši starp pārējiem pēc datuma. B2B paka paliek kā informatīva rinda. */
  const rows = [...demo, ...manual, ...(await withPaymentOverlays(real, overlaysP))].sort((a, b) => b.created - a.created);
  return { rows, stripeError };
}

/** Apmaksātas PROVIN SELECT stratēģiskās konsultācijas (`checkout_line=provin_select`). */
export async function listAdminConsultations(): Promise<{
  rows: AdminOrderRow[];
  stripeError: string | null;
}> {
  let real: AdminOrderRow[] = [];
  let stripeError: string | null = null;
  try {
    real = (await listPaidCheckoutSessions()).filter((r) => r.checkoutLine === "provin_select");
  } catch {
    stripeError =
      "Neizdevās ielādēt konsultācijas no Stripe. Pārbaudi, vai serverī ir iestatīts STRIPE_SECRET_KEY.";
  }
  const includeDemo = isDemoOrdersEnabled() || stripeError !== null;
  const demo = includeDemo ? (getDemoConsultationRows() as AdminOrderRow[]) : [];
  const rows = [...demo, ...real].sort((a, b) => b.created - a.created);
  return { rows, stripeError };
}

async function fetchCheckoutSessionDetailUncached(sessionId: string): Promise<AdminOrderDetail | null> {
  if (isManualOrderId(sessionId)) {
    const rec = await getManualOrder(sessionId);
    if (!rec) return null;
    return {
      ...manualOrderToAdminOrderRow(rec),
      listingUrl: null,
      customerName: null,
      phone: null,
      contactMethod: null,
      notes: null,
      customerDetailsEmail: null,
      customerDetailsPhone: null,
      internalComment: null,
      attachments: [],
    };
  }

  const demo = getDemoOrderDetail(sessionId);
  if (demo && isDemoOrdersEnabled()) {
    return demo as AdminOrderDetail;
  }
  const demoConsult = isDemoOrdersEnabled() ? getDemoConsultationDetail(sessionId) : null;
  if (demoConsult) {
    return demoConsult;
  }

  let session: Stripe.Checkout.Session;
  try {
    const stripe = getStripe();
    // `payment_intent.payment_method` - kartes izdevējvalsts klienta valodai (tas pats pieprasījums, bez maksas).
    session = await stripe.checkout.sessions.retrieve(
      sessionId,
      { expand: ["line_items", "payment_intent.payment_method"] },
      { timeout: 10_000 },
    );
  } catch (error) {
    console.error(
      "[admin-orders] checkout.sessions.retrieve failed",
      {
        sessionId,
        stripeSecretKeySet: Boolean(process.env.STRIPE_SECRET_KEY?.trim()),
      },
      error,
    );
    const consultDemo = isDemoOrdersEnabled() ? getDemoConsultationDetail(sessionId) : null;
    if (consultDemo) return consultDemo;
    if (demo && isDemoOrdersEnabled()) return demo as AdminOrderDetail;
    return null;
  }
  if (isManualOrderPaymentFulfillment(session.metadata?.fulfillment)) {
    return null;
  }
  if (session.payment_status !== "paid") {
    return null;
  }
  const order = getOrderFieldsFromSession(session);
  const phone = order.formPhone ?? session.customer_details?.phone ?? null;
  const checkoutLine = getCheckoutLineFromSession(session);
  const select =
    checkoutLine === "provin_select" ? getProvinSelectFieldsFromSession(session) : null;
  void ensurePaidIndexHasSession(session).catch((err) => {
    console.warn("[admin-orders] paid index ensure failed", { sessionId: session.id, err });
  });
  return {
    id: session.id,
    created: session.created,
    amountTotal: resolveCheckoutSessionAmountTotalCents(session) ?? session.amount_total,
    currency: session.currency?.toUpperCase() ?? null,
    paymentStatus: session.payment_status,
    customerEmail: session.customer_email ?? session.customer_details?.email ?? null,
    vin: order.vin,
    checkoutLine,
    fulfillment: session.metadata?.fulfillment?.trim() || null,
    partnerId: isSafeB2bPartnerId(session.metadata?.partner_id?.trim() ?? "")
      ? session.metadata!.partner_id!.trim()
      : null,
    packQty: parseB2bPackQty(session.metadata?.pack_qty),
    listingUrl: order.listingUrl,
    customerName: order.customerName,
    companyName: order.companyName,
    companyReg: order.companyReg,
    companyAddress: order.companyAddress,
    companyVat: order.companyVat,
    billingCountry: session.customer_details?.address?.country?.trim().toUpperCase() || null,
    contactMethod: order.contactMethod,
    phone,
    notes: order.notes,
    heardAbout: order.heardAbout,
    attribution: adminAttributionFromStripeMetadata(session.metadata),
    customerDetailsEmail: session.customer_details?.email ?? null,
    customerDetailsPhone: session.customer_details?.phone ?? null,
    locale: checkoutSessionSiteLang(session),
    promo: session.metadata?.promo?.trim() || null,
    withdrawalWaiverAck: hasWithdrawalWaiverAck(session.metadata),
    ...(() => {
      const u = parseUrgentMetadata(session.metadata);
      return u ? { urgent: adminOrderUrgent(u) } : {};
    })(),
    clientLangSignals: clientLangSignalsFromSession(session),
    ...(select
      ? {
          selectBrandModel: select.selectBrandModel,
          selectProductionYearsDpf: select.selectProductionYearsDpf,
          selectPlannedBudget: select.selectPlannedBudget,
          selectEngineType: select.selectEngineType,
          selectTransmission: select.selectTransmission,
          selectMaxMileage: select.selectMaxMileage,
          selectExteriorColor: select.selectExteriorColor,
          selectInteriorMaterial: select.selectInteriorMaterial,
          selectRequiredEquipment: select.selectRequiredEquipment,
          selectDesiredEquipment: select.selectDesiredEquipment,
        }
      : {}),
  };
}

export async function getCheckoutSessionDetail(sessionId: string): Promise<AdminOrderDetail | null> {
  const order = await getCachedCheckoutSessionDetail(sessionId, () => fetchCheckoutSessionDetailUncached(sessionId));
  if (!order || order.isDemo || order.isManual) return order;
  const [withOverlays] = await withPaymentOverlays([order]);
  return withOverlays ?? order;
}

/** Tikai PROVIN SELECT konsultācijas (apmaksātas); citiem session ID — `null`. */
export async function getConsultationSessionDetail(sessionId: string): Promise<AdminOrderDetail | null> {
  const order = await getCheckoutSessionDetail(sessionId);
  if (!order || order.checkoutLine !== "provin_select") return null;
  return order;
}
