import fs from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const sent = vi.hoisted(() => [] as { subject: string; text: string; html: string }[]);
vi.mock("nodemailer", () => ({
  default: { createTransport: () => ({ sendMail: async (m: { subject: string; text: string; html: string }) => void sent.push(m) }) },
}));

import { sendDealerDataOperatorEmail, sendReportReadyEmail, trySendDealerDataRefundEmail } from "@/lib/email/send-transactional";
import { buildReviewAskEmail } from "@/lib/review-ask";

const LANGS = ["lv", "en", "ru", "de"] as const;
const AUTO = /nosūtīts automātiski|sent automatically|отправлено автоматически|automatisch gesendet/;
const VIN = "WBAZZZTEST1234567"; // izdomāts
const pdf = { filename: "a.pdf", content: Buffer.from("%PDF-"), contentType: "application/pdf" };

const read = (lang: string, file: string) =>
  JSON.parse(fs.readFileSync(path.join(process.cwd(), "messages", lang, `${file}.json`), "utf8"));

beforeEach(() => {
  sent.length = 0;
  vi.stubEnv("SMTP_USER", "tests@example.test");
  vi.stubEnv("SMTP_PASS", "izdomats");
});

describe("operatora sūtīts e-pasts nav «nosūtīts automātiski»", () => {
  it.each(LANGS)("%s: atskaites e-pasts ar operatora tekstu", async (lang) => {
    const base = { to: "klients@example.test", carVin: VIN, attachments: [pdf], lang };
    const custom = { subject: "Temats", text: "Labdien!\n\nTeksts.\n\nAr cieņu,\nPROVIN.LV" };
    await sendReportReadyEmail({ ...base, custom, audit: { discreet: false, corrected: false, consult: true } });
    await sendDealerDataOperatorEmail({ to: base.to, ...custom, lang, humanSent: true, context: { situation: "ready", productKind: "dealer", vin: VIN } });
    expect(sent).toHaveLength(2);
    for (const m of sent) expect(m.html).not.toMatch(AUTO);
    expect(sent[0]!.html).toContain(VIN);
  });

  it("automātiskajam atmaksas e-pastam rinda paliek", async () => {
    expect(await trySendDealerDataRefundEmail({ to: "klients@example.test", vin: VIN, amountEur: "24,99 €", lang: "en" })).toBe(true);
    expect(sent[0]!.html).toMatch(AUTO);
  });
});

describe("klienta teksti", () => {
  it("atsauksmes lūgums: «Nesen», nevis «pirms dažām dienām» (sūta jau nākamajā darba dienā)", () => {
    const start = { lv: "Nesen nosūtījām", en: "We recently sent", ru: "Недавно мы отправили", de: "Kürzlich haben wir" } as const;
    for (const lang of LANGS) {
      const m = buildReviewAskEmail({ lang, car: "BMW X5", vin: VIN });
      expect(m.body.startsWith(start[lang])).toBe(true);
      expect(m.text).not.toMatch(/dažām dienām|few days ago|Несколько дней|einigen Tagen/);
    }
  });

  it("kājene, cenas un koplietošanas apraksts sola ieteikumus, nevis slēdzienu - 4 valodās", () => {
    const verdict = /slēdzien|verdikt|conclusion|verdict|вывод|заключение|Fazit|Urteil|Expertenbewertung/i;
    const advice = { lv: /ieteikum/i, en: /recommendation/i, ru: /рекомендаци/i, de: /Empfehlung/i } as const;
    for (const lang of LANGS) {
      const footer = read(lang, "footer").Footer.body as string;
      const price = read(lang, "pricing").Pricing.grid[3].body as string;
      for (const s of [footer, price]) {
        expect(s).toMatch(advice[lang]);
        expect(s).not.toMatch(verdict);
      }
      expect(read(lang, "meta").Meta.ogDescription).not.toMatch(verdict);
    }
  });
});
