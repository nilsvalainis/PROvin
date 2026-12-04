import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Zināmo kustību parādu skaits (saskaņā ar docs/audits/motion.md).
 * Palielini tikai kopā ar jaunu MOT-xxx ierakstu auditā.
 */
export const MOTION_KNOWN_DEBT_COUNT = 20;

const motionAuditMd = readFileSync(new URL("../docs/audits/motion.md", import.meta.url), "utf8");

describe("motion audit dokumentācija", () => {
  it("eksistē motion.md ar MOT-xxx ierakstiem", () => {
    expect(motionAuditMd).toMatch(/^# /m);
    const ids = [...motionAuditMd.matchAll(/^### (MOT-\d{3})/gm)].map((m) => m[1]);
    expect(ids.length).toBe(MOTION_KNOWN_DEBT_COUNT);
    expect(new Set(ids).size).toBe(MOTION_KNOWN_DEBT_COUNT);
  });
});

describe("motion audit zināmais parāds (it.todo)", () => {
  it.todo("MOT-001: AzvinHero framer-motion bez useReducedMotion (B2B/publiskā demo hero).");
  it.todo("MOT-002: Tp5DesktopFeatureIconRow framer-motion bez useReducedMotion (mājas/pricing hero).");
  it.todo("MOT-003: tp5 brand idle ring/logo animācijas bez @media prefers-reduced-motion.");
  it.todo("MOT-004: IrissPasutijumiListRow framer swipe (telefons) bez PRM atslēgšanas.");
  it.todo("MOT-005: IrissPasutijumiListClient framer-motion Reorder (desktop drag).");
  it.todo("MOT-006: hero-v6 urgentPanel grid-template-rows/opacity nav PRM blokā.");
  it.todo("MOT-007: hero-v6 mobile sheet grid-template-rows (layout, ne transform).");
  it.todo("MOT-008: Admin/loading un skeleton animate-pulse bez motion-reduce:.");
  it.todo("MOT-009: iriss-logistika.css bounce/spin bez lokāla PRM (tikai globālais admin blanket).");
  it.todo("MOT-010: piedavajumi.css slēdža transition:left bez PRM.");
  it.todo("MOT-011: IrissWaybillMobileForm progress josla animē width (IRISS telefons).");
  it.todo("MOT-012: globals.css mobilā izvēlne animē top/width ikonām.");
  it.todo("MOT-013: admin-pro-order-theme progress width transition.");
  it.todo("MOT-014: pastāvīgs will-change uz hero ikonu rindām (Tp5/Azvin/social).");
  it.todo("MOT-015: Lenis anchors:true ar ieslēgtu enkuru ritināšanu pie PRM joslas.");
  it.todo("MOT-016: Publiskā @view-transition { navigation: auto } (lapu pārejas).");
  it.todo("MOT-017: BlackFridayB setInterval 1s countdown (digit churn, nav PRM CSS).");
  it.todo("MOT-018: AdminCollapsibleShell grid-template-rows + 260ms izkļaušana (layout).");
  it.todo("MOT-019: home-case-timeline progress josla width transition (aktīvs arī manuālā režīmā).");
  it.todo("MOT-020: piedavajumi.css otrais slēdzis (pde-sw) ar transition:left bez PRM.");
});