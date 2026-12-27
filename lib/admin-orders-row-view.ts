/**
 * Pasūtījumu saraksta rindas loģika (bez React): viena datora tabulai un telefona sarakstam, lai skati nekad neatšķiras.
 */
import { adminErrorLv } from "@/lib/admin-error-lv";
import { orderPreparationWindowMs } from "@/lib/admin-audit-deadline";
import { isDealerHighlightAdminOrder, isMiniHighlightAdminOrder } from "@/lib/admin-customer-identity";
import type { AdminMobileDeadlineTag } from "@/lib/admin-mobile-ds";
import { adminPhoneCarFromVin } from "@/lib/admin-phone-colors";
import {
  b2bPackInfoLabelLv,
  isB2bPackAdminOrder,
  isPartnerHighlightAdminOrder,
  isPartnerVinAdminOrder,
  partnerAuditPurposeLabelLv,
} from "@/lib/b2b-partner-orders";
import { b2bChosenReportLangLabel } from "@/lib/b2b-report-lang-lock";
import { b2bPaidServiceLabelLv } from "@/lib/b2b-paid-service-label";
import type { SerializedAdminOrderTableRow } from "@/lib/serialize-admin-order-table";

/** Termiņa garums rindai: dīlera dati 24 h, pārējie 48 h (Nils 01.12). Piepirkumam rinda jau ir mērķa produkts. */
export function rowDeadlineWindowMs(o: { checkoutLine?: string | null; amountTotal?: number | null; urgentDeadlineIso?: string }): number {
  // «Steidzami»: termiņš ir solītais brīdis (sākums = termiņš, logs 0).
  if (urgentDeadlineUnix(o) != null) return 0;
  return orderPreparationWindowMs({ checkoutLine: o.checkoutLine, amountTotalCents: o.amountTotal });
}

export function urgentDeadlineUnix(o: { urgentDeadlineIso?: string }): number | null {
  const ms = o.urgentDeadlineIso ? Date.parse(o.urgentDeadlineIso) : NaN;
  return Number.isFinite(ms) ? Math.floor(ms / 1000) : null;
}

/** Termiņa skaitīšanas sākums: steidzamajiem - solītais termiņš, citiem - pasūtījums / piepirkums. */
export function rowDeadlineStartUnix(o: { created: number; deadlineFromUnix?: number; urgentDeadlineIso?: string }): number {
  return urgentDeadlineUnix(o) ?? o.deadlineFromUnix ?? o.created;
}


export function invoicePdfHref(row: SerializedAdminOrderTableRow): string | null {
  if (row.paymentStatus !== "paid" || row.amountTotal == null) return null;
  return row.invoicePdfUrl ?? `/api/admin/invoice/${encodeURIComponent(row.id)}/pdf`;
}


export function rowDetailHrefBase(row: SerializedAdminOrderTableRow, defaultBase: string): string {
  if (row.checkoutLine === "provin_select") return "/admin/konsultacijas";
  return defaultBase;
}


export async function patchManualOrderRequest(
  id: string,
  patch: { created?: number; amountTotal?: number | null },
): Promise<{ ok: boolean; error: string | null }> {
  try {
    const res = await fetch("/api/admin/manual-orders", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ...patch }),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: unknown };
    if (!res.ok) {
      return { ok: false, error: typeof data.error === "string" ? data.error : "Neizdevās saglabāt" };
    }
    return { ok: true, error: null };
  } catch (e) {
    return { ok: false, error: adminErrorLv(e, "Tīkla kļūda") };
  }
}

export function unixToDatetimeLocalValue(unixSec: number): string {
  const d = new Date(unixSec * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** "79,99" / "79.99" / "80" → centi; tukšs → null; nederīgs → undefined. */
export function parseAmountInputToCents(raw: string): number | null | undefined {
  const t = raw.trim().replace(/\s+/g, "").replace(/€$/u, "").replace(",", ".");
  if (!t) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return undefined;
  const cents = Math.round(Number.parseFloat(t) * 100);
  return Number.isFinite(cents) ? cents : undefined;
}


export type OrderRowView = {
  pdfHref: string | null;
  detailBase: string;
  orderHref: string;
  vin: string;
  hasVin: boolean;
  primaryClient: string;
  secondaryClient: string;
  dealerHighlight: boolean;
  miniHighlight: boolean;
  partnerHighlight: boolean;
  partnerCompanyName: string;
  partnerPurposeLabel: string;
  paidServiceLabel: string;
  reportLangLabel: string;
  isPack: boolean;
  packLabel: string;
  isPartnerVin: boolean;
};

export type ClientOverride = {
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  vin?: string;
};


/**
 * Telefona kartītes virsraksts: auto (CSDD melnrakstā, citādi no VIN), tad klients vai VIN; nekad tikai "-".
 * 23.11: e-pasts / klienta vārds virsrakstā nav auto - ja VIN atšifrējas, rāda auto.
 */
export function adminOrderCardTitle(
  makeModel: string | null | undefined,
  v: { primaryClient: string; vin: string; hasVin: boolean },
): string {
  const model = makeModel?.trim();
  if (model) return model;
  const fromVin = v.hasVin ? adminPhoneCarFromVin(v.vin) : null;
  if (fromVin) return fromVin;
  if (v.primaryClient && v.primaryClient !== "-") return v.primaryClient;
  if (v.hasVin) return v.vin;
  return "Pasūtījums bez datiem";
}

/** «Atlikušas 45 h» -> «45 h» (rindā vieta ir maza); «Kavē 6 h», «Gatavs» paliek. */
/** Telefona kartītē īss laiks: «03.12 12:09» (cits gads - «03.12.25 12:09»). Rīgas laikā. */
export function phoneShortDate(createdUnix: number, nowMs: number | null): string {
  const fmt = new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Europe/Riga",
  });
  const partsOf = (d: Date) => {
    const parts = fmt.formatToParts(d);
    return (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  };
  const get = partsOf(new Date(createdUnix * 1000));
  const sameYear = nowMs == null || partsOf(new Date(nowMs))("year") === get("year");
  const date = sameYear ? `${get("day")}.${get("month")}` : `${get("day")}.${get("month")}.${get("year")}`;
  return `${date} ${get("hour")}:${get("minute")}`;
}

export function phoneDeadlineText(tag: AdminMobileDeadlineTag): string {
  return tag.label.replace(/^Atlikušas\s+/, "");
}

/** Viena rinda gan tabulai, gan telefona kartēm, lai abi skati nekad neatšķiras. */
export function orderRowView(
  o: SerializedAdminOrderTableRow,
  ov: ClientOverride | undefined,
  detailBaseNormalized: string,
): OrderRowView {
  const detailBase = rowDetailHrefBase(o, detailBaseNormalized);
  const name = ov?.customerName ?? (o.customerName?.trim() ?? "");
  const email = ov?.customerEmail ?? (o.customerEmail?.trim() ?? "");
  const phone = ov?.customerPhone ?? (o.customerPhone?.trim() ?? "");
  const vin = ov?.vin ?? (o.vin?.trim() ?? "");
  const partnerCompanyName = o.partnerCompanyName?.trim() ?? "";
  const isPack = isB2bPackAdminOrder(o);
  const partnerHighlight =
    !isPack &&
    isPartnerHighlightAdminOrder({
      partnerId: o.partnerId,
      notes: o.notes,
    });
  const isPartnerVin = isPartnerVinAdminOrder({
    isB2bPack: o.isB2bPack,
    isManual: o.isManual,
    isDemo: o.isDemo,
    checkoutLine: o.checkoutLine,
    vin: o.vin,
    partnerId: o.partnerId,
    notes: o.notes,
  });
  return {
    pdfHref: invoicePdfHref(o),
    detailBase,
    orderHref: `${detailBase}/${encodeURIComponent(o.id)}`,
    vin,
    hasVin: vin.length > 0,
    primaryClient: partnerCompanyName || name || email || phone || "-",
    secondaryClient: [partnerCompanyName && name ? name : "", name && !partnerCompanyName ? email : "", phone]
      .filter(Boolean)
      .join(" · "),
    dealerHighlight:
      !isPack &&
      !partnerHighlight &&
      isDealerHighlightAdminOrder({
        checkoutLine: o.checkoutLine,
        amountTotalCents: o.amountTotal,
      }),
    miniHighlight:
      !isPack &&
      !partnerHighlight &&
      isMiniHighlightAdminOrder({
        checkoutLine: o.checkoutLine,
        amountTotalCents: o.amountTotal,
      }),
    partnerHighlight,
    partnerCompanyName,
    partnerPurposeLabel: isPack ? "" : partnerAuditPurposeLabelLv(o.partnerAuditPurpose),
    paidServiceLabel:
      !isPack && partnerHighlight
        ? b2bPaidServiceLabelLv({ notes: o.notes, checkoutLine: o.checkoutLine }) ?? ""
        : "",
    reportLangLabel: !isPack && partnerHighlight ? b2bChosenReportLangLabel(o.notes) ?? "" : "",
    isPack,
    packLabel: isPack
      ? b2bPackInfoLabelLv({ checkoutLine: o.checkoutLine, packQty: o.packQty, fulfillment: o.isB2bTopup ? "b2b_wallet_topup" : null })
      : "",
    isPartnerVin,
  };
}

