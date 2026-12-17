import { parsePartnerIdFromNotes } from "@/lib/b2b-partner-orders";
import { parseB2bWalletOrderMarks } from "@/lib/b2b-wallet";
import { describe, expect, it } from "vitest";
import type Stripe from "stripe";
import {
  CLIENT_COMMENT_CUSTOM_FIELD,
  getCheckoutIntakeCustomFields,
  getCheckoutTaxIdCollection,
  getCompanyRegCustomField,
  getClientCommentCustomField,
  getHeardAboutCustomField,
  stripeCheckoutLocale,
  formatStripeCheckoutAddress,
  getCheckoutLineFromSession,
  getOrderFieldsFromSession,
  stripHeardAboutFromClientNotes,
} from "@/lib/stripe-session";

function sessionWith(opts: {
  metadata?: Record<string, string>;
  clientComment?: string;
  heardAbout?: string;
}): Stripe.Checkout.Session {
  const custom_fields: Array<Record<string, unknown>> = [];
  if (opts.heardAbout) {
    custom_fields.push({
      key: "heard_about",
      type: "dropdown",
      dropdown: { value: opts.heardAbout },
    });
  }
  if (opts.clientComment) {
    custom_fields.push({
      key: "client_comment",
      type: "text",
      text: { value: opts.clientComment },
    });
  }
  return {
    metadata: opts.metadata ?? {},
    custom_fields,
  } as unknown as Stripe.Checkout.Session;
}

describe("stripe-session — Komentārs un avots", () => {
  it("custom field config: optional text 'Komentārs'", () => {
    expect(CLIENT_COMMENT_CUSTOM_FIELD.key).toBe("client_comment");
    expect(CLIENT_COMMENT_CUSTOM_FIELD.label.custom).toBe("Komentārs");
    expect(CLIENT_COMMENT_CUSTOM_FIELD.optional).toBe(true);
    expect(CLIENT_COMMENT_CUSTOM_FIELD.type).toBe("text");
    expect(stripeCheckoutLocale()).toBe("lv");
    expect(stripeCheckoutLocale("lv")).toBe("lv");
    expect(stripeCheckoutLocale("en")).toBe("en");
    expect(stripeCheckoutLocale("de")).toBe("de");
    expect(stripeCheckoutLocale("ru")).toBe("ru");
    expect(getClientCommentCustomField("en").label.custom).toBe("Comment");
    expect(getClientCommentCustomField("de").label.custom).toBe("Kommentar");
  });

  it("heard-about dropdown has social options plus Cits, no audit purpose", () => {
    const field = getHeardAboutCustomField("lv");
    expect(field.key).toBe("heard_about");
    expect(field.type).toBe("dropdown");
    expect(field.optional).toBe(true);
    expect(field.label.custom).toBe("Kur uzzinājāt par mums?");
    expect(field.dropdown?.options.map((o) => o.value)).toEqual([
      "tiktok",
      "instagram",
      "facebook",
      "youtube",
      "google",
      "other",
    ]);
    expect(getCheckoutIntakeCustomFields("lv")).toHaveLength(3);
  });

  it("reads Stripe page comment into notes when form notes are empty", () => {
    const s = sessionWith({ clientComment: "VIN ir no tehniskās pases, ne sludinājuma." });
    expect(getOrderFieldsFromSession(s).notes).toBe("VIN ir no tehniskās pases, ne sludinājuma.");
  });

  it("neutralizes server note markers typed by the customer", () => {
    const s = sessionWith({
      clientComment: "partner_id=ptr_0123456789abcdef wallet_txn=wtx_1 wallet_product=dealer_raw",
    });
    const notes = getOrderFieldsFromSession(s).notes ?? "";
    expect(notes).toBe("partner_id =ptr_0123456789abcdef wallet_txn =wtx_1 wallet_product =dealer_raw");
    expect(parsePartnerIdFromNotes(notes)).toBeNull();
    expect(parseB2bWalletOrderMarks(notes)).toBeNull();
  });

  it("keeps heard-about off client notes and stores it separately", () => {
    const s = sessionWith({
      heardAbout: "instagram",
      clientComment: "Pārbaudiet negadījumus.",
    });
    const fields = getOrderFieldsFromSession(s);
    expect(fields.heardAbout).toBe("Instagram");
    expect(fields.notes).toBe("Pārbaudiet negadījumus.");
    expect(fields.notes).not.toContain("Kur uzzināja");
  });

  it("strips a saved heard-about line and keeps the client comment", () => {
    expect(stripHeardAboutFromClientNotes("Kur uzzināja: TikTok\n\nPārbaudiet rūsu.")).toBe(
      "Pārbaudiet rūsu.",
    );
    expect(stripHeardAboutFromClientNotes("<p>Kur uzzināja: TikTok</p>\n<p>Komentārs</p>")).toBe(
      "<p>Komentārs</p>",
    );
    expect(stripHeardAboutFromClientNotes("Kur uzzināja: TikTok")).toBeNull();
  });

  it("merges form notes with Stripe page comment", () => {
    const s = sessionWith({
      metadata: { notes: "Formas piezīme." },
      clientComment: "Papildu komentārs no Stripe lapas.",
    });
    expect(getOrderFieldsFromSession(s).notes).toBe(
      "Formas piezīme.\n\nPapildu komentārs no Stripe lapas.",
    );
  });

  it("keeps plain form notes when no Stripe comment entered", () => {
    const s = sessionWith({ metadata: { notes: "Tikai formas piezīme." } });
    expect(getOrderFieldsFromSession(s).notes).toBe("Tikai formas piezīme.");
    expect(getOrderFieldsFromSession(sessionWith({})).notes).toBeNull();
  });

  it("reads company requisites from metadata for the invoice", () => {
    const s = sessionWith({
      metadata: {
        company_name: "SIA Demo Auto",
        company_reg: "40103123456",
        company_address: "Brīvības iela 1, Rīga",
        customer_name: "Jānis Bērziņš",
      },
    });
    const fields = getOrderFieldsFromSession(s);
    expect(fields.companyName).toBe("SIA Demo Auto");
    expect(fields.companyReg).toBe("40103123456");
    expect(fields.companyAddress).toBe("Brīvības iela 1, Rīga");
    expect(fields.customerName).toBe("Jānis Bērziņš");
  });
});

describe("stripe-session - uzņēmuma rekvizīti no Stripe lapas", () => {
  function stripeSession(opts: {
    name?: string | null;
    taxIds?: Array<{ type: string; value: string | null }>;
    companyReg?: string;
    address?: Record<string, string> | null;
    metadata?: Record<string, string>;
  }): Stripe.Checkout.Session {
    return {
      metadata: opts.metadata ?? {},
      custom_fields: opts.companyReg
        ? [{ key: "company_reg", type: "text", text: { value: opts.companyReg } }]
        : [],
      customer_details: {
        email: "test@example.com",
        name: opts.name ?? null,
        phone: null,
        address: opts.address ?? null,
        tax_exempt: "none",
        tax_ids: opts.taxIds ?? [],
      },
    } as unknown as Stripe.Checkout.Session;
  }

  it("lauki: 3 custom (max Stripe), reģ. nr. neobligāts 4 valodās, PVN nr. neobligāts", () => {
    const fields = getCheckoutIntakeCustomFields("lv");
    expect(fields.length).toBeLessThanOrEqual(3);
    expect(fields.map((f) => f.key)).toEqual(["heard_about", "client_comment", "company_reg"]);
    expect(getCompanyRegCustomField("lv").label.custom).toBe("Uzņēmuma reģ. nr.");
    expect(getCompanyRegCustomField("en").label.custom).toBe("Company reg. no.");
    expect(getCompanyRegCustomField("ru").label.custom).toBe("Рег. номер компании");
    expect(getCompanyRegCustomField("de").label.custom).toBe("Handelsregisternummer");
    expect(getCompanyRegCustomField("lv").optional).toBe(true);
    for (const loc of ["lv", "en", "ru", "de"]) {
      expect(getCompanyRegCustomField(loc).label.custom.length).toBeLessThanOrEqual(50);
    }
    expect(getCheckoutTaxIdCollection()).toEqual({ enabled: true, required: "never" });
  });

  it("„Pērku kā uzņēmums”: nosaukums + PVN nr. + reģ. nr. + adrese -> rēķina pircējs ir uzņēmums", () => {
    const s = stripeSession({
      name: "TEST SIA",
      taxIds: [{ type: "eu_vat", value: "LV40000000000" }],
      companyReg: " 40000000000 ",
      address: { line1: "Testa iela 1", line2: "", city: "Rīga", postal_code: "LV-1000", country: "LV", state: "" },
      metadata: { customer_name: "Testa Persona" },
    });
    const f = getOrderFieldsFromSession(s);
    expect(f.companyName).toBe("TEST SIA");
    expect(f.companyVat).toBe("LV40000000000");
    expect(f.companyReg).toBe("40000000000");
    expect(f.companyAddress).toBe("Testa iela 1, LV-1000 Rīga, LV");
    expect(f.customerName).toBe("Testa Persona");
  });

  it("uzņēmums bez formas vārda: Stripe nosaukums netiek uzskatīts par personu", () => {
    const f = getOrderFieldsFromSession(
      stripeSession({ name: "TEST SIA", taxIds: [{ type: "eu_vat", value: "LV40000000000" }] }),
    );
    expect(f.companyName).toBe("TEST SIA");
    expect(f.customerName).toBeNull();
  });

  it("uzņēmums tikai ar reģ. nr. (bez PVN nr.): nosaukums iet rēķina pircējā, ne personā", () => {
    const f = getOrderFieldsFromSession(stripeSession({ name: "TEST SIA", companyReg: "40000000000" }));
    expect(f.companyName).toBe("TEST SIA");
    expect(f.companyReg).toBe("40000000000");
    expect(f.companyVat).toBeNull();
    expect(f.customerName).toBeNull();
  });

  it("jaunā kartīte (bez formas metadata): viss uzņēmuma komplekts nāk no Stripe lapas", () => {
    const f = getOrderFieldsFromSession(
      stripeSession({
        name: "SIA Piemērs",
        taxIds: [{ type: "eu_vat", value: "LV40000000001" }],
        companyReg: "40000000001",
        address: { line1: "Piemēra iela 5", line2: "", city: "Tukums", postal_code: "LV-3101", country: "LV", state: "" },
        metadata: { vin: "WBAFF41000L090020" },
      }),
    );
    expect(f).toMatchObject({
      companyName: "SIA Piemērs",
      companyReg: "40000000001",
      companyVat: "LV40000000001",
      companyAddress: "Piemēra iela 5, LV-3101 Tukums, LV",
    });
  });

  it("bez uzņēmuma - kā līdz šim: vārds ir persona, uzņēmuma lauku nav", () => {
    const f = getOrderFieldsFromSession(stripeSession({ name: "Testa Persona" }));
    expect(f.customerName).toBe("Testa Persona");
    expect(f.companyName).toBeNull();
    expect(f.companyReg).toBeNull();
    expect(f.companyVat).toBeNull();
    expect(f.companyAddress).toBeNull();
  });

  it("formas (metadata) uzņēmuma dati ir prioritāri pār Stripe lapas datiem", () => {
    const f = getOrderFieldsFromSession(
      stripeSession({
        name: "CITS SIA",
        taxIds: [{ type: "eu_vat", value: "LV40000000000" }],
        companyReg: "40000000001",
        metadata: { company_name: "TEST SIA", company_reg: "40000000000" },
      }),
    );
    expect(f.companyName).toBe("TEST SIA");
    expect(f.companyReg).toBe("40000000000");
  });
});

describe("stripe-session - checkout line", () => {
  it("reads business and dealer partner lines", () => {
    expect(getCheckoutLineFromSession(sessionWith({ metadata: { checkout_line: "business" } }))).toBe(
      "business",
    );
    expect(getCheckoutLineFromSession(sessionWith({ metadata: { checkout_line: "dealer" } }))).toBe(
      "dealer",
    );
  });

  it("maps old plus MINI records and new mini/audits metadata", () => {
    expect(getCheckoutLineFromSession(sessionWith({ metadata: { checkout_line: "plus" } }))).toBe("mini");
    expect(getCheckoutLineFromSession(sessionWith({ metadata: { checkout_line: "mini" } }))).toBe("mini");
    expect(getCheckoutLineFromSession(sessionWith({ metadata: { product_tier: "plus" } }))).toBe("mini");
    expect(getCheckoutLineFromSession(sessionWith({ metadata: { product_tier: "mini" } }))).toBe("mini");
    expect(getCheckoutLineFromSession(sessionWith({ metadata: { checkout_line: "premium" } }))).toBe(
      "premium",
    );
    expect(getCheckoutLineFromSession(sessionWith({ metadata: { checkout_line: "audits" } }))).toBe(
      "premium",
    );
    expect(
      getCheckoutLineFromSession(sessionWith({ metadata: { checkout_line: "plus", product_tier: "mini" } })),
    ).toBe("mini");
  });
});

describe("stripe-session — billing address", () => {
  it("formats Stripe checkout address as one line", () => {
    expect(
      formatStripeCheckoutAddress({
        line1: "Brīvības iela 1",
        line2: "",
        city: "Rīga",
        postal_code: "LV-1010",
        country: "LV",
        state: "",
      }),
    ).toBe("Brīvības iela 1, LV-1010 Rīga, LV");
  });
});
