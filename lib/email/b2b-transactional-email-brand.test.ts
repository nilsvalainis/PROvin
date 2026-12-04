import { describe, expect, it, vi, beforeEach } from "vitest";
import { renderB2bTopupInvoiceEmail } from "@/lib/b2b-topup-invoice";
import { b2bWalletRefundEmailProduct, renderB2bWalletRefundEmail } from "@/lib/b2b-wallet-refund-email";

const sent: Array<{ from?: string; subject: string; text: string; html: string }> = [];

vi.mock("nodemailer", () => ({
  default: {
    createTransport: () => ({
      sendMail: async (m: { from?: string; subject: string; text: string; html: string }) => {
        sent.push({ from: m.from, subject: m.subject, text: m.text, html: m.html });
      },
    }),
  },
}));

const VIN = "WAUZZZF43PA018831";
const PARTNER_URL = "https://www.provin.lv/lv/partneriem/demo?token=test";

/** B2B partneru e-pastos: tikai PROVIN; URL ar provin.lv drīkst palikt. */
function assertB2bPartnerEmailBrand(
  mail: { subject: string; text: string; html: string },
  label: string,
): void {
  const bundle = `${mail.subject}\n${mail.text}\n${mail.html}`;
  expect(bundle, label).not.toMatch(/\bPROVIN\.LV\b/);
  expect(bundle, label).not.toMatch(/\bIRISS\b/i);
  expect(bundle, label).not.toMatch(/\bDzintarzeme\b/i);
  expect(bundle, label).not.toMatch(/\bSIA\b/);
  expect(bundle, label).not.toMatch(/\bPVN\b/);
  expect(bundle, label).not.toMatch(/\bReg\.\s*nr\./i);
  expect(mail.html, label).not.toContain(">.LV<");
  expect(mail.html, label).not.toMatch(/>provin\.lv</i);
}

const MIN_PDF = { filename: "demo.pdf", content: Buffer.from("%PDF-1.4 demo"), contentType: "application/pdf" };

describe("B2B transakciju e-pasti: render caur send-transactional (mock SMTP)", () => {
  beforeEach(() => {
    sent.length = 0;
    process.env.SMTP_USER = "demo@example.com";
    process.env.SMTP_PASS = "demo-pass";
    vi.resetModules();
  });

  it.each(["lv", "en", "de", "ru"] as const)("partner verify signup (%s)", async (locale) => {
    const m = await import("@/lib/email/send-transactional");
    await m.sendPartnerVerifyEmail({ to: "partner@example.lv", verifyUrl: PARTNER_URL, locale });
    expect(sent).toHaveLength(1);
    assertB2bPartnerEmailBrand(sent[0]!, `verify signup ${locale}`);
    expect(sent[0]!.from).toMatch(/^PROVIN </);
    expect(sent[0]!.subject).toMatch(/^PROVIN · /);
    expect(sent[0]!.text).toContain(PARTNER_URL);
  });

  it.each(["lv", "en"] as const)("partner verify email_change (%s)", async (locale) => {
    const m = await import("@/lib/email/send-transactional");
    await m.sendPartnerVerifyEmail({
      to: "partner@example.lv",
      verifyUrl: PARTNER_URL,
      locale,
      purpose: "email_change",
    });
    assertB2bPartnerEmailBrand(sent[0]!, `verify change ${locale}`);
  });

  it.each(["lv", "en", "de", "ru"] as const)("partner password reset (%s)", async (locale) => {
    const m = await import("@/lib/email/send-transactional");
    await m.sendPartnerPasswordResetEmail({ to: "partner@example.lv", resetUrl: PARTNER_URL, locale });
    assertB2bPartnerEmailBrand(sent[0]!, `password reset ${locale}`);
    expect(sent[0]!.from).toMatch(/^PROVIN </);
  });

  it("maka papildināšanas rēķins", async () => {
    const rendered = renderB2bTopupInvoiceEmail({
      summa: "100,00 €",
      atlikums: "200,00 €",
      rekins: "IRS-2026-0001",
      uznemums: "Demo Partneris",
    });
    const m = await import("@/lib/email/send-transactional");
    await m.sendB2bWalletTopupInvoiceEmail({
      to: "partner@example.lv",
      subject: rendered.subject,
      text: rendered.text,
      lang: "lv",
    });
    assertB2bPartnerEmailBrand(sent[0]!, "topup invoice");
    expect(sent[0]!.from).toMatch(/^PROVIN </);
  });

  it("maka atmaksa (nav datu)", async () => {
    const rendered = renderB2bWalletRefundEmail(
      {
        vin: VIN,
        summa: "19,99 €",
        atlikums: "80,00 €",
        produkts: b2bWalletRefundEmailProduct("dealer_pro", "lv"),
      },
      "lv",
    );
    const m = await import("@/lib/email/send-transactional");
    await m.sendB2bWalletRefundEmail({
      to: "partner@example.lv",
      subject: rendered.subject,
      text: rendered.text,
      lang: "lv",
    });
    assertB2bPartnerEmailBrand(sent[0]!, "wallet refund");
  });

  it("atskaite gatava (B2B partnera klients)", async () => {
    const m = await import("@/lib/email/send-transactional");
    await m.sendReportReadyEmail({
      to: "client@example.lv",
      carVin: VIN,
      productKind: "dealer",
      b2bClient: true,
      lang: "en",
      attachments: [MIN_PDF],
    });
    assertB2bPartnerEmailBrand(sent[0]!, "report ready b2b");
    expect(sent[0]!.from).toMatch(/^PROVIN </);
    expect(sent[0]!.text.trim().split("\n").pop()).toBe("PROVIN");
  });

  it("dīlera operators (B2B, bez atmaksas)", async () => {
    const m = await import("@/lib/email/send-transactional");
    await m.sendDealerDataOperatorEmail({
      to: "client@example.lv",
      subject: `PROVIN · Dealer data · ${VIN}`,
      text: ["Hello,", "", "Report attached.", "", "Best regards,", "PROVIN"].join("\n"),
      b2bClient: true,
      lang: "en",
      context: { situation: "ready", vin: VIN, attachments: [{ filename: "demo.pdf", bytes: 120 }] },
    });
    assertB2bPartnerEmailBrand(sent[0]!, "dealer operator b2b");
    expect(sent[0]!.from).toMatch(/^PROVIN </);
  });
});