import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildAuditSendMessage } from "@/lib/audits-send-message";
import type { ClientReportLang } from "@/lib/client-report-i18n";
import { withContractNotePlain } from "@/lib/email/client-email-contact";
import { dealerDataOperatorMessageEmailHtml, reviewAskEmailHtml } from "@/lib/email/html-templates";
import { buildReviewAskEmail } from "@/lib/review-ask";

/**
 * Atskaites «Sūtīt atskaiti» (AUDITS, B2C) un atsauksmes pieprasījuma e-pasts EN/RU/DE: nav latviešu atlieku
 * (temats, teksts, HTML, kājene, paraksts, saites). Sintētiski dati. Ar EMAIL_RENDER_OUT=<mape> saglabā HTML/tekstu apskatei.
 */
const VIN = "ZPBED5ZL7TLA44898";
const CAR = "Lamborghini Urus";
const LV_DIACRITICS = /[āēīūšžčņļķģĀĒĪŪŠŽČŅĻĶĢ]/;
const LV_WORDS = /\b(Atskaite|atskaite|Ar cieņu|Labdien|Pielikum|Jautājum|Novērtēt|Lietošanas|Privātuma|Nobraukums|Transportlīdzekļ|gatava|Šis e-pasts|nosūtīts|Vajag konsultāc|Uzdot jautājumu)\b/;
const LONG_DASH = /[—–]/;

function stripAllowed(s: string): string {
  // Īpašvārdi / tehniskas rindas, kur garumzīmes pieļaujamas.
  return s.replace(/Valainis/g, "").replace(/Rīga|Rīgā/g, "");
}

function reportParts(lang: ClientReportLang, opts: { corrected?: boolean; contractNote?: boolean } = {}) {
  const msg = buildAuditSendMessage({
    channel: "email",
    situation: opts.corrected ? "fixed" : "ready",
    b2b: false,
    vin: VIN,
    car: CAR,
    lang,
  });
  const text = opts.contractNote ? withContractNotePlain(msg.text, lang) : msg.text;
  const html = dealerDataOperatorMessageEmailHtml({
    text: msg.text,
    lang,
    context: {
      situation: "ready",
      productKind: "audits",
      vin: VIN,
      car: CAR,
      date: undefined,
      facts: [],
      attachments: [{ filename: `PROVIN-AUDITS-${VIN}.pdf`, bytes: 2_400_000 }],
      consult: true,
      ...(opts.corrected ? { corrected: true } : {}),
      ...(opts.contractNote ? { contractNote: true } : {}),
    },
  });
  return { subject: msg.subject ?? "", text, html };
}

function reviewParts(lang: ClientReportLang) {
  const c = buildReviewAskEmail({ lang, car: CAR, vin: VIN });
  const html = reviewAskEmailHtml({ ...c, lang });
  return { subject: c.subject, text: c.text, html };
}

const out = process.env.EMAIL_RENDER_OUT;
function dump(name: string, p: { subject: string; text: string; html: string }) {
  if (!out) return;
  mkdirSync(out, { recursive: true });
  writeFileSync(path.join(out, `${name}.html`), p.html);
  writeFileSync(path.join(out, `${name}.txt`), `Subject: ${p.subject}\n\n${p.text}\n`);
}

function expectNoLatvian(label: string, p: { subject: string; text: string; html: string }) {
  for (const [part, value] of Object.entries(p)) {
    const v = stripAllowed(part === "html" ? p.html.replace(/<style[\s\S]*?<\/style>/g, "") : value);
    expect(v, `${label} ${part}: latviešu burti`).not.toMatch(LV_DIACRITICS);
    expect(v, `${label} ${part}: latviešu vārdi`).not.toMatch(LV_WORDS);
    expect(v, `${label} ${part}: garā domuzīme`).not.toMatch(LONG_DASH);
  }
}

describe("klienta e-pasti ne-LV valodās: nav latviešu atlieku", () => {
  for (const lang of ["en", "ru", "de"] as const) {
    it(`${lang}: atskaite gatava (B2C, konsultācija, līguma rinda)`, () => {
      const p = reportParts(lang, { contractNote: true });
      dump(`report-${lang}`, p);
      expectNoLatvian(`report-${lang}`, p);
      expect(p.html).toContain(`lang="${lang}"`);
      expect(p.html).toContain(VIN);
      expect(p.html).toContain(`href="https://www.provin.lv/${lang}"`);
      expect(p.html).not.toMatch(/provin\.lv\/lv/);
    });

    it(`${lang}: skaitļu un datumu formāts klienta valodā`, () => {
      const p = reportParts(lang);
      if (lang === "en") {
        expect(p.html).toContain("2.3 MB");
        expect(p.html).toMatch(/\d{1,2} [A-Z][a-z]{2} \d{4}/);
        expect(p.html).not.toMatch(/\d{2}\.\d{2}\.\d{4}/);
      }
    });

    it(`${lang}: labota versija`, () => {
      const p = reportParts(lang, { corrected: true });
      dump(`report-fixed-${lang}`, p);
      expectNoLatvian(`report-fixed-${lang}`, p);
    });

    it(`${lang}: atsauksmes pieprasījums`, () => {
      const p = reviewParts(lang);
      dump(`review-${lang}`, p);
      expectNoLatvian(`review-${lang}`, p);
      expect(p.html).toContain(`lang="${lang}"`);
      expect(p.html).toContain(`href="https://www.provin.lv/${lang}"`);
      expect(p.html).not.toMatch(/provin\.lv\/lv/);
    });
  }
});
