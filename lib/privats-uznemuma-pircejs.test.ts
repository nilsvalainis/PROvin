/**
 * Privātpircējs, kas Stripe lapā atzīmē «Pērku kā uzņēmums»: uzņēmuma nosaukums ir TIKAI rēķina rekvizīts.
 * Partneris - tikai ar `partner_id` (Stripe metadata / ieraksts) vai servera marķieri piezīmēs.
 */
import { createElement } from "react";
import type Stripe from "stripe";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push() {}, refresh() {}, replace() {}, prefetch() {} }), useSearchParams: () => new URLSearchParams(), usePathname: () => "/admin/dashboard" }));
vi.mock("server-only", () => ({}));
const state = vi.hoisted(() => ({
  order: null as Record<string, unknown> | null,
  notes: "",
}));
vi.mock("@/lib/admin-orders", () => ({ getCheckoutSessionDetail: async () => state.order }));
vi.mock("@/lib/admin-order-draft-store", () => ({
  readOrderDraft: async () => (state.notes ? { sessionId: "cs_test_firma", updatedAt: "2026-12-01T10:00:00Z", orderEdits: { notes: state.notes }, workspace: null } : null),
  isOrderDraftStorageDurable: () => true,
  isSafeOrderDraftSessionId: () => true,
}));
vi.mock("@/lib/order-upsell-store", async (orig) => ({
  ...((await orig()) as object),
  readSessionUpsellDoc: async () => null,
}));
vi.mock("@/lib/b2b-partner-store", async (orig) => ({
  ...((await orig()) as object),
  getB2bPartnerById: async (id: string) => ({ id, companyName: "SIA Paraugs Partneris" }),
}));
vi.mock("@/lib/admin-customer-history-load", () => ({ loadCustomerHistoryForOrder: async () => ({ orders: [] }), prefetchCustomerHistorySources: () => undefined }));
vi.mock("@/lib/admin-audit-result-color-store", () => ({ getAuditResultColor: async () => null }));
vi.mock("@/lib/admin-auth", async (orig) => ({ ...((await orig()) as object), getAdminSession: async () => ({ ok: true }) }));

import { loadAdminOrderDetailPageData } from "@/lib/admin-order-detail-page-load";
import { auditSendOrderKind, isAuditSendB2b } from "@/lib/audits-send-message";
import { isB2bInternationalClientReport } from "@/lib/b2b-pdf-brand";
import { isB2bPackAdminOrder, isPartnerVinAdminOrder, partnerCompanyNameForAdmin } from "@/lib/b2b-partner-orders";
import { isB2bDealerReadyEmailOrder } from "@/lib/dealer-data-client-email";
import { buildInvoiceHtml, toInvoiceOrderPayload } from "@/lib/generate-invoice-html";
import { defaultPdfVisibilityForOrder } from "@/lib/pdf-visibility";
import { getOrderFieldsFromSession } from "@/lib/stripe-session";
import { AdminOrdersTable } from "@/components/admin/AdminOrdersTable";
import { adminOrderMatchesQuery } from "@/lib/admin-orders-page-query";
import { serializeAdminOrderTableRows } from "@/lib/serialize-admin-order-table";
import { renderHtml } from "@/lib/test-render";
import { GET as upsellGet } from "@/app/api/admin/order-upsell/route";

const PTR = "ptr_0123456789abcdef";
const VIN = "WVWZZZ1JZXW000001";
const base = {
  id: "cs_test_firma",
  created: 1_795_000_000,
  amountTotal: 9999,
  currency: "eur",
  paymentStatus: "paid",
  customerEmail: "pircejs@example.com",
  customerDetailsEmail: null,
  customerDetailsPhone: null,
  phone: null,
  vin: VIN,
  listingUrl: null,
  customerName: null,
  contactMethod: null,
  notes: null,
  attachments: [],
  checkoutLine: "audit",
  companyName: "SIA Izdomāts Pircējs",
  companyReg: "40000000000",
};

/** Kā lapa pēc ielādes nosaka tipu (saraksta, sūtīšanas loga un PDF kopīgie testi). */
function flags(o: { partnerId?: string | null; notes?: string | null }) {
  const args = { partnerId: o.partnerId, notes: o.notes, };
  return {
    list: isPartnerVinAdminOrder({ ...args, vin: VIN, checkoutLine: "audit" }),
    send: isAuditSendB2b({ ...args, isDemo: false, recipientRole: "client" }),
    pdf: isB2bInternationalClientReport(args),
    dealerMail: isB2bDealerReadyEmailOrder(args),
  };
}

beforeEach(() => {
  state.order = { ...base };
  state.notes = "";
});

describe("pasūtījuma lapa", () => {
  it("privāts uzņēmuma pircējs nav partneris", async () => {
    const r = await loadAdminOrderDetailPageData("cs_test_firma");
    if (!r.ok) throw new Error(r.message);
    expect(r.order.partnerCompanyName ?? null).toBeNull();
    expect(r.order.partnerId ?? null).toBeNull();
    expect(flags(r.order)).toEqual({ list: false, send: false, pdf: false, dealerMail: false });
  });

  it("partnera pasūtījums ar partner_id paliek partneris ar nosaukumu", async () => {
    state.order = { ...base, partnerId: PTR, companyName: "SIA Paraugs" };
    const r = await loadAdminOrderDetailPageData("cs_test_firma");
    if (!r.ok) throw new Error(r.message);
    expect(r.order.partnerCompanyName).toBe("SIA Paraugs");
    expect(flags(r.order)).toEqual({ list: true, send: true, pdf: true, dealerMail: true });
  });

  it("partnera marķieris piezīmēs (bez Stripe partner_id) paliek partneris", async () => {
    state.order = { ...base, companyName: null };
    state.notes = `B2B business · partner_id=${PTR} · lot=l1`;
    const r = await loadAdminOrderDetailPageData("cs_test_firma");
    if (!r.ok) throw new Error(r.message);
    expect(r.order.partnerId).toBe(PTR);
    expect(r.order.partnerCompanyName).toBe("SIA Paraugs Partneris");
  });
});

describe("pārējās vietas", () => {
  it("saraksta partnera nosaukums tikai partnerim vai pakai", () => {
    expect(partnerCompanyNameForAdmin({ companyName: "SIA Izdomāts" })).toBeNull();
    expect(partnerCompanyNameForAdmin({ companyName: "SIA Izdomāts", notes: "Lūdzu rēķinu SIA Izdomāts" })).toBeNull();
    expect(partnerCompanyNameForAdmin({ companyName: "SIA Partneris", partnerId: PTR })).toBe("SIA Partneris");
    expect(partnerCompanyNameForAdmin({ isPack: true, registeredNames: [null, "SIA Pakas Pircējs"] })).toBe("SIA Pakas Pircējs");
  });

  it("dīlera dati ar numurzīmi (bez VIN) uzņēmumam nav «Paka»", () => {
    const row = { checkoutLine: "dealer", vin: null, companyName: "SIA Izdomāts" };
    expect(isB2bPackAdminOrder(row)).toBe(false);
    expect(isB2bPackAdminOrder({ ...row, partnerId: PTR })).toBe(true);
  });

  it("piepirkums: privātam uzņēmuma pircējam parastā, nevis partnera cena", async () => {
    const quote = async (extra: Record<string, unknown>) => {
      state.order = { ...base, checkoutLine: "dealer", amountTotal: 1499, ...extra };
      const res = await upsellGet(new Request("http://localhost/api/admin/order-upsell?sessionId=cs_test_firma"));
      return JSON.stringify(((await res.json()) as { available: unknown }).available);
    };
    const privats = await quote({ companyName: null });
    expect(await quote({})).toBe(privats);
    expect(await quote({ partnerId: PTR })).not.toBe(privats);
  });

  it("sūtāmā PDF veids: AUDITS privātam uzņēmumam, Business partnerim un nopirktam BUSINESS produktam", () => {
    expect(auditSendOrderKind({ partner: false, checkoutLine: "audit" })).toBe("audits");
    expect(auditSendOrderKind({ partner: true, checkoutLine: "audit" })).toBe("business");
    expect(auditSendOrderKind({ partner: false, checkoutLine: "business" })).toBe("business");
  });

  it("saraksts: rindai nav «Partneris», bet pēc uzņēmuma nosaukuma to var atrast", () => {
    const [row] = serializeAdminOrderTableRows([{ ...base, customerName: "Anna Paraudziņa" }] as never);
    expect(row!.partnerCompanyName).toBeUndefined();
    const html = renderHtml(createElement(AdminOrdersTable, { orders: [row!] }));
    expect(html).toContain("Anna Paraudziņa");
    expect(html).not.toMatch(/Partneris|Kredīts/);
    expect(adminOrderMatchesQuery(row!, "izdomāts pircējs")).toBe(true);
  });

  it("PDF redzamība: tāda pati kā parastam klientam", () => {
    const parasts = defaultPdfVisibilityForOrder({ checkoutLine: "audit", amountTotalCents: 9999 });
    const args = { checkoutLine: "audit", amountTotalCents: 9999, companyName: "SIA Izdomāts" };
    expect(defaultPdfVisibilityForOrder(args)).toEqual(parasts);
  });
});

describe("rēķins", () => {
  const session = (address: Partial<Stripe.Address> | null) =>
    ({
      id: "cs_test_firma",
      metadata: { vin: VIN },
      custom_fields: [{ key: "company_reg", type: "text", text: { value: "40000000000" } }],
      customer_details: { name: "SIA Izdomāts Pircējs", email: "pircejs@example.com", address, tax_ids: [{ type: "eu_vat", value: "LV40000000000" }] },
    }) as unknown as Stripe.Checkout.Session;
  const html = (address: Partial<Stripe.Address> | null) =>
    buildInvoiceHtml(toInvoiceOrderPayload({ ...base, ...getOrderFieldsFromSession(session(address)), vin: VIN }, "PRV-2026-0001"));

  it("uzņēmuma nosaukums, reģ. nr. un pilna adrese paliek", () => {
    const out = html({ line1: "Parauga iela 1", city: "Rīga", postal_code: "LV-1000", country: "LV" });
    for (const s of ["SIA Izdomāts Pircējs", "Reģ. nr.: 40000000000", "PVN nr.: LV40000000000", "Parauga iela 1, LV-1000 Rīga, LV"])
      expect(out).toContain(s);
  });

  it("Stripe savācis tikai valsti - «LV» netiek drukāts kā adrese", () => {
    const only = html({ country: "LV" });
    expect(only).toContain("SIA Izdomāts Pircējs");
    expect(only).toBe(html(null));
  });
});
