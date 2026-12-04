import { describe, expect, it } from "vitest";

/** Jāsaskan ar CSS-001..CSS-042 sarakstu `docs/audits/dead-css.md`. */
export const DEAD_CSS_KNOWN_DEBT_COUNT = 42;

describe("dead CSS audit debt (docs/audits/dead-css.md)", () => {
  it.todo("CSS-001: app/[locale]/demo/page.module.css bez page.tsx (nav page.module/styles import)");
  it.todo("CSS-002: globals .home-scroll-surface bez komponentes atsauces");
  it.todo("CSS-003: globals --home-surface-t netiek lietots");
  it.todo("CSS-004: globals hero speedometer (.hero-speedo-*, hero-bg-extended)");
  it.todo("CSS-005: globals .hero-approved-* animācijas");
  it.todo("CSS-006: globals .provin-lift* hover utilītas");
  it.todo("CSS-007: globals provin-noise / wireframe-float / below-hero cloud");
  it.todo("CSS-008: globals site-section-rail navigācijas bloks");
  it.todo("CSS-009: globals order-form-hero-field modifikatori");
  it.todo("CSS-010: globals provin-home-pill-cta fab/stack modifikatori");
  it.todo("CSS-011: globals .about-provin-body* neatbilst TSX klasēm");
  it.todo("CSS-012: globals home-service-comparison / footer-scrim atliekas");
  it.todo("CSS-013: globals .lab-chrome-cta");
  it.todo("CSS-014: globals provin-whatsapp-fab v1 (fab2 aktīvs)");
  it.todo("CSS-015: globals provin-google-review* marquee (v6 aizstāj)");
  it.todo("CSS-016: @theme neizmantoti --color-* tokeni");
  it.todo("CSS-017: globals html/body overflow-x dubultdeklarācijas");
  it.todo("CSS-018: @theme provin-green aliasi uz zilo");
  it.todo("CSS-019: admin-mobile .am-topbar-sticky bez TSX");
  it.todo("CSS-020: admin tēmas .am-topbar-sticky atliekas");
  it.todo("CSS-021: admin-ios .admin-mobile-nav-title bez TSX");
  it.todo("CSS-022: admin-motion !important parāds (opaque sheets)");
  it.todo("CSS-023: iriss-admin.css !important pārmērība");
  it.todo("CSS-024: pages-glass vs pages-glass-2 pārklāšanās");
  it.todo("CSS-025: tp5 .pageRoot / .pageCanvasTail");
  it.todo("CSS-026: tp5 .inactiveGroup");
  it.todo("CSS-027: tp5 dealerInline / dealerUnified bloks");
  it.todo("CSS-028: tp5 dealerBrandGrid / dealerBrandCheck");
  it.todo("CSS-029: tp5 featureBreakdownCard / tierTabPill badge set");
  it.todo("CSS-030: tp5 cancelNoteDesktop / bodySection / compactSection");
  it.todo("CSS-031: hero-v6 .incLink / .guaranteeNote");
  it.todo("CSS-032: globals b2b-v3 nosaukuma versijas parāds (lietots)");
  it.todo("CSS-033: admin mobile CSS komentāri v2/v3");
  it.todo("CSS-034: iriss-logistika v4 komentāra parāds");
  it.todo("CSS-035: Tailwind v4 bez safelist / @source dokumentācijas riska");
  it.todo("CSS-036: admin --color-provin-surface-2 dublikāti tēmās");
  it.todo("CSS-037: FAQ/disclosure rotate(90deg) dublikāts");
  it.todo("CSS-038: @keyframes rotateSlow (speedometer)");
  it.todo("CSS-039: @keyframes provin-google-reviews-scroll");
  it.todo("CSS-040: black-friday promo moduļi (sezonāls, lietots)");
  it.todo("CSS-041: azvin.module.css slēptais demo maršruts (lietots)");
  it.todo("CSS-042: pilna 422 klases automātiskā parāda izpilde solis 2");

  it("reģistrē zināmo parādu skaitu", () => {
    expect(DEAD_CSS_KNOWN_DEBT_COUNT).toBe(42);
  });
});