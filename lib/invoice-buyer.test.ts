import { describe, expect, it } from "vitest";
import { invoiceBuyerLines, invoiceBuyerMetadata, normalizeInvoiceBuyer } from "@/lib/invoice-buyer";

describe("invoice buyer requisites", () => {
  it("prints company block for a B2B buyer", () => {
    const buyer = normalizeInvoiceBuyer({
      companyName: "SIA Demo Auto",
      companyReg: "40103123456",
      companyAddress: "Brīvības iela 1, Rīga",
      contactName: "Jānis Bērziņš",
      email: "demo@provin.lv",
      phone: "+371 20000000",
    });
    expect(invoiceBuyerLines(buyer)).toEqual([
      "SIA Demo Auto",
      "Reģ. nr.: 40103123456",
      "Brīvības iela 1, Rīga",
      "Jānis Bērziņš",
      "demo@provin.lv",
      "+371 20000000",
    ]);
  });

  it("prints personal details when there is no company", () => {
    const buyer = normalizeInvoiceBuyer({
      contactName: "Anna Kalniņa",
      email: "anna@example.com",
      phone: "+371 20000001",
    });
    expect(invoiceBuyerLines(buyer)).toEqual(["Anna Kalniņa", "anna@example.com", "+371 20000001"]);
  });

  it("puts company fields into Stripe metadata", () => {
    expect(
      invoiceBuyerMetadata({
        companyName: " SIA Demo Auto ",
        companyReg: "40103123456",
        companyAddress: "Brīvības iela 1, Rīga",
      }),
    ).toEqual({
      company_name: "SIA Demo Auto",
      company_reg: "40103123456",
      company_address: "Brīvības iela 1, Rīga",
    });
  });
});

import { buildInvoiceHtml, toInvoiceOrderPayload } from "@/lib/generate-invoice-html";
import { applyInvoiceBuyerOverride, parseInvoiceBuyerOverride } from "@/lib/invoice-buyer";

describe("applyInvoiceBuyerOverride", () => {
  const order = {
    id: "cs_test_ov",
    created: 1_700_000_000,
    amountTotal: 9999,
    currency: "EUR",
    customerEmail: "kontakts@example.test",
    customerDetailsEmail: null,
    vin: null,
    customerName: "Test Persona",
  };
  const base = () => toInvoiceOrderPayload(order, "PRV-2026-9999");
  const draft = {
    orderEdits: {
      invoiceBuyer: {
        companyName: "TEST SIA",
        companyReg: "40000000000",
        companyAddress: "Test iela 1",
        replacesInvoiceNote: "PRV-2026-9999 (privātpersona)",
      },
    },
  };

  it("pārraksta pircēju HTML, kontaktpersona un numurs paliek", () => {
    const html = buildInvoiceHtml(applyInvoiceBuyerOverride(base(), draft));
    expect(html).toContain("TEST SIA");
    expect(html).toContain("Reģ. nr.: 40000000000");
    expect(html).toContain("Test iela 1");
    expect(html).toContain("Test Persona");
    expect(html).toContain("PRV-2026-9999");
  });

  it("piezīme «aizstāj» parādās tikai ja aizpildīta", () => {
    const withNote = buildInvoiceHtml(applyInvoiceBuyerOverride(base(), draft));
    expect(withNote).toContain("Šis rēķins aizstāj iepriekš izrakstīto rēķinu: PRV-2026-9999 (privātpersona)");
    const noNote = buildInvoiceHtml(
      applyInvoiceBuyerOverride(base(), {
        orderEdits: { invoiceBuyer: { companyName: "TEST SIA", replacesInvoiceNote: "  " } },
      }),
    );
    expect(noNote).toContain("TEST SIA");
    expect(noNote).not.toContain("aizstāj");
  });

  it("bez pārrakstes nekas nemainās", () => {
    const b = base();
    expect(applyInvoiceBuyerOverride(b, null)).toBe(b);
    expect(applyInvoiceBuyerOverride(b, { orderEdits: {} })).toBe(b);
    expect(applyInvoiceBuyerOverride(b, { orderEdits: { invoiceBuyer: { companyName: " " } } })).toBe(b);
    expect(buildInvoiceHtml(b)).not.toContain("aizstāj");
  });

  it("parsēšana apgriež garumus", () => {
    const p = parseInvoiceBuyerOverride({ companyName: "x".repeat(500), companyAddress: "y".repeat(900) });
    expect(p?.companyName.length).toBe(200);
    expect(p?.companyAddress?.length).toBe(300);
  });
});
