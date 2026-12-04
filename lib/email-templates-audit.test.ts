import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { getSiteOrigin } from "@/lib/email/mail-config";
import { dealerCheckMentionsProvin } from "@/lib/dealer-check-report";
import { defaultSignOffBlock } from "@/lib/messages/shared-blocks";
import { applyB2bSignature } from "@/lib/messages/localized-templates";

/**
 * E-pasta veidņu audits (docs/audits/email-templates.md).
 * Solis 1: inventāra parādi un `it.todo` nākamajam solim.
 * `EMAIL_TEMPLATES_KNOWN_DEBT_COUNT` = atvērto parādu (`it.todo`) skaits.
 */
export const EMAIL_TEMPLATES_KNOWN_DEBT_COUNT = 12;

const sendTransactionalSrc = readFileSync("lib/email/send-transactional.ts", "utf8");

describe("e-pasta veidņu audits EML (regresija / parāds)", () => {
  it("EML-013: admin lead e-pastos ir escHtmlMail lietotāja laukiem", () => {
    expect(sendTransactionalSrc).toMatch(/function escHtmlMail/);
    expect(sendTransactionalSrc).toMatch(/escHtmlMail\(opts\.name\)/);
    expect(sendTransactionalSrc).toMatch(/escHtmlMail\(opts\.message\)/);
  });

  it("EML-014: listing peek localhost fallback uz provin.lv", () => {
    expect(sendTransactionalSrc).toMatch(/origin\.includes\("localhost"\)/);
    expect(sendTransactionalSrc).toMatch(/https:\/\/provin\.lv\/\?plan=audits#home-hero/);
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

  it.todo("EML-001: getSiteOrigin nedrīkst admin e-pastos lietot preview/localhost production vidē");
  it.todo("EML-002: sendReportReadyEmail custom subject - garums un \\n sanitizācija");
  it.todo("EML-003: vienots sanitizeEmailSubject visiem operatora tematiem");
  it.todo("EML-004: TipTap rich HTML e-pastā - sanitizācija vai aizliegums");
  it.todo("EML-005: apvienot email.dealer.* un email.dealer_send.* šablonus");
  it.todo("EML-006: B2B partner verify/reset - PROVIN bez .LV tematos un fallback copy");
  it.todo("EML-007: saskaņot paraksta politiku (PROVIN.LV vs Nils) ar audit spec");
  it.todo("EML-008: DZA paraksts Nils Valainis vs vienots formāts");
  it.todo("EML-009: CSDD SMS triggers - tukšs html vai tikai text daļa");
  it.todo("EML-010: izsoles arhīva preview URL - absolūtas production saites");
  it.todo("EML-011: dokumentēt/HTML ceļš šablona mainīgajiem ar HTML saturam");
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