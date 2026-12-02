import { describe, expect, it } from "vitest";
import {
  adminPaymentStatusLv,
  composeOrderNotes,
  orderNotesTechnicalParts,
  splitOrderNotesForAdmin,
} from "@/lib/admin-order-meta-view";
import {
  buildPartnerOrderNotes,
  parsePartnerAuditPurposeFromNotes,
  parsePartnerCheckoutLineFromNotes,
  parsePartnerCompanyFromNotes,
  parsePartnerIdFromNotes,
} from "@/lib/b2b-partner-orders";
import { buildB2bWalletOrderNoteParts, parseB2bWalletOrderMarks } from "@/lib/b2b-wallet";
import { clientVisibleComment } from "@/lib/client-comment-sanitize";

const partnerNotes = buildPartnerOrderNotes({
  plan: "business",
  partnerId: "ptr_0123456789abcdef",
  lotId: "lot_1",
  companyName: "SIA Auto Nams",
  auditPurpose: "client",
  extraParts: buildB2bWalletOrderNoteParts({ txnId: "wtx_abc", product: "business", priceCents: 6999, reportLang: "lv" }),
});

function marks(notes: string) {
  return {
    id: parsePartnerIdFromNotes(notes),
    company: parsePartnerCompanyFromNotes(notes),
    line: parsePartnerCheckoutLineFromNotes(notes),
    purpose: parsePartnerAuditPurposeFromNotes(notes),
    wallet: parseB2bWalletOrderMarks(notes),
  };
}

describe("Maksājuma statuss latviski", () => {
  it("paid / unpaid / bez maksas", () => {
    expect(adminPaymentStatusLv("paid")).toBe("Apmaksāts");
    expect(adminPaymentStatusLv("unpaid")).toBe("Nav apmaksāts");
    expect(adminPaymentStatusLv("no_payment_required")).toBe("Bez maksas");
    expect(adminPaymentStatusLv("")).toBe("-");
  });
});

describe("Klienta komentārs bez tehniskajām atzīmēm", () => {
  it("parastam pasūtījumam teksts nemainās un tehnisko datu nav", () => {
    const v = splitOrderNotesForAdmin("Lūdzu pārbaudīt rūsu. Cena 4 500 €");
    expect(v.technical).toEqual([]);
    expect(v.clientText).toBe("Lūdzu pārbaudīt rūsu. Cena 4 500 €");
    expect(composeOrderNotes(v.technical, "Jauns teksts")).toBe("Jauns teksts");
  });

  it("partnera pasūtījumā atzīmes atsevišķi, komentāra lauks tukšs", () => {
    const v = splitOrderNotesForAdmin(partnerNotes);
    expect(v.clientText).toBe("");
    expect(v.technical[0]).toBe("B2B business");
    expect(v.technical).toContain("partner_id=ptr_0123456789abcdef");
    expect(v.technical).toContain("wallet_cents=6999");
  });

  it("pēc labošanas visi parseri nolasa to pašu, klientam redzams tikai teksts", () => {
    const before = marks(partnerNotes);
    const next = composeOrderNotes(orderNotesTechnicalParts(partnerNotes), "<p>Pārbaudiet virsbūvi</p>");
    expect(marks(next)).toEqual(before);
    expect(clientVisibleComment(next)).toContain("Pārbaudiet virsbūvi");
    expect(clientVisibleComment(next)).not.toContain("partner_id");
    // Tukšs komentārs - paliek tikai atzīmes.
    expect(marks(composeOrderNotes(orderNotesTechnicalParts(partnerNotes), "<p></p>"))).toEqual(before);
    expect(composeOrderNotes(orderNotesTechnicalParts(partnerNotes), "")).toBe(partnerNotes);
  });

  it("jau labotas (HTML) piezīmes ar klienta tekstu", () => {
    const html = `<p>${partnerNotes} · Zvaniet pēc 17:00</p>`;
    const v = splitOrderNotesForAdmin(html);
    expect(v.clientText).toContain("Zvaniet pēc 17:00");
    expect(v.clientText).not.toContain("wallet_txn");
    expect(marks(composeOrderNotes(v.technical, v.clientText))).toEqual(marks(html));
  });
});
