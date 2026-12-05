import { describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, className }: { href: string; children: ReactNode; className?: string }) => (
    <a href={href} className={className}>
      {children}
    </a>
  ),
}));
import { NextIntlClientProvider } from "next-intl";
import {
  BlackFridayBannerSlot,
  BlackFridayProvider,
  PromoOmnibusLine,
  PromoPrice,
} from "@/components/promo/BlackFridayPromo";
import { renderHtml as renderHtmlRaw, renderText as renderTextRaw } from "@/lib/test-render";

const renderHtml = (el: Parameters<typeof renderHtmlRaw>[0]) => renderHtmlRaw(el).replace(/\u00a0/g, " ");

const renderText = (el: Parameters<typeof renderTextRaw>[0]) => renderTextRaw(el).replace(/\u00a0/g, " ");

const IN = Date.parse("2026-11-28T10:00:00Z");
/** Pēc visām akcijām (BF beidzās 01.12, 19,99 akcija - 31.12). */
const AFTER = Date.parse("2027-01-02T10:00:00Z");

function wrap(locale: string, enabled: boolean, nowMs: number | null, el: ReactNode) {
  return (
    <NextIntlClientProvider locale={locale} messages={{}}>
      <BlackFridayProvider enabled={enabled} initialNowMs={nowMs}>
        {el}
      </BlackFridayProvider>
    </NextIntlClientProvider>
  );
}

const ui = (
  <>
    <BlackFridayBannerSlot />
    <PromoPrice planId="dealer" regularLabel="REGULAR" />
    <PromoOmnibusLine planId="dealer" />
    <PromoPrice planId="premium" regularLabel="99,99 €" />
  </>
);

describe("Black Friday publiskās cenas", () => {
  const cases: Array<[string, string, string, string]> = [
    ["lv", "24,99 €", "17,49 €", "Iepriekšējā cena: 24,99 €"],
    ["en", "€24.99", "€17.49", "Previous price: €24.99"],
    ["de", "24,99 €", "17,49 €", "Vorheriger Preis: 24,99 €"],
    ["ru", "24,99 €", "17,49 €", "Предыдущая цена: 24,99 €"],
  ];

  for (const [locale, oldPrice, newPrice, omnibus] of cases) {
    it(`${locale}: pārsvītrotā vecā cena, jaunā cena, -30 %, Omnibus rinda un josla`, () => {
      const html = renderHtml(wrap(locale, true, IN, ui));
      const text = renderText(wrap(locale, true, IN, ui));
      expect(html).toContain(`<s`);
      expect(html).toMatch(new RegExp(`<s[^>]*>${oldPrice.replace(/[.€]/g, "\\$&")}</s>`));
      expect(text).toContain(newPrice);
      expect(text).toContain("-30 %");
      expect(text).toContain(omnibus);
      expect(html).toContain("data-promo-banner");
      expect(text).not.toContain("REGULAR");
      /** AUDITS paliek bez akcijas. */
      expect(text).toContain("99,99 €");
    });
  }

  it("slēdzis izslēgts: parastā cena, nav Omnibus rindas, nav joslas", () => {
    const text = renderText(wrap("lv", false, IN, ui));
    expect(text).toContain("REGULAR");
    expect(text).not.toContain("Iepriekšējā cena");
    expect(renderHtml(wrap("lv", false, IN, ui))).not.toContain("data-promo-banner");
  });

  it("pēc beigām: parastā cena", () => {
    const text = renderText(wrap("lv", true, AFTER, ui));
    expect(text).toContain("REGULAR");
    expect(text).not.toContain("17,49");
  });

  it("bez initialNowMs: nav akcijas (tukšs sākuma stāvoklis)", () => {
    const text = renderText(wrap("lv", true, null, ui));
    expect(text).toContain("REGULAR");
    expect(text).not.toContain("Iepriekšējā cena");
  });

  it("ar initialNowMs (layout SSR): akcija pirmajā rāmī bez gaidīšanas", () => {
    const text = renderText(wrap("lv", true, IN, ui));
    expect(text).toContain("17,49 €");
    expect(text).toContain("Iepriekšējā cena");
  });

  it("19,99 akcija: pārsvītrots 24,99 €, 19,99 €, -20 %, bez Omnibus rindas, bez BF joslas", () => {
    const D = Date.parse("2026-12-02T08:00:00Z");
    const html = renderHtml(wrap("lv", true, D, ui));
    const text = renderText(wrap("lv", true, D, ui));
    expect(html).toMatch(/<s[^>]*>24,99 €<\/s>/);
    expect(text).toContain("19,99 €");
    expect(text).toContain("-20 %");
    expect(text).not.toContain("Zemākā cena pēdējās 30 dienās");
    expect(html).toContain('data-promo="dealer1999"');
    expect(html).not.toContain("data-promo-banner");
    expect(text).not.toContain("Black Friday");
  });
});
