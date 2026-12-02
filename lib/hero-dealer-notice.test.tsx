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

describe("HeroOrderCardV6 dīlera piekrišana (Nils 02.12, «A»)", async () => {
  const React = await import("react");
  const { renderHtml } = await import("@/lib/test-render");
  const { HeroOrderCardV6 } = await import("@/components/home/v6/HeroOrderCardV6");
  const base = {
    onSelect: () => undefined,
    picked: true,
    vin: "WAUZZZ8V2EA000000",
    listingUrl: "",
    errors: {},
    globalError: null,
    loading: false,
    onVinChange: () => undefined,
    onListingUrlChange: () => undefined,
    onSubmit: () => undefined,
  };
  const consent = (checked: boolean) => ({ checked, text: "Saprotu: dīlera dati ir tikai oficiālo servisu ieraksti.", onChange: () => undefined });

  it("neatzīmēts ķeksis -> pasūtīšanas poga atslēgta; atzīmēts -> aktīva", () => {
    const off = renderHtml(React.createElement(HeroOrderCardV6, { ...base, activeId: "dealer", dealerConsent: consent(false) }));
    expect(off).toContain("data-dealer-consent");
    expect(off).toContain("Saprotu: dīlera dati");
    expect(off).toMatch(/disabled=""/);
    const on = renderHtml(React.createElement(HeroOrderCardV6, { ...base, activeId: "dealer", dealerConsent: consent(true) }));
    expect(on).toMatch(/checked=""/);
    expect(on).not.toMatch(/disabled=""/);
  });

  it("citā paketē un bloķētai markai ķeksi nerāda", () => {
    const audits = renderHtml(React.createElement(HeroOrderCardV6, { ...base, activeId: "audits", dealerConsent: consent(false) }));
    expect(audits).not.toContain("data-dealer-consent");
    expect(audits).not.toMatch(/disabled=""/);
    const blocked = renderHtml(
      React.createElement(HeroOrderCardV6, {
        ...base,
        activeId: "dealer",
        dealerConsent: consent(false),
        dealerNotice: { kind: "blocked", text: "Volvo dati nav pieejami." },
      }),
    );
    expect(blocked).not.toContain("data-dealer-consent");
  });
  it("D1 kartīte (Nils 02.12): divas satura rindas LV, bez avotu nosaukumiem un bez «24 h»", () => {
    const html = renderHtml(React.createElement(HeroOrderCardV6, { ...base, activeId: "dealer" }));
    expect(html).toContain('data-dealer-card="d1"');
    expect(html).toContain("Servisa apmeklējumi ar nobraukumu");
    expect(html).toContain("Reģistrētās eļļas maiņas, remonti, atsaukumi");
    const card = html.slice(html.indexOf('data-dealer-card="d1"'), html.indexOf("</button>", html.indexOf('data-dealer-card="d1"')));
    expect(card).not.toMatch(/AutoDNA|CarVertical|CARFAX|24 h/);
  });
});
