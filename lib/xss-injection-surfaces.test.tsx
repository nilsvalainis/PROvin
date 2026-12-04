/**
 * XSS / HTML injekcijas regresijas testi lietotāja un operatora tekstu izvadēm.
 * Produkcijas kodu nemaina; konstatēti trūkumi - it.todo ar P1/P2.
 */
import React from "react";
import { describe, expect, it } from "vitest";
import { JsonLd } from "@/components/seo/JsonLd";
import { renderHtml } from "@/lib/test-render";
import { sanitizeBlogInlineHtml } from "@/lib/admin-tiptap/blog-inline-html";
import { highlightListingDamage } from "@/lib/iriss-listings-damage";
import { plainTextToEmailHtmlParagraphs } from "@/lib/dealer-data-client-email";
import { messageHtmlFromTemplate } from "@/lib/messages/email-html-from-template";
import type { MessageTemplateDef } from "@/lib/messages/types";
import { dealerCheckDzaEmailHtml } from "@/lib/dealer-check-report";
import { emailButton, emailLink } from "@/lib/email/email-layout";
import {
  adminAuditSlaWarningHtml,
  adminNewOrderHtml,
  adminNewPartnerHtml,
  auditCompletedEmailHtml,
  b2bProvinEmailHtml,
  dealerDataNoDataRefundEmailHtml,
  dealerDataOperatorMessageEmailHtml,
  irissOfferQuestionHtml,
  listingPeekCustomerCommentHtml,
  morningSummaryEmailHtml,
  partnerPasswordResetEmailHtml,
  partnerVerifyEmailHtml,
  paymentConfirmationHtml,
  reviewAskEmailHtml,
  staffInviteEmailHtml,
} from "@/lib/email/html-templates";
import { sanitizeAdminRichHtml } from "@/lib/admin-rich-html-sanitize";

const SCRIPT = "<script>alert(1)</script>";
const IMG_BREAKOUT = '"><img src=x onerror=alert(1)>';
const JS_HREF = "javascript:alert(1)";
const FAKE_VIN = "ZZ999ZZZZZZZZZZZZ9";
const HTTPS_OK = "https://www.provin.lv/lv";

/** Nav izpildāma markup / notikumu handleru HTML (pēc escapēšanas atlikušais &lt;…&gt; ir OK). */
function expectNoExecutableMarkup(html: string): void {
  expect(html).not.toMatch(/<script[\s/>]/i);
  expect(html).not.toMatch(/<\/script>/i);
  expect(html).not.toMatch(/<img[^>]*\bonerror\s*=/i);
  expect(html).not.toMatch(/\bon\w+\s*=\s*["'][^"']*alert/i);
}

/** href atribūtos nedrīkst būt javascript: vai data: (izņemot cid: e-pastos, ko šeit neparedzam). */
function expectNoUnsafeHrefProtocols(html: string): void {
  for (const m of html.matchAll(/\bhref\s*=\s*["']([^"']*)["']/gi)) {
    const href = (m[1] ?? "").trim().toLowerCase();
    if (!href) continue;
    expect(href.startsWith("javascript:"), `unsafe href: ${m[1]}`).toBe(false);
    expect(href.startsWith("data:"), `unsafe href: ${m[1]}`).toBe(false);
  }
}

function expectSafeUserHtml(html: string): void {
  expectNoExecutableMarkup(html);
  expectNoUnsafeHrefProtocols(html);
}

describe("xss helpers", () => {
  it("detects javascript in href", () => {
    expectNoUnsafeHrefProtocols('<a href="https://ok.lv">x</a>');
    expect(() => expectNoUnsafeHrefProtocols(`<a href="${JS_HREF}">x</a>`)).toThrow();
  });
});

describe("JSON-LD (JsonLd)", () => {
  it("escapes < iekš JSON, lai nepārtrauktu script tagu", () => {
    const html = renderHtml(
      <JsonLd
        data={{
          "@context": "https://schema.org",
          name: `PROVIN AUDITS ${SCRIPT}`,
          description: `</script>${IMG_BREAKOUT}`,
        }}
      />,
    );
    expect(html).toContain('type="application/ld+json"');
    expect(html).not.toContain(`</script>${IMG_BREAKOUT}`);
    expect(html).toContain("\\u003c/script");
    expect(html).toContain("\\u003cscript");
    expect(html).not.toMatch(/<img[^>]*\bonerror\s*=/i);
  });
});

describe("blogs (sanitizeBlogInlineHtml, BlogPostBody innerHTML ceļš)", () => {
  it("nerada izpildāmu markup no admin TipTap ievades", () => {
    const raw = `<p>Teksts ${SCRIPT}</p><p><a href="${JS_HREF}">x</a> <strong>ok</strong></p>`;
    const safe = sanitizeBlogInlineHtml(raw);
    const html = renderHtml(<div dangerouslySetInnerHTML={{ __html: safe }} />);
    expectNoExecutableMarkup(html);
    expect(html).not.toMatch(/href\s*=\s*["']javascript:/i);
    expect(html).toContain("<strong>ok</strong>");
  });
});

describe("admin rich HTML sanitize (innerHTML ceļš)", () => {
  it("nomāc tipiskos XSS ievades vektorus", () => {
    for (const raw of [SCRIPT, IMG_BREAKOUT, `<a href="${JS_HREF}">x</a>`]) {
      const safe = sanitizeAdminRichHtml(raw);
      expectNoExecutableMarkup(safe);
      expect(safe).not.toMatch(/href\s*=\s*["']javascript:/i);
    }
  });
});

describe("sludinājuma bojājumu izceļš (highlightListingDamage)", () => {
  it("escapē raw tekstu ar <mark>", () => {
    const text = `Labs auto ${SCRIPT} ${IMG_BREAKOUT}`;
    const html = highlightListingDamage(text, [{ s: 0, e: 4, cat: "Motors" }]);
    expect(html).toContain("<mark");
    expectNoExecutableMarkup(html);
    expect(html).toContain("&lt;script");
  });
});

describe("e-pasta izkārtojums (email-layout)", () => {
  it.todo(
    "P1 lib/email/email-layout.ts emailLink: label html netiek escapots - var injectēt <img onerror=…>",
  );

  it("emailLink: javascript href un neescapots label (reģresijas enkurs)", () => {
    const html = emailLink(JS_HREF, IMG_BREAKOUT);
    expect(html).toContain(`href="${JS_HREF}"`);
    expect(html).toMatch(/<img[^>]*\bonerror\s*=/i);
  });

  it("emailButton escapē labelHtml bet nevalidē URL protokolu", () => {
    const html = emailButton(JS_HREF, "&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(html).toContain(`href="${JS_HREF}"`);
    expectNoExecutableMarkup(html);
  });
});

describe("plainTextToEmailHtmlParagraphs", () => {
  it("escapē HTML un saglabā rindkopas", () => {
    const html = plainTextToEmailHtmlParagraphs(`Sveiki ${SCRIPT}\n${IMG_BREAKOUT}`);
    expectNoExecutableMarkup(html);
    expect(html).toContain("&lt;script");
  });
});

describe("dealerCheckDzaEmailHtml", () => {
  it("escapē klienta / operatora brīvo tekstu", () => {
    const html = dealerCheckDzaEmailHtml(`Labdien ${SCRIPT}\n${IMG_BREAKOUT}`);
    expectNoExecutableMarkup(html);
    expect(html).toContain("&lt;script");
  });
});

describe("html-templates: lietotāja / operatora lauki", () => {
  const maliciousComment = `Sludinājums ${SCRIPT}\n${IMG_BREAKOUT}`;

  it("listingPeekCustomerCommentHtml escapē komentāru un bloķē javascript sludinājuma saiti", () => {
    const html = listingPeekCustomerCommentHtml({
      comment: maliciousComment,
      auditsUrl: HTTPS_OK,
      listingUrl: JS_HREF,
    });
    expectNoExecutableMarkup(html);
    expectNoUnsafeHrefProtocols(html);
    expect(html).toContain("&lt;script");
    expect(html).not.toMatch(/javascript:/i);
  });

  it.todo(
    "P2 lib/email/html-templates.ts listingPeekCustomerCommentHtml: auditsUrl / CTA href nav ierobežots ar isValidHttpUrl - javascript: var nonākt pogā",
  );

  it("adminNewOrderHtml / adminNewPartnerHtml / adminAuditSlaWarningHtml escapē rindas", () => {
    const line = { label: `E-pasts ${SCRIPT}`, value: IMG_BREAKOUT };
    for (const html of [
      adminNewOrderHtml([line, { label: "VIN", value: FAKE_VIN }]),
      adminNewPartnerHtml({ adminUrl: HTTPS_OK, lines: [line] }),
      adminAuditSlaWarningHtml({ adminUrl: HTTPS_OK, lines: [line] }),
    ]) {
      expectSafeUserHtml(html);
      expect(html).toContain("&lt;script");
    }
  });

  it("staffInviteEmailHtml escapē vārdu", () => {
    const html = staffInviteEmailHtml({
      name: `Anna ${SCRIPT}`,
      inviteUrl: HTTPS_OK,
    });
    expectSafeUserHtml(html);
    expect(html).toContain("&lt;script");
  });

  it("auditCompletedEmailHtml escapē auto nosaukumu un pielikumu failus", () => {
    const html = auditCompletedEmailHtml({
      carVin: `${SCRIPT} ${FAKE_VIN}`,
      attachmentLines: [],
      attachments: [{ filename: `atskait${IMG_BREAKOUT}.pdf`, bytes: 1000 }],
      car: `BMW X5 ${SCRIPT}`,
      facts: [{ label: `Km ${SCRIPT}`, value: IMG_BREAKOUT }],
    });
    expectSafeUserHtml(html);
    expect(html).toContain("&lt;script");
  });

  it("paymentConfirmationHtml escapē summu; nederīgs VIN netiek rādīts statusa kartē", () => {
    const html = paymentConfirmationHtml({
      invoiceUrl: HTTPS_OK,
      amountLine: IMG_BREAKOUT,
      vin: `${SCRIPT}${FAKE_VIN}`,
    });
    expect(html).toContain("&quot;&gt;&lt;img src=x onerror=alert(1)&gt;");
    expect(html).not.toContain("<img src=x");
    expectNoExecutableMarkup(html);
  });

  it.todo(
    "P2 lib/email/html-templates.ts paymentConfirmationHtml: invoiceUrl tiek liktas emailButton bez isValidHttpUrl - javascript: var nonākt CTA href",
  );

  it("partnerVerifyEmailHtml / partnerPasswordResetEmailHtml izmanto verifyUrl bez http validācijas", () => {
    const verify = partnerVerifyEmailHtml({ verifyUrl: JS_HREF, locale: "lv" });
    const reset = partnerPasswordResetEmailHtml({ resetUrl: JS_HREF, locale: "lv" });
    expectNoExecutableMarkup(verify);
    expectNoExecutableMarkup(reset);
    expect(verify).toContain(`href="${JS_HREF}"`);
    expect(reset).toContain(`href="${JS_HREF}"`);
  });

  it.todo(
    "P2 lib/email/html-templates.ts partnerVerifyEmailHtml / partnerPasswordResetEmailHtml: ctaHref bez isValidHttpUrl",
  );

  it("dealerDataOperatorMessageEmailHtml escapē tekstu; javascript intent rinda neveido pogu", () => {
    const html = dealerDataOperatorMessageEmailHtml({
      text: `Labdien ${SCRIPT}\n\nApmaksāt: ${JS_HREF}\n\nAr cieņu,\nPROVIN`,
    });
    expectNoExecutableMarkup(html);
    expect(html).toContain("&lt;script");
    expect(html).not.toMatch(/>\s*Apmaksāt\s*</);
    expectNoUnsafeHrefProtocols(html);
  });

  it("dealerDataOperatorMessageEmailHtml linkificē tikai https saites escapētā tekstā", () => {
    const html = dealerDataOperatorMessageEmailHtml({
      text: `Skatīt: ${HTTPS_OK}/pasutijums\nSlikts: ${JS_HREF}`,
    });
    expect(html).toContain(`href="${HTTPS_OK}/pasutijums"`);
    expect(html).not.toMatch(/href\s*=\s*["']javascript:/i);
    expectNoExecutableMarkup(html);
  });

  it("dealerDataNoDataRefundEmailHtml / b2bProvinEmailHtml / reviewAsk escapē VIN un rindkopas", () => {
    const noData = dealerDataNoDataRefundEmailHtml({ vin: `${SCRIPT}${FAKE_VIN}`, amountEur: IMG_BREAKOUT });
    const b2b = b2bProvinEmailHtml({
      title: SCRIPT,
      paragraphs: [maliciousComment, IMG_BREAKOUT],
    });
    const review = reviewAskEmailHtml({
      greeting: `Sveiki ${SCRIPT}`,
      body: maliciousComment,
      button: "Atstāt atsauksmi",
      href: HTTPS_OK,
      questions: IMG_BREAKOUT,
    });
    for (const html of [noData, b2b, review]) {
      expectSafeUserHtml(html);
    }
  });

  it("morningSummaryEmailHtml un irissOfferQuestionHtml escapē operatora laukus", () => {
    const morning = morningSummaryEmailHtml({
      dateLabel: SCRIPT,
      pageUrl: HTTPS_OK,
      open: 1,
      urgent: 0,
      overdue: 0,
      openAudits: 1,
      openPeeks: 0,
      newPeeksLast24h: 0,
      overdueAudits: [{ title: IMG_BREAKOUT, detail: SCRIPT }],
      dueTodayAudits: [],
      newPeeks: [],
    });
    const iriss = irissOfferQuestionHtml({
      title: SCRIPT,
      question: maliciousComment,
      adminUrl: HTTPS_OK,
      lines: [{ label: "VIN", value: `${FAKE_VIN}${IMG_BREAKOUT}` }],
      ctaLabel: "Atvērt",
    });
    for (const html of [morning, iriss]) {
      expectSafeUserHtml(html);
      expect(html).toContain("&lt;script");
    }
  });
});

describe("messageHtmlFromTemplate", () => {
  const listingDef: MessageTemplateDef = {
    id: "email.listing_peek.test",
    channel: "email",
    group: "test",
    title: "Peek",
    body: "",
    vars: [],
    htmlKind: "listing_peek",
  };

  it("listing_peek ceļš escapē komentāru un sludinājuma saiti", () => {
    const html = messageHtmlFromTemplate(
      listingDef,
      maliciousFallback(),
      undefined,
      {
        komentars: maliciousComment(),
        audits_cta_saite: HTTPS_OK,
        sludinajuma_saite: JS_HREF,
      },
    );
    expectSafeUserHtml(html);
  });

  it("dealer_operator ceļš escapē plainText", () => {
    const def: MessageTemplateDef = {
      id: "email.dealer.ready_pdf",
      channel: "email",
      group: "test",
      title: "PROVIN · gatavs",
      body: "",
      vars: [],
      htmlKind: "dealer_operator",
      meta: { productKind: "dealer" },
    };
    const html = messageHtmlFromTemplate(def, `Teksts ${SCRIPT}`, "PROVIN · subj", { vin: FAKE_VIN });
    expectSafeUserHtml(html);
    expect(html).toContain("&lt;script");
  });

  it("payment_confirmation ceļš escapē laukus", () => {
    const def: MessageTemplateDef = {
      id: "email.pay.test",
      channel: "email",
      group: "test",
      title: "Pay",
      body: "",
      vars: [],
      htmlKind: "payment_confirmation",
    };
    const html = messageHtmlFromTemplate(def, "", undefined, {
      rekins_saite: HTTPS_OK,
      summa: IMG_BREAKOUT,
      vin: `${SCRIPT}${FAKE_VIN}`,
    });
    expectNoExecutableMarkup(html);
    expect(html).toContain("&quot;&gt;&lt;img");
  });

  it("plain_paragraphs ceļš escapē", () => {
    const def: MessageTemplateDef = {
      id: "email.plain.test",
      channel: "email",
      group: "test",
      title: "Plain",
      body: "",
      vars: [],
      htmlKind: "plain_paragraphs",
    };
    const html = messageHtmlFromTemplate(def, maliciousComment(), undefined, {});
    expectNoExecutableMarkup(html);
    expect(html).toContain("&lt;script");
  });
});

function maliciousComment(): string {
  return `Apraksts ${SCRIPT} ${IMG_BREAKOUT}`;
}

function maliciousFallback(): string {
  return maliciousComment();
}

/** Dokumentēti atklātie trūkumi (it.todo augšā) - šeit fiksējam pašreizējo uzvedību pārbaudei. */
describe("zināmie href protokolu trūkumi (regresijas enkurs)", () => {
  it("paymentConfirmationHtml ar javascript invoiceUrl - saglabājas href (jālabo atsevišķi)", () => {
    const html = paymentConfirmationHtml({
      invoiceUrl: JS_HREF,
      amountLine: "39,99 €",
      vin: FAKE_VIN,
    });
    expect(html).toMatch(/href="javascript:alert\(1\)"/);
  });

  it("listingPeek ar javascript auditsUrl - saglabājas href (jālabo atsevišķi)", () => {
    const html = listingPeekCustomerCommentHtml({
      comment: "ok",
      auditsUrl: JS_HREF,
      listingUrl: null,
    });
    expect(html).toMatch(/href="javascript:alert\(1\)"/);
  });
});