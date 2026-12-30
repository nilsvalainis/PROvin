/**
 * «Steidzami» piemaksa PĒC apmaksas (pateicības lapa, Nils 30.12): atsevišķs Stripe maksājums, piesaistīts sākotnējam
 * pasūtījumam. Tīrā daļa: Stripe metadata, vienīgā dokumenta forma, kam piedāvāt.
 *
 * `fulfillment=urgent_addon` + `upgrade_of` = sākotnējā sesija: visi saraksti jau zina, ka tas nav jauns pasūtījums.
 */
import { CLIENT_LINK_FULFILLMENT } from "@/lib/client-link";
import { isDealerDataAutoFetchOrder } from "@/lib/dealer-data-job-types";
import { URGENT_ADDON_FULFILLMENT } from "@/lib/urgent-addon-fulfillment";
import { urgentStripeMetadata, type UrgentProduct, type UrgentQuote } from "@/lib/urgent-order";

export type UrgentAddonPending = { sessionId: string; url: string; deadlineIso: string; priceCents: number; expiresAtMs: number };
export type UrgentAddonPaid = { sessionId: string; deadlineIso: string; priceCents: number; paidAt: string };
export type UrgentAddonEntry = { pending?: UrgentAddonPending; paid?: UrgentAddonPaid };
export type UrgentAddonDoc = { v: 1; orders: Record<string, UrgentAddonEntry> };

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => Boolean(v) && typeof v === "object" && !Array.isArray(v);

function parseBase(raw: unknown): { sessionId: string; deadlineIso: string; priceCents: number } | null {
  if (!isRec(raw)) return null;
  const { sessionId, deadlineIso, priceCents } = raw;
  if (typeof sessionId !== "string" || !sessionId.startsWith("cs_")) return null;
  if (typeof deadlineIso !== "string" || !Number.isFinite(Date.parse(deadlineIso))) return null;
  if (typeof priceCents !== "number" || !Number.isInteger(priceCents) || priceCents <= 0) return null;
  return { sessionId, deadlineIso, priceCents };
}

/** `null` = dokumenta vēl nav. Nepazīstamu formu met kļūdā, nevis uzskata par «neviens nav maksājis». */
export function parseUrgentAddonDoc(raw: unknown | null): UrgentAddonDoc {
  if (raw === null) return { v: 1, orders: {} };
  if (!isRec(raw) || raw.v !== 1 || !isRec(raw.orders)) throw new Error("urgent_addon_doc_shape");
  const orders: UrgentAddonDoc["orders"] = {};
  for (const [parent, entry] of Object.entries(raw.orders)) {
    if (!isRec(entry)) throw new Error("urgent_addon_doc_shape");
    const out: UrgentAddonEntry = {};
    if (entry.paid !== undefined) {
      const b = parseBase(entry.paid);
      const paidAt = (entry.paid as Rec | null)?.paidAt;
      if (!b || typeof paidAt !== "string") throw new Error("urgent_addon_doc_shape");
      out.paid = { ...b, paidAt };
    }
    const p = parseBase(entry.pending);
    const pend = entry.pending as Rec | undefined;
    if (p && typeof pend?.url === "string" && typeof pend.expiresAtMs === "number") {
      out.pending = { ...p, url: pend.url, expiresAtMs: pend.expiresAtMs };
    }
    orders[parent] = out;
  }
  return { v: 1, orders };
}

/** Vecas neapmaksātas sesijas dokumentā nekrājas; apmaksātās paliek vienmēr. */
export function pruneUrgentAddonDoc(doc: UrgentAddonDoc, nowMs: number): UrgentAddonDoc {
  const orders: UrgentAddonDoc["orders"] = {};
  for (const [parent, e] of Object.entries(doc.orders)) {
    const keepPending = e.pending && nowMs - e.pending.expiresAtMs < 24 * 60 * 60 * 1000;
    if (e.paid || keepPending) orders[parent] = { ...(e.paid ? { paid: e.paid } : {}), ...(keepPending ? { pending: e.pending } : {}) };
  }
  return { v: 1, orders };
}

export type UrgentAddonParent = {
  created: number;
  amount_total: number | null;
  payment_status: string;
  metadata: Record<string, string> | null;
};

const AUDIT_LINES = new Set(["premium", "audits", "audit"]);
/** Tikai privāts pasūtījums: B2B, partnera, Business un manuālajiem pasūtījumiem piedāvājuma nav. */
const PRIVATE_FULFILLMENTS = new Set(["", CLIENT_LINK_FULFILLMENT]);

/** Kurš produkts pasūtījumam ir un vai «Steidzami» tam vispār var pielikt. `null` - nepiedāvā. */
export function urgentAddonProduct(parent: UrgentAddonParent): UrgentProduct | null {
  const m = parent.metadata ?? {};
  if (parent.payment_status !== "paid") return null;
  if (m.urgent === "1" || m.upgrade_of || m.partner_id || m.partner_ref) return null;
  if (!PRIVATE_FULFILLMENTS.has((m.fulfillment ?? "").trim())) return null;
  const line = (m.checkout_line ?? "").trim();
  if (isDealerDataAutoFetchOrder({ checkoutLine: line, amountTotalCents: parent.amount_total })) return "dealer";
  return AUDIT_LINES.has(line) ? "audits" : null;
}

/** Klientam solītais parastais termiņš: «24-72 stundu laikā» / «36 stundu laikā». */
const STANDARD_MAX_MS: Record<UrgentProduct, number> = {
  audits: 72 * 60 * 60 * 1000,
  dealer: 36 * 60 * 60 * 1000,
};

/** Par naudu piedāvā tikai to, kas tiešām ir ātrāk par parasto termiņu. */
export function urgentAddonIsFaster(product: UrgentProduct, parentCreatedUnix: number, deadlineIso: string): boolean {
  return Date.parse(deadlineIso) < urgentAddonUsefulUntilMs(product, parentCreatedUnix);
}

export function urgentAddonUsefulUntilMs(product: UrgentProduct, parentCreatedUnix: number): number {
  return parentCreatedUnix * 1000 + STANDARD_MAX_MS[product];
}

/** Rēķina pircējs un klienta dati pāriet no sākotnējā pasūtījuma. */
const COPIED_KEYS = ["company_name", "company_reg", "company_address", "company_vat", "customer_name", "phone", "vin", "ip_country"] as const;

export function urgentAddonStripeMetadata(
  parentSessionId: string,
  parentMetadata: Record<string, string> | null,
  quote: UrgentQuote,
): Record<string, string> {
  const m = parentMetadata ?? {};
  const copied = Object.fromEntries(COPIED_KEYS.flatMap((k) => (m[k]?.trim() ? [[k, m[k]!.trim()]] : [])));
  return {
    ...copied,
    fulfillment: URGENT_ADDON_FULFILLMENT,
    upgrade_of: parentSessionId,
    order_id: parentSessionId,
    checkout_line: quote.product === "dealer" ? "dealer" : "premium",
    ...urgentStripeMetadata(quote),
  };
}
