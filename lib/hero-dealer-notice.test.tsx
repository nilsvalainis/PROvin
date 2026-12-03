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
  it("1. risinājums «Vienādas rindas» (Nils 03.12): dīlera saturs tikai pēc izvēles, zem kartītēm", () => {
    const html = renderHtml(React.createElement(HeroOrderCardV6, { ...base, activeId: "dealer" }));
    const rows = html.match(/data-row="r1"/g) ?? [];
    expect(rows).toHaveLength(2);
    const dealerRowStart = html.indexOf('data-id="dealer"');
    const dealerRow = html.slice(dealerRowStart, html.indexOf("</button>", dealerRowStart));
    expect(dealerRow).toContain("100% atmaksa, ja datu nav");
    expect(dealerRow).toContain("Jaunums");
    expect(dealerRow).not.toContain("Servisa apmeklējumi");
    expect(dealerRow).not.toMatch(/-\s?20\s?%/);
    const det = html.slice(html.indexOf("data-dealer-details"));
    expect(det).toContain("Servisa apmeklējumi ar nobraukumu");
    expect(det).toContain("Reģistrētās eļļas maiņas, remonti, atsaukumi");
    expect(html.indexOf("data-dealer-details")).toBeGreaterThan(html.lastIndexOf("</button>", html.indexOf("data-dealer-details")));
    expect(det.slice(0, det.indexOf("</div>"))).not.toMatch(/AutoDNA|CarVertical|CARFAX|24 h/);

    const audits = renderHtml(React.createElement(HeroOrderCardV6, { ...base, activeId: "audits" }));
    expect(audits).not.toContain("data-dealer-details");
    expect(audits).toContain("Populārākais");
    expect(audits).toContain("Visi avoti, analīze un konsultācija");
  });
});
