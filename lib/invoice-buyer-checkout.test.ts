/**
 * Uzņēmuma rekvizīti (17.12): kartītē «Privātpersona / Uzņēmums» bloka vairs nav - rekvizītus ievāc Stripe Checkout
 * («Pērku kā uzņēmums» + reģ. nr. lauks). API joprojām pieņem company* laukus (atpakaļsaderība).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next-intl", () => ({ useLocale: () => "lv", useTranslations: () => (k: string) => k }));
vi.mock("@/i18n/navigation", () => ({ Link: () => null, useRouter: () => ({ push: () => {} }), usePathname: () => "/" }));
vi.mock("@/lib/meta-capi", () => ({
  checkoutMetaClientFields: () => ({}),
  notifyMetaInitiateCheckout: async () => undefined,
  resolveInitiateCheckoutValueEur: () => 0,
  stripeMetaCapiMetadataFromRequest: () => ({}),
}));
const state = vi.hoisted(() => ({ created: [] as Record<string, unknown>[] }));
vi.mock("@/lib/stripe", () => ({
  getStripe: () => ({
    checkout: {
      sessions: {
        create: async (params: Record<string, unknown>) => {
          state.created.push(params);
          return { id: "cs_test_1", url: "https://checkout.stripe.test/1", amount_total: 0 };
        },
      },
    },
  }),
}));

import { invoiceBuyerLines, invoiceBuyerMetadata, normalizeInvoiceBuyer } from "@/lib/invoice-buyer";
import { POST } from "@/app/api/checkout/test-pricing/route";

describe("API: companyVat -> metadata -> rēķins", () => {
  beforeEach(() => {
    state.created.length = 0;
  });
  const call = (extra: Record<string, unknown>) =>
    POST(
      new Request("http://localhost/api/checkout/test-pricing", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": `10.9.0.${Math.floor(Math.random() * 200)}` },
        body: JSON.stringify({
          planId: "premium",
          locale: "lv",
          vin: "WBAFF41000L090020",
          withdrawalConsent: true,
          sourcePage: "home-pricing",
          ...extra,
        }),
      }),
    );

  it("ar uzņēmumu: metadata satur company_* un company_vat", async () => {
    const res = await call({
      companyName: "SIA Piemērs",
      companyReg: "40000000000",
      companyAddress: "Piemēra iela 1, Rīga",
      companyVat: "LV40000000000",
    });
    expect(res.status).toBe(200);
    const meta = (state.created[0] as { metadata: Record<string, string> }).metadata;
    expect(meta).toMatchObject({
      company_name: "SIA Piemērs",
      company_reg: "40000000000",
      company_address: "Piemēra iela 1, Rīga",
      company_vat: "LV40000000000",
    });
  });

  it("bez company* (jaunā kartīte): metadata bez company_*, Stripe lapā uzņēmuma izvēle un reģ. nr. lauks", async () => {
    const res = await call({});
    expect(res.status).toBe(200);
    const params = state.created[0] as {
      metadata: Record<string, string>;
      custom_fields: { key: string }[];
      tax_id_collection: { enabled: boolean; required?: string };
    };
    expect(params.tax_id_collection).toEqual({ enabled: true, required: "never" });
    expect(params.custom_fields.map((f) => f.key)).toContain("company_reg");
    expect(Object.keys(params.metadata).filter((k) => k.startsWith("company_"))).toEqual([]);
    expect(params.custom_fields.length).toBeLessThanOrEqual(3);
  });

  it("rēķina pircēja rindas satur «PVN nr.»; bez PVN rindas nav", () => {
    const withVat = normalizeInvoiceBuyer({ companyName: "SIA Piemērs", companyReg: "1", companyVat: "LV1", email: "tests@provin.lv" });
    expect(invoiceBuyerLines(withVat)).toContain("PVN nr.: LV1");
    expect(invoiceBuyerMetadata({ companyName: "SIA Piemērs", companyVat: "LV1" })).toMatchObject({ company_vat: "LV1" });
    const noVat = normalizeInvoiceBuyer({ companyName: "SIA Piemērs", companyReg: "1" });
    expect(invoiceBuyerLines(noVat).join("|")).not.toContain("PVN nr.");
    expect(invoiceBuyerMetadata({ companyName: "X" })).not.toHaveProperty("company_vat");
  });
});
