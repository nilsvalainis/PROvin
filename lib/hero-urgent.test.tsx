/**
 * Mājas lapas kartīte «Steidzami» (Nils 30.12, makets v7): nav pieejams, pieejams, izvēlēts; pogā kopsumma.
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
  // 14:10 Rīgā.
  const NOW = Date.parse("2026-12-05T12:10:00Z");
  const quoteA = { priceCents: 1999, deadlineIso: "2026-12-05T22:00:00.000Z" };
  const quoteD = { priceCents: 349, deadlineIso: "2026-12-05T18:10:00.000Z" };
  const opt = (product: string, quote: unknown, selected = false) => ({ product, quote, nowMs: NOW, selected, onSelect: () => undefined });
  const render = (props: Record<string, unknown>) =>
    renderHtml(React.createElement(HeroOrderCardV6, { ...base, activeId: "audits", ...props } as never));
  const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  const checkbox = (html: string) => /<input[^>]*name="urgent"[^>]*>/.exec(html)?.[0] ?? "";

  it("nav pieejams (izslēgts, limits, nakts) - paliek tikai parastais termiņš", () => {
    for (const urgent of [null, opt("audits", null)]) {
      const html = render({ urgent });
      expect(checkbox(html)).toBe("");
      expect(text(html)).toContain("Saņemsi 24-72 stundu laikā");
      expect(html).not.toMatch(/Steidzami|WhatsApp|tel:/);
    }
    const night = render({ activeId: "dealer", urgent: opt("dealer", null) });
    expect(checkbox(night)).toBe("");
    expect(text(night)).toContain("Saņemsi 36 stundu laikā");
  });

  it("audits: nav izvēlēts pats no sevis; cena, termiņš; skaidrojums paslēpts zem «i»", () => {
    const html = render({ urgent: opt("audits", quoteA) });
    const t = text(html);
    expect(checkbox(html)).toMatch(/type="checkbox"/);
    expect(checkbox(html)).not.toMatch(/\schecked/);
    expect(t).toContain("+19,99 €");
    expect(t).toContain("Saņemsi šodien līdz 24:00");
    expect(t).toContain("99,99 €");
    expect(t).not.toContain("119,98 €");
    expect(html).toMatch(/aria-label="Vairāk par steidzamu pasūtījumu"[^>]*aria-expanded="false"/);
    expect(html).toMatch(/<p[^>]*hidden=""[^>]*>Ja nepaspēsim, piemaksu atgriezīsim kontā automātiski\.<\/p>/);
  });

  it("izvēlēts: pogā kopsumma", () => {
    const html = render({ urgent: opt("audits", quoteA, true) });
    expect(checkbox(html)).toMatch(/\schecked/);
    expect(text(html)).toContain("119,98 €");
  });

  it("dīlera dati: +3,49 €, 6 h termiņš, piekrišana un divas īpašību rindas paliek", () => {
    const html = render({
      activeId: "dealer",
      urgent: opt("dealer", quoteD, true),
      dealerConsent: { checked: false, text: "Saprotu un piekrītu", onChange: () => undefined },
    });
    const t = text(html);
    expect(t).toContain("+3,49 €");
    expect(t).toContain("Saņemsi šodien līdz 20:10");
    expect(t).toMatch(/PASŪTĪT DĪLERA DATUS (28|23),48 €/);
    expect(t).toContain("Saprotu un piekrītu");
    expect(html).toContain("data-dealer-details");
  });

  it("bloķēta marka: «Steidzami» nepiedāvā, pogas cena bez piemaksas", () => {
    const html = render({
      activeId: "dealer",
      urgent: opt("dealer", quoteD, true),
      dealerNotice: { kind: "blocked", text: "Volvo datu nav", switchLabel: "Pāriet uz auditu" },
    });
    expect(checkbox(html)).toBe("");
    expect(text(html)).not.toMatch(/(28|23),48 €/);
  });

  it("MINI un cita produkta izvēle - steidzamības nav", () => {
    expect(checkbox(render({ activeId: "mini", urgent: null }))).toBe("");
    expect(checkbox(render({ activeId: "dealer", urgent: opt("audits", quoteA, true) }))).toBe("");
  });
});

describe("kartītes termiņš seko servera pulkstenim", async () => {
  const { parseUrgentServerState, urgentClientAvailability } = await import("@/hooks/useUrgentAvailability");
  const server = (iso: string, open = { audits: true, dealer: true }) => ({ nowMs: Date.parse(iso), cutoff: "18:00", open });

  it("atvērta lapa pārkāpj 18:00 un 22:00 bez pārlādes; klienta pulksteņa kļūda netraucē", () => {
    const client = Date.parse("2026-12-05T03:00:00Z"); // ierīces pulkstenis nepareizs
    const st = parseUrgentServerState(server("2026-12-05T15:59:00Z"), client)!;
    expect(urgentClientAvailability(st, client).audits?.deadlineIso).toBe("2026-12-05T22:00:00.000Z");
    expect(urgentClientAvailability(st, client + 60_000).audits?.deadlineIso).toBe("2026-12-06T16:00:00.000Z");
    expect(urgentClientAvailability(st, client + 4 * 3600_000).dealer).not.toBeNull();
    expect(urgentClientAvailability(st, client + 4 * 3600_000 + 60_000).dealer).toBeNull();
  });
  it("aizvērts serverī - nerāda; nepilnīga atbilde - null", () => {
    const st = parseUrgentServerState(server("2026-12-05T10:00:00Z", { audits: false, dealer: true }), 0)!;
    expect(urgentClientAvailability(st, 0).audits).toBeNull();
    expect(parseUrgentServerState({ error: "x" }, 0)).toBeNull();
  });
});
