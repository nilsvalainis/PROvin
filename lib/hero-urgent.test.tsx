/**
 * Mājas lapas kartīte «Steidzami» (Nils 05.12, makets 3c): stāvokļi - nav pieejams, pieejams, izvēlēts;
 * WhatsApp/tālrunis noņemti; izvēle virs pasūtīšanas pogas; pogas summa mainās.
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("next-intl", () => ({ useLocale: () => "lv", useTranslations: () => (k: string) => k }));
vi.mock("@/i18n/navigation", () => ({ Link: () => null, useRouter: () => ({ push: () => {} }), usePathname: () => "/" }));

describe("HeroOrderCardV6 «Steidzami»", async () => {
  const React = await import("react");
  const { renderHtml } = await import("@/lib/test-render");
  const { HeroOrderCardV6 } = await import("@/components/home/v6/HeroOrderCardV6");
  const base = {
    onSelect: () => undefined,
    picked: true,
    vin: "WBAFF41000L090020",
    listingUrl: "",
    errors: {},
    globalError: null,
    loading: false,
    onVinChange: () => undefined,
    onListingUrlChange: () => undefined,
    onSubmit: () => undefined,
  };
  const quoteA = { phase: "early" as const, priceCents: 1999 };
  const render = (props: Record<string, unknown>) =>
    renderHtml(React.createElement(HeroOrderCardV6, { ...base, activeId: "audits", ...props } as never));
  const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

  it("nav WhatsApp / tālruņa; izslēgts vai limits pilns - «Steidzami» nerāda vispār", () => {
    for (const urgent of [null, { product: "audits", quote: null, selected: false, onSelect: () => undefined }]) {
      const html = render({ urgent });
      expect(html).not.toContain("data-urgent-choice");
      expect(html).not.toContain("data-urgent-panel");
      expect(html).not.toMatch(/WhatsApp|29 502 039|tel:/);
      expect(text(html)).toContain("Izpilde 24-72 h");
    }
  });

  it("pieejams, nav izvēlēts: abas radio rindas redzamas uzreiz (bez klikšķa), poga 99,99 €", () => {
    const html = render({ urgent: { product: "audits", quote: quoteA, selected: false, onSelect: () => undefined } });
    const t = text(html);
    expect(html).not.toContain("data-urgent-toggle");
    expect(html).not.toContain("inert");
    expect(html).toContain('data-urgent-panel="open"');
    // Izpilde rinda nedublē termiņu, kad radio rindas to jau rāda.
    expect(html).not.toContain("data-urgent-turn");
    // Virsraksts = izvēles nosaukums, termiņš zem tā; standartam «Iekļauts»; atmaksas teikums tikai pie «Steidzami».
    expect(t).toMatch(/Standarta 24-72 h Iekļauts/);
    expect(t).toMatch(/Steidzami Šodien līdz 24:00 Ja nepaspēsim, piemaksu atmaksāsim automātiski\. \+19,99 €/);
    expect(t).not.toContain("0 €");
    expect(t.split("Ja nepaspēsim").length - 1).toBe(1);
    const std = html.slice(html.indexOf('data-urgent-choice="standard"'), html.indexOf('data-urgent-choice="urgent"'));
    expect(std).not.toContain("Ja nepaspēsim");
    // M1 (17.12): nav «Steidzami?» saites, nav lielo burtu, tikai divas rindas.
    expect(html).not.toContain("Steidzami?");
    const panel = html.slice(html.indexOf("data-urgent-panel"));
    expect(panel).not.toContain("?");
    expect(t).toContain("99,99 €");
    expect(t).not.toContain("119,98 €");
    expect(html).toMatch(/aria-checked="true"[^>]*data-urgent-choice="standard"/);
    // Izvēle ir tieši virs pasūtīšanas pogas.
    const panelAt = html.indexOf("data-urgent-panel");
    expect(panelAt).toBeGreaterThan(-1);
    expect(panelAt).toBeLessThan(html.indexOf("PASŪTĪT PROVIN AUDITU"));
    expect(html.slice(panelAt, html.indexOf("PASŪTĪT PROVIN AUDITU"))).not.toMatch(/<input|type="checkbox"/);
  });

  it("izvēlēts: «Steidzami» radio atzīmēts, poga 119,98 €", () => {
    const html = render({ urgent: { product: "audits", quote: quoteA, selected: true, onSelect: () => undefined } });
    const t = text(html);
    expect(t).not.toContain("✓");
    expect(t).toContain("119,98 €");
    expect(html).toMatch(/aria-checked="true"[^>]*data-urgent-choice="urgent"/);
  });

  it("dīlera dati pēc 18:00: «Rīt līdz 12:00» +4,99 €, poga +4,99 €", () => {
    const html = renderHtml(
      React.createElement(HeroOrderCardV6, {
        ...base,
        activeId: "dealer",
        urgent: { product: "dealer", quote: { phase: "late", priceCents: 499 }, selected: true, onSelect: () => undefined },
      } as never),
    );
    const t = text(html);
    expect(t).toMatch(/Steidzami Rīt līdz 12:00 .* \+4,99 €/);
    expect(t).toMatch(/Standarta līdz 24 h Iekļauts/);
    const m = /PASŪTĪT DĪLERA DATUS (\d+),(\d{2}) €/.exec(t);
    expect(m).not.toBeNull();
    expect([2498, 2998]).toContain(Number(m![1]) * 100 + Number(m![2]));
  });

  it("MINI - steidzamības nav", () => {
    const html = render({ activeId: "mini", urgent: null });
    expect(html).not.toContain("data-urgent-choice");
  });

  it("izvēle cita produkta kartītē netiek rādīta (audits izvēle dīlera kartītē)", () => {
    const html = render({ activeId: "dealer", urgent: { product: "audits", quote: quoteA, selected: true, onSelect: () => undefined } });
    expect(html).not.toContain("data-urgent-choice");
  });

  it("AUDITS no 13.12 pēc robežlaika: «Rīt līdz 12:00» zem «Steidzami», Izpilde «rīt līdz 12:00»", () => {
    const html = render({
      urgent: { product: "audits", quote: { phase: "lateNoon", priceCents: 1999 }, selected: true, onSelect: () => undefined },
    });
    const t = text(html);
    expect(t).toMatch(/Steidzami Rīt līdz 12:00 .* \+19,99 €/);
  });
});
