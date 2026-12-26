import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { getUrgentCopy } from "@/lib/urgent-order-copy";

const LOCALES = ["lv", "en", "ru", "de"] as const;

function load(locale: string, file: string): Record<string, unknown> {
  return JSON.parse(readFileSync(join(process.cwd(), `messages/${locale}/${file}.json`), "utf8")) as Record<string, unknown>;
}

type FaqItem = { id: string; a: string };

describe("dīlera datu termiņš 24 h (Nila lēmums 25.12), AUDITS paliek 24-72 h", () => {
  for (const locale of LOCALES) {
    it(`${locale}: BUJ dīlera datu atbildē nav 24-72, ir 24 h`, () => {
      const items = (load(locale, "faq").Faq as { items: FaqItem[] }).items;
      const dealer = items.find((i) => i.id === "dealer-data");
      expect(dealer).toBeDefined();
      expect(dealer!.a).not.toMatch(/24\s?-\s?72/);
      expect(dealer!.a).toMatch(/24\s?(h|stund|hours|Stunden|час)/);
    });

    it(`${locale}: BUJ «cik ilgi jāgaida» un VIN pārbaudes teksts sadala AUDITS 24-72 h un dīlera datus 24 h`, () => {
      const items = (load(locale, "faq").Faq as { items: FaqItem[] }).items;
      const delivery = items.find((i) => i.id === "delivery-time")!.a;
      const how = (load(locale, "vinCheck").VinCheck as Record<string, string>).howBody;
      for (const text of [delivery, how]) {
        expect(text).toMatch(/24\s?-\s?72/);
        expect(text).toMatch(/\b24\s?(h|stund|hours|Stunden|час)/);
        expect(text).toMatch(/AUDIT/);
      }
    });

    it(`${locale}: «Steidzami» kartes standarta termiņš dīleram nav 24-72`, () => {
      const c = getUrgentCopy(locale);
      expect(c.standardTurnaround.dealer).not.toMatch(/72/);
      expect(c.standardTurnaround.dealer).toMatch(/24/);
      expect(c.standardTurnaround.audits).toMatch(/24-72/);
    });
  }
});
