import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { b2bDealerTurnaround } from "@/lib/b2b-dealer-turnaround";
import { getTp5MobileService } from "@/lib/test-pricing-5-mobile";
import { getUrgentCopy } from "@/lib/urgent-order-copy";

const LOCALES = ["lv", "en", "ru", "de"] as const;

function load(locale: string, file: string): Record<string, unknown> {
  return JSON.parse(readFileSync(join(process.cwd(), `messages/${locale}/${file}.json`), "utf8")) as Record<string, unknown>;
}

type FaqItem = { id: string; a: string };

describe("dīlera datu termiņš 36 h (Nila lēmums 30.12), AUDITS paliek 24-72 h", () => {
  for (const locale of LOCALES) {
    it(`${locale}: BUJ dīlera datu atbildē nav 24-72, ir 36 h`, () => {
      const items = (load(locale, "faq").Faq as { items: FaqItem[] }).items;
      const dealer = items.find((i) => i.id === "dealer-data");
      expect(dealer).toBeDefined();
      expect(dealer!.a).not.toMatch(/24\s?-\s?72/);
      expect(dealer!.a).not.toMatch(/24\s?(h|stund|hours|Stunden|час)/);
      expect(dealer!.a).toMatch(/36\s?(h|stund|hours|Stunden|час)/);
    });

    it(`${locale}: BUJ «cik ilgi jāgaida» un VIN pārbaudes teksts sadala AUDITS 24-72 h un dīlera datus 36 h`, () => {
      const items = (load(locale, "faq").Faq as { items: FaqItem[] }).items;
      const delivery = items.find((i) => i.id === "delivery-time")!.a;
      const how = (load(locale, "vinCheck").VinCheck as Record<string, string>).howBody;
      for (const text of [delivery, how]) {
        expect(text).toMatch(/24\s?-\s?72/);
        expect(text).toMatch(/\b36\s?(h|stund|hours|Stunden|час)/);
        expect(text).toMatch(/AUDIT/);
      }
    });

    it(`${locale}: «Steidzami» kartes standarta termiņš dīleram nav 24-72`, () => {
      const c = getUrgentCopy(locale);
      expect(c.standard.dealer).not.toMatch(/72/);
      expect(c.standard.dealer).toMatch(/36/);
      expect(c.standard.audits).toMatch(/24-72/);
    });
  }

  it("B2B partneru kartītē paliek 24 h, mājas lapā 36 h", () => {
    for (const locale of LOCALES) {
      expect(b2bDealerTurnaround(locale)).toMatch(/\b24\s?(h|ч)$/);
      expect(getTp5MobileService("dealer", locale).turnaround).toMatch(/\b36\s?(h|ч)$/);
    }
  });
});
