/**
 * Pasūtīšanas forma «Privātpersona / Uzņēmums» (Nils 09.12, makets 7A): noklusēti privātpersona un nekas papildu
 * netiek sūtīts; «Uzņēmums» - lauki, validācija, API -> Stripe metadata -> rēķina rinda «PVN nr.».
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

import {
  EMPTY_HERO_COMPANY,
  heroCompanyCheckoutBody,
  validateHeroCompany,
} from "@/lib/hero-invoice-buyer";
import { getHomeV6HeroCopy } from "@/lib/home-hero-v6-copy";
import { invoiceBuyerLines, invoiceBuyerMetadata, normalizeInvoiceBuyer } from "@/lib/invoice-buyer";
import { POST } from "@/app/api/checkout/test-pricing/route";

const FULL = { name: " SIA Piemērs ", reg: "40000000000", address: "Piemēra iela 1, Rīga", vat: " LV40000000000 " };
const copy = getHomeV6HeroCopy("lv").invoice;

describe("rēķina saņēmēja palīgfunkcijas", () => {
  it("privātpersona: nekas netiek sūtīts un validācija neprasa neko", () => {
    expect(heroCompanyCheckoutBody("person", FULL)).toEqual({});
    expect(validateHeroCompany("person", EMPTY_HERO_COMPANY, copy)).toEqual({ ok: true });
  });

  it("uzņēmums: nosaukums, reģ. nr. un adrese obligāti; PVN nr. neobligāts", () => {
    const bad = validateHeroCompany("company", EMPTY_HERO_COMPANY, copy);
    expect(bad).toEqual({ ok: false, errors: { name: copy.errName, reg: copy.errReg, address: copy.errAddress } });
    expect(validateHeroCompany("company", { ...FULL, vat: "" }, copy)).toEqual({ ok: true });
    expect(validateHeroCompany("company", { ...EMPTY_HERO_COMPANY, name: "  ", reg: "1", address: "x" }, copy).ok).toBe(false);
  });

  it("uzņēmums: ķermenis ar apgrieztām vērtībām; tukšs PVN nr. netiek sūtīts", () => {
    expect(heroCompanyCheckoutBody("company", FULL)).toEqual({
      companyName: "SIA Piemērs",
      companyReg: "40000000000",
      companyAddress: "Piemēra iela 1, Rīga",
      companyVat: "LV40000000000",
    });
    expect(heroCompanyCheckoutBody("company", { ...FULL, vat: "" })).not.toHaveProperty("companyVat");
  });

  it("LV/EN/RU/DE teksti ir aizpildīti", () => {
    for (const loc of ["lv", "en", "ru", "de"]) {
      const c = getHomeV6HeroCopy(loc).invoice;
      for (const v of Object.values(c)) expect(v.trim().length).toBeGreaterThan(0);
      expect(Object.values(c).join(" ")).not.toMatch(/[—–]/);
    }
    expect(copy.hint).toBe("Rēķinu uz uzņēmumu norādiet pirms apmaksas.");
  });
});

describe("HeroOrderCardV6 rēķina saņēmējs", async () => {
  const React = await import("react");
  const { renderHtml } = await import("@/lib/test-render");
  const { HeroOrderCardV6 } = await import("@/components/home/v6/HeroOrderCardV6");
  const base = {
    activeId: "audits",
    onSelect: () => undefined,
    picked: true,
    vin: "WBAFF41000L090020",
    listingUrl: "",
    errors: {},
    globalError: null,
    loading: false,
    onVinChange: () => undefined,
    onListingUrlChange: () => undefined,
    onSubmit: () => undefined,
  };
  const buyer = (type: "person" | "company", errors = {}) => ({
    type,
    onTypeChange: () => undefined,
    fields: FULL,
    errors,
    onFieldChange: () => undefined,
  });
  const render = (props: Record<string, unknown>) =>
    renderHtml(React.createElement(HeroOrderCardV6, { ...base, ...props } as never));

  it("bez buyer prop bloks nav", () => {
    expect(render({})).not.toContain("data-invoice-buyer");
  });

  it("privātpersona: pārslēgs, papildu lauku nav", () => {
    const html = render({ buyer: buyer("person") });
    expect(html).toContain('data-invoice-buyer="person"');
    expect(html).not.toContain("data-invoice-company-fields");
    expect(html).not.toContain("company-name");
    expect(html).toMatch(/aria-checked="true"[^>]*data-invoice-type="person"/);
  });

  it("uzņēmums: četri lauki un norāde tieši virs apmaksas pogas", () => {
    const html = render({ buyer: buyer("company", { name: copy.errName }) });
    expect(html).toContain("data-invoice-company-fields");
    for (const n of ["company-name", "company-reg", "company-address", "company-vat"]) expect(html).toContain(`name="${n}"`);
    expect(html).toContain(copy.errName);
    const hint = html.indexOf(copy.hint);
    const cta = html.indexOf("PASŪTĪT PROVIN AUDITU");
    expect(hint).toBeGreaterThan(-1);
    expect(hint).toBeLessThan(cta);
  });
});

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

  it("privātpersona: metadata bez company_* un custom_fields nav palielināts", async () => {
    const res = await call({});
    expect(res.status).toBe(200);
    const params = state.created[0] as { metadata: Record<string, string>; custom_fields: unknown[] };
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
