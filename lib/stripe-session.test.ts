import { parsePartnerIdFromNotes } from "@/lib/b2b-partner-orders";
import { parseB2bWalletOrderMarks } from "@/lib/b2b-wallet";
import { describe, expect, it } from "vitest";
import type Stripe from "stripe";
import {
  CLIENT_COMMENT_CUSTOM_FIELD,
  checkoutCustomFields,
  getCheckoutIntakeCustomFields,
  getClientCommentCustomField,
  getHeardAboutCustomField,
  getReportPurposeCustomField,
  stripeCheckoutLocale,
  formatStripeCheckoutAddress,
  getCheckoutLineFromSession,
  getOrderFieldsFromSession,
  stripHeardAboutFromClientNotes,
  withDealerReportPurposeField,
} from "@/lib/stripe-session";
import { REPORT_PURPOSE_FIELD_KEY, STRIPE_CHECKOUT_CUSTOM_FIELD_MAX } from "@/lib/report-purpose";

function sessionWith(opts: {
  metadata?: Record<string, string>;
  clientComment?: string;
  heardAbout?: string;
  reportPurpose?: string;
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
  if (opts.reportPurpose) {
    custom_fields.push({
      key: REPORT_PURPOSE_FIELD_KEY,
      type: "dropdown",
      dropdown: { value: opts.reportPurpose },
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
    expect(getCheckoutIntakeCustomFields("lv")).toHaveLength(2);
  });

  it("dīlera Checkout pievieno obligātu mērķa dropdown, citi produkti paliek pie 2 laukiem", () => {
    const field = getReportPurposeCustomField("lv");
    expect(field.key).toBe("report_purpose");
    expect(field.type).toBe("dropdown");
    expect(field.optional).toBe(false);
    expect(field.label.custom).toBe("Atskaites mērķis");
    expect(field.dropdown?.options).toEqual([
      { label: "Pārbaudu auto pirms pirkuma", value: "pre_purchase" },
      { label: "Pārbaudu savu auto", value: "own_car" },
    ]);
    const dealer = checkoutCustomFields("dealer", "lv");
    expect(dealer).toHaveLength(STRIPE_CHECKOUT_CUSTOM_FIELD_MAX);
    expect(dealer.map((f) => f.key)).toEqual(["heard_about", "client_comment", "report_purpose"]);
    for (const planId of ["premium", "audit", "mini"]) {
      const fields = checkoutCustomFields(planId, "lv");
      expect(fields, planId).toHaveLength(2);
      expect(fields.some((f) => f.key === "report_purpose")).toBe(false);
    }
    const full = [
      getHeardAboutCustomField("lv"),
      getClientCommentCustomField("lv"),
      getReportPurposeCustomField("lv"),
    ];
    expect(withDealerReportPurposeField(full, "lv")).toHaveLength(STRIPE_CHECKOUT_CUSTOM_FIELD_MAX);
  });

  it("nolasa report_purpose no Checkout un noraida citu vērtību", () => {
    expect(getOrderFieldsFromSession(sessionWith({ reportPurpose: "pre_purchase" })).reportPurpose).toBe("pre_purchase");
    expect(getOrderFieldsFromSession(sessionWith({ reportPurpose: "own_car" })).reportPurpose).toBe("own_car");
    const junk = getOrderFieldsFromSession(sessionWith({ reportPurpose: "pirkt" }));
    expect(junk.reportPurpose).toBeNull();
    expect(junk.notes ?? "").not.toContain("pirkt");
    expect(getOrderFieldsFromSession(sessionWith({})).reportPurpose).toBeNull();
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
