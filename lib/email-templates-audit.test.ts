import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { getSiteOrigin } from "@/lib/email/mail-config";
import {
  DEALER_CHECK_DZA_FROM_NAME,
  dealerCheckEmailDefaults,
  dealerCheckMentionsProvin,
} from "@/lib/dealer-check-report";
import type { DealerCheckRecord } from "@/lib/dealer-check";
import { defaultSignOffBlock } from "@/lib/messages/shared-blocks";
import { applyB2bSignature } from "@/lib/messages/localized-templates";

/**
 * E-pasta veidņu audits (docs/audits/email-templates.md).
 * Solis 1: inventāra parādi un `it.todo` nākamajam solim.
 * `EMAIL_TEMPLATES_KNOWN_DEBT_COUNT` = atvērto parādu (`it.todo`) skaits.
 */
export const EMAIL_TEMPLATES_KNOWN_DEBT_COUNT = 3;

const sendTransactionalSrc = readFileSync("lib/email/send-transactional.ts", "utf8");

describe("e-pasta veidņu audits EML (regresija / parāds)", () => {
  it("EML-013: admin lead e-pastos ir escHtmlMail lietotāja laukiem", () => {
    expect(sendTransactionalSrc).toMatch(/function escHtmlMail/);
    expect(sendTransactionalSrc).toMatch(/escHtmlMail\(opts\.name\)/);
    expect(sendTransactionalSrc).toMatch(/escHtmlMail\(opts\.message\)/);
  });

  it("EML-014: listing peek CTA izmanto getEmailLinkOrigin", () => {
    expect(sendTransactionalSrc).toMatch(/getEmailLinkOrigin\(\)/);
    expect(sendTransactionalSrc).toMatch(/\$\{origin\}\/\?plan=audits#home-hero/);
  });

  it("EML-015: e-pasta ikonu bāze ir absolūta provin.lv", async () => {
    const { EMAIL_ICON_BASE_URL } = await import("@/lib/email/email-layout");
    expect(EMAIL_ICON_BASE_URL).toBe("https://www.provin.lv/email");
  });

  it("EML-016: sendSmtpMail vienmēr saņem text un html (izņēmums CSDD SMS)", () => {
    expect(sendTransactionalSrc).toMatch(/async function sendSmtpMail\(opts:/);
    expect(sendTransactionalSrc).toMatch(/text: opts\.text/);
    expect(sendTransactionalSrc).toMatch(/html: opts\.html/);
    expect(sendTransactionalSrc).toMatch(/sendCsddSmsTriggerEmail[\s\S]*?html: ""/);
  });

  it("EML-017: B2B paraksts noņem Nils rindu un PROVIN.LV", () => {
    const raw = "Ar cieņu,\nNils Valainis\nIRISS\nPROVIN.LV";
    const out = applyB2bSignature(raw);
    expect(out).not.toMatch(/\bNils\b/);
    expect(out).not.toContain("PROVIN.LV");
    expect(out.split("\n").filter((l) => l.includes("PROVIN")).length).toBeGreaterThan(0);
  });

  it("EML-019: noklusējuma B2C paraksts ir PROVIN.LV bez vārda", () => {
    expect(defaultSignOffBlock()).toBe("Ar cieņu,\nPROVIN.LV");
    expect(defaultSignOffBlock()).not.toMatch(/\bNils\b/);
  });

  it("EML-021: DZA helper atpazīst PROVIN pieminējumu", () => {
    expect(dealerCheckMentionsProvin("Skatiet provin.lv")).toBe(true);
    expect(dealerCheckMentionsProvin("Dzintarzeme Auto")).toBe(false);
  });

  it("EML-001/010: getEmailLinkOrigin fallback un nav preview hosta", async () => {
    const { getEmailLinkOrigin, EMAIL_LINK_FALLBACK_ORIGIN } = await import("@/lib/email/mail-config");
    const prev = process.env.NEXT_PUBLIC_SITE_URL;
    process.env.NEXT_PUBLIC_SITE_URL = "https://branch.vercel.app";
    expect(getEmailLinkOrigin()).toBe(EMAIL_LINK_FALLBACK_ORIGIN);
    process.env.NEXT_PUBLIC_SITE_URL = prev;
  });

  it("EML-002/003: sendSmtpMail lieto sanitizeEmailSubject", () => {
    expect(sendTransactionalSrc).toMatch(/sanitizeEmailSubject\(opts\.subject\)/);
  });

  it("EML-004: rich HTML ceļā ir sanitizeAdminRichHtml", async () => {
    const src = await import("node:fs").then((fs) => fs.readFileSync("lib/messages/email-html-from-template.ts", "utf8"));
    expect(src).toMatch(/sanitizeAdminRichHtml/);
  });

  it("EML-006: partner fallback tematos nav PROVIN.LV", () => {
    expect(sendTransactionalSrc).not.toMatch(/PROVIN\.LV: apstipriniet/);
    expect(sendTransactionalSrc).toContain("PROVIN · Apstipriniet e-pastu");
  });

  it("EML-011: resolve-message escapo mainīgos HTML ceļam", async () => {
    const src = await import("node:fs").then((fs) => fs.readFileSync("lib/messages/resolve-message.ts", "utf8"));
    expect(src).toMatch(/escapeTemplateVarsForEmailHtml/);
  });

  it("EML-007: B2C paraksts PROVIN.LV, B2B tikai PROVIN bez personas vārda", () => {
    expect(defaultSignOffBlock()).toBe("Ar cieņu,\nPROVIN.LV");
    const b2b = applyB2bSignature("Ar cieņu,\nNils Valainis\nPROVIN.LV");
    expect(b2b).toBe("Ar cieņu,\nPROVIN");
    expect(b2b).not.toMatch(/\bNils\b/);
  });

  it("EML-008: DZA kanāls atsevišķi no B2B - PROVIN paraksts tikai ārpus dzintarzeme šablona", () => {
    const base = {
      id: "dc-1",
      vin: "WBA8A71070K896936",
      vehicle: { make: "BMW", model: "320d" },
      template: "cits",
    } as DealerCheckRecord;
    const dza = dealerCheckEmailDefaults({ ...base, template: "dzintarzeme" });
    const cits = dealerCheckEmailDefaults(base);
    expect(DEALER_CHECK_DZA_FROM_NAME).toBeTruthy();
    expect(dza.text).not.toMatch(/provin/i);
    expect(dza.text).toContain(DEALER_CHECK_DZA_FROM_NAME);
    expect(cits.text).not.toMatch(/\bNils Valainis\b/);
    expect(applyB2bSignature(cits.text)).not.toMatch(/\bNils\b/);
  });

  it.todo("EML-005: apvienot email.dealer.* un email.dealer_send.* šablonus");
  it.todo("EML-009: CSDD SMS triggers - tukšs html vai tikai text daļa");
  it.todo("EML-012: servera pārbaude dealerCheckMentionsProvin pirms DZA sūtīšanas");

  it("EML-020: Auto-Submitted header transakciju pastā", () => {
    expect(sendTransactionalSrc).toMatch(/Auto-Submitted/);
    expect(sendTransactionalSrc).toMatch(/auto-generated/);
  });

  it("EML-022: admin jauna pasūtījuma plain teksts lieto ?? \"-\"", () => {
    expect(sendTransactionalSrc).toMatch(/adminOrderPlainText/);
    expect(sendTransactionalSrc).toMatch(/customerName \?\? "-"/);
  });

  it("EML-018: staff invite temats ir IRISS, ne PROVIN", () => {
    expect(sendTransactionalSrc).toMatch(/IRISS: uzaicinājums iestatīt pieeju/);
  });

  it("getSiteOrigin atgriež nenulātu string", () => {
    expect(typeof getSiteOrigin()).toBe("string");
    expect(getSiteOrigin().length).toBeGreaterThan(0);
  });
});