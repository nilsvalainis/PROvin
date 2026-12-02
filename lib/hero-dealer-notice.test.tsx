/**
 * Mājas lapas hero kartīte: dīlera datu piezīme pēc VIN (Nils 02.12) - Volvo bloķē pogu un piedāvā
 * PROVIN auditu, vājas markas - mierīgs brīdinājums (poga strādā).
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("next-intl", () => ({ useLocale: () => "lv", useTranslations: () => (k: string) => k }));
vi.mock("@/i18n/navigation", () => ({ Link: () => null, useRouter: () => ({ push: () => {} }), usePathname: () => "/" }));

describe("HeroOrderCardV6 dīlera piezīme", async () => {
  const React = await import("react");
  const { renderHtml } = await import("@/lib/test-render");
  const { HeroOrderCardV6 } = await import("@/components/home/v6/HeroOrderCardV6");
  const base = {
    onSelect: () => undefined,
    picked: true,
    vin: "YV1LCA4BCG1067242",
    listingUrl: "",
    errors: {},
    globalError: null,
    loading: false,
    onVinChange: () => undefined,
    onListingUrlChange: () => undefined,
    onSubmit: () => undefined,
  };

  it("blocked: sarkans paziņojums, poga «PROVIN audits», pasūtīšanas poga atslēgta", () => {
    const html = renderHtml(
      React.createElement(HeroOrderCardV6, {
        ...base,
        activeId: "dealer",
        dealerNotice: { kind: "blocked", text: "Volvo oficiālā dīlera dati pašlaik nav pieejami.", switchLabel: "Izvēlēties PROVIN auditu" },
      }),
    );
    expect(html).toContain('data-dealer-notice="blocked"');
    expect(html).toContain("Izvēlēties PROVIN auditu");
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>/);
  });

  it("weak: mierīgs teksts, poga nav atslēgta; citā paketē piezīmi nerāda", () => {
    const weak = { kind: "weak" as const, text: "Šim auto oficiālā dīlera dati var būt nepilnīgi." };
    const html = renderHtml(React.createElement(HeroOrderCardV6, { ...base, activeId: "dealer", dealerNotice: weak }));
    expect(html).toContain('data-dealer-notice="weak"');
    expect(html).not.toMatch(/disabled=""/);
    const audits = renderHtml(React.createElement(HeroOrderCardV6, { ...base, activeId: "audits", dealerNotice: weak }));
    expect(audits).not.toContain("data-dealer-notice");
  });

  it("hint (zināšanu bāze, aiz karoga): tā pati vieta un stils kā weak, poga strādā", () => {
    const hint = { kind: "hint" as const, text: "Šim ražotājam dīlera ieraksti parasti pieejami auto no 2017. gada." };
    const html = renderHtml(React.createElement(HeroOrderCardV6, { ...base, activeId: "dealer", dealerNotice: hint }));
    expect(html).toContain('data-dealer-notice="hint"');
    expect(html).toContain("no 2017. gada");
    expect(html).not.toMatch(/disabled=""/);
  });
});
