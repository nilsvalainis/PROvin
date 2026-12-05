/**
 * Renderētām galvenajām publiskajām komponentēm: lomas un nosaukumi (bez axe).
 */
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { renderHtml } from "@/lib/test-render";

vi.mock("next-intl", () => ({
  useLocale: () => "lv",
  useTranslations: () => (key: string) => key,
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
  useRouter: () => ({ push: () => {} }),
  usePathname: () => "/",
}));
vi.mock("lenis/react", () => ({ useLenis: () => null }));

describe("a11y render: hero pasūtījuma karte", () => {
  it("poga ar tikai ikonu ievades laukā: ievadei ir id un kļūdas saite atļauta", async () => {
    const React = await import("react");
    const { CheckoutFields } = await import("@/components/test-pricing-5/Tp5MobilePricingCard");
    const copy = {
      vinPlaceholder: "VIN",
      vinAria: "VIN numurs",
      listingPlaceholder: "Saite",
      listingAria: "Sludinājuma saite",
    } as never;
    const html = renderHtml(
      <CheckoutFields
        vin="TESTVIN123456789"
        listingUrl=""
        errors={{}}
        uiCopy={copy}
        onVinChange={() => {}}
        onListingUrlChange={() => {}}
      />,
    );
    expect(html).toMatch(/aria-label="VIN numurs"|id="/);
    expect(html).not.toMatch(/<button[^>]*>\s*<\/button>/);
  });
});

describe("a11y render: LocaleHtmlLang", () => {
  it("komponente atjaunina html lang no locale", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync("components/LocaleHtmlLang.tsx", "utf8");
    expect(src).toContain("document.documentElement.lang = locale");
  });
});