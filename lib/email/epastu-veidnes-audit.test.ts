import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { getPublicSiteOriginForEmail, getSiteOrigin } from "@/lib/email/mail-config";
import { emailSafeHref } from "@/lib/email/email-layout";
import {
  auditCompletedEmailHtml,
  paymentConfirmationHtml,
  partnerVerifyEmailHtml,
  reviewAskEmailHtml,
  staffInviteEmailHtml,
} from "@/lib/email/html-templates";
import { buildClientLinkEmailCopy } from "@/lib/client-link";
import { buildDealerSendMessage } from "@/lib/dealer-send-message";
import { unpaidReminderFallbackCopy } from "@/lib/admin-unpaid-reminder-copy";
import { sendCsddSmsTriggerEmail } from "@/lib/email/send-transactional";

const VIN = "WDD12345678901234";
const SAMPLE = {
  invoice: "https://www.provin.lv/api/invoice/download?token=tok_demo",
  verify: "https://www.provin.lv/lv/partneriem/apstiprinat?token=ver_demo",
  review: "https://g.page/r/demo/review",
  invite: "https://www.provin.lv/admin/uzaicinajums/demo",
  payment: "https://www.provin.lv/apmaksa/demo",
};

function noUnsafeHref(html: string): void {
  expect(html).not.toMatch(/href=["']javascript:/i);
  expect(html).not.toMatch(/href=["']data:/i);
}

describe("e-pastu veidņu audits (2026-12) - tehniskie invarianti", () => {
  const env = process.env;

  beforeEach(() => {
    process.env = { ...env };
  });

  afterEach(() => {
    process.env = env;
  });

  it("getPublicSiteOriginForEmail - ne localhost klientu saitēm", () => {
    delete process.env.NEXT_PUBLIC_SITE_URL;
    delete process.env.VERCEL_URL;
    expect(getSiteOrigin()).toMatch(/localhost/);
    expect(getPublicSiteOriginForEmail()).toBe("https://www.provin.lv");
    process.env.NEXT_PUBLIC_SITE_URL = "https://www.provin.lv";
    expect(getPublicSiteOriginForEmail()).toBe("https://www.provin.lv");
  });

  it("emailSafeHref - bloķē javascript, atļauj https un mailto", () => {
    expect(emailSafeHref("https://www.provin.lv/x")).toContain("https://www.provin.lv/x");
    expect(emailSafeHref("mailto:info@provin.lv?subject=a")).toContain("mailto:");
    expect(emailSafeHref("javascript:alert(1)")).toBe("#");
  });

  it("maksājuma apstiprinājums - nederīga rēķina saite nepārtop par javascript pogā", () => {
    const html = paymentConfirmationHtml({
      invoiceUrl: "javascript:alert(1)",
      amountLine: "69,99 €",
      vin: VIN,
    });
    noUnsafeHref(html);
    expect(html).toContain('href="#"');
    expect(html).toContain("69,99 €");
  });

  it("maksājuma apstiprinājums - derīga rēķina saite", () => {
    const html = paymentConfirmationHtml({
      invoiceUrl: SAMPLE.invoice,
      amountLine: "69,99 €",
      vin: VIN,
    });
    expect(html).toContain(`href="${SAMPLE.invoice}"`);
    expect(html).not.toMatch(/[\u2013\u2014]/);
  });

  it("atskaite gatava (AUDITS) - absolūtas ikonas, bez garām svītrām", () => {
    const html = auditCompletedEmailHtml({
      carVin: VIN,
      attachmentLines: ["PROVIN_AUDITS_demo.pdf"],
      productKind: "audits",
      includeGoogleReview: false,
      lang: "lv",
    });
    expect(html).toContain("https://www.provin.lv/email/");
    noUnsafeHref(html);
    expect(html).not.toMatch(/[\u2013\u2014]/);
    expect(html).toContain("PROVIN.LV");
  });

  it("B2B atskaite gatava - zīmols bez .LV", () => {
    const html = auditCompletedEmailHtml({
      carVin: VIN,
      attachmentLines: ["demo.pdf"],
      productKind: "dealer",
      b2bClient: true,
      lang: "en",
    });
    expect(html).not.toContain("PROVIN.LV");
    expect(html).toContain("Report ready");
  });

  it("partnera apstiprinājums - CTA ar https", () => {
    const html = partnerVerifyEmailHtml({ verifyUrl: SAMPLE.verify, locale: "lv" });
    expect(html).toContain(SAMPLE.verify);
    noUnsafeHref(html);
  });

  it("Google atsauksmes lūgums - escapots saturs", () => {
    const html = reviewAskEmailHtml({
      greeting: 'Labdien! <script>alert(1)</script>',
      body: "Teksts",
      button: "Novērtēt Google",
      href: SAMPLE.review,
      questions: "Jautājumi?",
    });
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain(SAMPLE.review);
  });

  it("IRISS staff uzaicinājums - Nils, bez domuzīmēm", () => {
    const html = staffInviteEmailHtml({ name: "Anna <test>", inviteUrl: SAMPLE.invite });
    expect(html).toContain("Nils");
    expect(html).not.toContain("<test>");
    expect(html).toContain(SAMPLE.invite);
    expect(html).not.toMatch(/[\u2013\u2014]/);
  });

  it("dīlera «Sūtīt klientam» - oficiālā dīlera dati, paraksts PROVIN.LV", () => {
    const msg = buildDealerSendMessage({
      channel: "email",
      situation: "ready",
      b2b: false,
      vin: VIN,
      lang: "lv",
    });
    expect(msg.subject).toBeTruthy();
    expect(msg.text).toContain("oficiālā dīlera dati");
    expect(msg.text).toContain("PROVIN.LV");
    expect(msg.text).not.toMatch(/[\u2013\u2014]/);
  });

  it("klienta saite (client_link) - maksājuma URL https", () => {
    const copy = buildClientLinkEmailCopy({
      lang: "lv",
      amountCents: 6999,
      productName: "PROVIN AUDITS",
      url: SAMPLE.payment,
      expiresAt: "2030-01-01T12:00:00.000Z",
      vin: VIN,
    });
    expect(copy.text).toContain(SAMPLE.payment);
    expect(copy.text).toMatch(/69,99\s*€/);
    expect(copy.subject.length).toBeLessThanOrEqual(180);
  });

  it("neapmaksāta atgādinājuma melnraksts - text un subject", () => {
    const { subject, text } = unpaidReminderFallbackCopy({ vin: VIN, paymentUrl: SAMPLE.payment });
    expect(subject).toContain(VIN);
    expect(text).toContain(SAMPLE.payment);
    expect(text).toContain("PROVIN.LV");
    expect(subject).not.toMatch(/[\u2013\u2014]/);
  });
});

describe("CSDD SMS trigeris - text/plain un minimāls HTML", () => {
  it("sūta abas versijas bez tukša HTML", async () => {
    const sent: { text?: string; html?: string }[] = [];
    const transport = await import("nodemailer");
    const createTransport = vi.spyOn(transport.default, "createTransport").mockReturnValue({
      sendMail: async (m: { text?: string; html?: string }) => {
        sent.push(m);
      },
    } as never);
    process.env.SMTP_USER = "u@example.com";
    process.env.SMTP_PASS = "pass";
    try {
      await sendCsddSmsTriggerEmail({ to: "n@example.com", number: "+37120000000", body: "CSDD demo" });
      expect(sent[0]?.text).toContain("+37120000000");
      expect(sent[0]?.html).toContain("+37120000000");
      expect(sent[0]?.html?.length).toBeGreaterThan(10);
    } finally {
      createTransport.mockRestore();
      delete process.env.SMTP_USER;
      delete process.env.SMTP_PASS;
    }
  });
});