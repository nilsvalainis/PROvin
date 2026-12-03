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

  it("hint + piekrišana (v4 kartīte): rinda zem VIN, pirms piekrišanas ķekša; abi redzami", () => {
    const hint = { kind: "hint" as const, text: "Šim ražotājam dīlera ieraksti parasti pieejami auto no 2017. gada." };
    const html = renderHtml(
      React.createElement(HeroOrderCardV6, {
        ...base,
        activeId: "dealer",
        dealerNotice: hint,
        dealerConsent: { checked: false, text: "Piekrītu", onChange: () => undefined },
      }),
    );
    const vinAt = html.indexOf('name="vin"');
    const hintAt = html.indexOf('data-dealer-notice="hint"');
    const consentAt = html.indexOf('type="checkbox"');
    expect(vinAt).toBeGreaterThan(-1);
    expect(hintAt).toBeGreaterThan(vinAt);
    expect(consentAt).toBeGreaterThan(hintAt);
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

  it("neatzīmēts ķeksis -> poga klikšķināma (nedaudz vājāka), bez kļūdas; atzīmēts -> pilnā krāsā", () => {
    const off = renderHtml(React.createElement(HeroOrderCardV6, { ...base, activeId: "dealer", dealerConsent: consent(false) }));
    expect(off).toContain("data-dealer-consent");
    expect(off).toContain("Saprotu: dīlera dati");
    expect(off).not.toMatch(/disabled=""/);
    expect(off).toMatch(/<button[^>]*class="[^"]*ctaSoft/);
    expect(off).not.toContain("data-consent-error-line");
    expect(off).not.toContain("aria-invalid");
    const on = renderHtml(React.createElement(HeroOrderCardV6, { ...base, activeId: "dealer", dealerConsent: consent(true) }));
    expect(on).toMatch(/checked=""/);
    expect(on).not.toMatch(/disabled=""/);
    expect(on).not.toMatch(/<button[^>]*class="[^"]*ctaSoft/);
  });

  it("klikšķis bez ķekša (errorTick>0): sarkans rāmis, aria-invalid, kļūdas rinda ar role=alert", () => {
    const html = renderHtml(
      React.createElement(HeroOrderCardV6, { ...base, activeId: "dealer", dealerConsent: { ...consent(false), errorTick: 1 } }),
    );
    expect(html).toContain('data-consent-error="1"');
    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain('role="alert"');
    expect(html).toContain("Apstipriniet nosacījumus");
    expect(html).not.toContain("ķeksi");
    // Kļūdas rinda - tikai teksts, bez ikonas (GOV.UK, Nils 03.12).
    const errLine = /<p[^>]*data-consent-error-line[^>]*>[\s\S]*?<\/p>/.exec(html)?.[0] ?? "";
    expect(errLine).toMatch(/>Apstipriniet nosacījumus<\/p>$/);
    expect(errLine).not.toMatch(/<svg|<img|#ef4444/);
    const errId = /<p id="([^"]+)" role="alert"/.exec(html)?.[1];
    expect(errId).toBeTruthy();
    expect(html).toContain(`aria-describedby="${errId}"`);
    // Atzīmējot - kļūda pazūd uzreiz (arī ja tick vēl nav nonullēts).
    const fixed = renderHtml(
      React.createElement(HeroOrderCardV6, { ...base, activeId: "dealer", dealerConsent: { ...consent(true), errorTick: 1 } }),
    );
    expect(fixed).not.toContain("data-consent-error");
    expect(fixed).not.toContain('role="alert"');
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
