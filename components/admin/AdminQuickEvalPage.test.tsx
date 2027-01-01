import { createElement } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }), usePathname: () => "/admin/atras-vertesanas/p", useSearchParams: () => new URLSearchParams() }));

import { AdminQuickEvalPage, type QuickEvalPageProps } from "@/components/admin/AdminQuickEvalPage";
import { buildListingPeekLibrary } from "@/lib/listing-peek-library";
import { emptySignalsState } from "@/lib/quick-eval-summary";
import { renderHtml } from "@/lib/test-render";

const at = "2026-12-31T10:00:00Z";
const pt = (date: string, km: number, country: string) => ({ t: Date.parse(date), km, kind: "inspection" as const, source: "apskate", date, country });
const points = [pt("2022-03-22", 118_900, "DK"), pt("2022-11-20", 94_100, "EE")];
const base = {
  now: Date.parse("2027-01-01T12:00:00Z"),
  car: { title: "VW Passat", year: "2018", vin: "WVWZZZ3CZJE123456", plate: "AB1234" },
  peek: { id: "p", email: "klients@example.test", phone: "", listingUrl: "https://example.test/a", createdAt: at, status: "in_progress", closedReason: null, sent: null },
  state: "ready",
  sourcesPending: false,
  steps: { done: 5, total: 8 },
  csddFailed: false,
  noBasis: false,
  commentPending: false,
  cards: [{ key: "csdd", kind: "csdd", tone: "ok", title: "CSDD reģistrs", right: "31.12.", lines: [{ k: "Krāsa", v: "Melna" }] }],
  points,
  hasInspections: true,
  drops: [{ from: points[0], to: points[1], km: 24_800 }],
  ltab: { claims: null, events: [] },
  countries: [],
  autoSignals: [],
  signalsState: emptySignalsState(),
  draft: { text: "Apskatē pārbaudi bremzes.", source: "ai", at },
  offer: "audits",
  offers: [{ id: "audits", title: "AUDITS", price: "99,99 €", reasons: [] }, { id: "none", title: "Bez piedāvājuma", price: "", reasons: [] }],
  library: buildListingPeekLibrary(null),
  smtpOk: true,
  remindable: false,
  nav: { prev: null, next: null, nextWaitingId: null },
  bought: null,
  more: {
    peekId: "p", vin: "WVWZZZ3CZJE123456", scanVin: "", sources: { data: [], empty: [] }, scanned: true, ltabMark: null, ccVin: null, checkcar: null, hasCheckcar: false, ident: [], csddFacts: [], engineCode: "",
    problems: null, client: { email: "klients@example.test", phone: "", createdAt: at, heardAbout: "", listingUrl: "", previousListingUrls: [] }, photos: [], auto: null, autoLabel: "Gatava", canRetryAuto: false, forecast: null, exports: [], log: [],
    candidates: Promise.resolve([]), vinHistory: Promise.resolve([]),
  },
  scan: { rows: [], csdd: null, csddNotLv: false, title: "", year: "", at },
} as unknown as QuickEvalPageProps;
const html = (x: Partial<QuickEvalPageProps> = {}) => renderHtml(createElement(AdminQuickEvalPage, { ...base, ...x }));
const button = (h: string, name: string) => h.match(new RegExp(`<button(?:(?!<button)[\\s\\S])*?>(?:<span[^>]*></span>)?${name}</button>`))?.[0] ?? "";
const off = (b: string) => / disabled=""/.test(b);

describe("ātrā vērtējuma lapa (makets v5)", () => {
  it("gatavs: teksts redzams, «Sūtīt» un «Ģenerēt no jauna» darbojas, kritums tabulā", () => {
    const h = html();
    expect(h).toContain("Apskatē pārbaudi bremzes.");
    expect(button(h, "Sūtīt")).not.toBe("");
    expect(off(button(h, "Sūtīt"))).toBe(false);
    expect(off(button(h, "Ģenerēt no jauna"))).toBe(false);
    expect(h).toMatch(/data-qe-drop[\s\S]*-24 800[\s\S]*94 100 km/);
  });

  it("brīdinājumi nebloķē «Sūtīt»: trūkst CSDD, bet teksts jau ir", () => {
    const h = html({ csddFailed: true, draft: { text: "Nobraukums 98 400 km, zvaniet 24 h laikā.", source: "manual", at } });
    expect(h).toContain("Trūkst CSDD datu");
    expect(h).toContain("Tekstā:");
    expect(off(button(h, "Sūtīt"))).toBe(false);
  });

  it("CSDD neizdevās: teksts no pārējā tāpat ir, brīdinājums un «Atjaunot avotu ielasi» blakus", () => {
    const h = html({ csddFailed: true, draft: null });
    expect(h).toContain("<textarea");
    expect(h).toContain("No signāliem");
    expect(h).toContain("Trūkst CSDD datu");
    expect(h).toContain("Atjaunot avotu ielasi");
    expect(off(button(h, "Ģenerēt"))).toBe(false);
    expect(off(button(h, "Sūtīt"))).toBe(false);
  });

  it("nav ne avotu, ne modeļa: skaidrs stāvoklis ar pogām", () => {
    const h = html({ noBasis: true, csddFailed: true, draft: null, points: [], drops: [] });
    expect(h).toContain("Komentāram nav datu");
    expect(h).toContain("Atjaunot avotu ielasi");
    expect(button(h, "Rakstīt pašam")).not.toBe("");
    expect(h).not.toContain("<textarea");
  });

  it("grafiks tikai no diviem rādījumiem; viens paliek tabulā", () => {
    expect(html()).toContain("Nobraukuma grafiks");
    const h = html({ points: points.slice(0, 1), drops: [] });
    expect(h).not.toContain("Nobraukuma grafiks");
    expect(h).toContain("118 900 km");
  });

  it("ielasa: soļi lauka vietā, teikumi un «Rakstīt pašam» pieejami", () => {
    const h = html({ state: "loading", draft: null, points: [], drops: [] });
    expect(h).toMatch(/Ielasa avotus · (<!-- -->)?5/);
    expect(button(h, "Rakstīt pašam")).not.toBe("");
    expect(off(button(h, "Bojājumi"))).toBe(false);
    expect(h).not.toContain("Neatbild");
  });
});
