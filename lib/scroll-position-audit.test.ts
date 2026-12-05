import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Atlikušie ritināšanas parādi (tikai «lēmums Claude/Nils») - sk. docs/audits/scroll-position.md.
 * URL un body-scroll-lock darbi: PR #1733, #1756 (nedublēt šeit).
 */
export const SCROLL_POSITION_KNOWN_DEBT_COUNT = 12;

const scrollPositionAuditMd = readFileSync(new URL("../docs/audits/scroll-position.md", import.meta.url), "utf8");

describe("scroll-position audit dokumentācija", () => {
  it("saskaita tikai lēmumu rindas tabulā (| lēmums Claude/Nils |)", () => {
    const debtRows = [...scrollPositionAuditMd.matchAll(/\| SCR-\d{3} \|.*\| lēmums Claude\/Nils \|/g)];
    expect(debtRows.length).toBe(SCROLL_POSITION_KNOWN_DEBT_COUNT);
  });

  it("SCR-REF-01 atdalī scroll helper no URL-005 (#1733)", () => {
    expect(scrollPositionAuditMd).toMatch(/URL-005/);
    expect(scrollPositionAuditMd).toMatch(/#1733/);
    expect(scrollPositionAuditMd).toMatch(/provin-list-scroll:v1:/);
  });

  it("SCR-REF-03 atsaucas uz body-scroll-lock PR #1756", () => {
    expect(scrollPositionAuditMd).toMatch(/body-scroll-lock/);
    expect(scrollPositionAuditMd).toMatch(/#1756/);
  });

  it("SCR-001 un SCR-002 atzīmēti kā droši (2. solis)", () => {
    expect(scrollPositionAuditMd).toMatch(/\| SCR-001 \|.*\| droši \|/);
    expect(scrollPositionAuditMd).toMatch(/\| SCR-002 \|.*\| droši \|/);
    expect(scrollPositionAuditMd).toMatch(/\| SCR-014 \|.*\| droši \|/);
  });
});

describe("scroll-position audits (atvērti parādi)", () => {
  it("SCROLL_POSITION_KNOWN_DEBT_COUNT atbilst it.todo skaitam", () => {
    expect(SCROLL_POSITION_KNOWN_DEBT_COUNT).toBe(12);
  });

  it.todo("SCR-003: IRISS pasūtījumi - meklēšanas query nav persistēts");
  it.todo("SCR-004: IRISS pasūtījuma istaba - cilnes un iekšējais scroll");
  it.todo("SCR-005: IRISS Autoparks - saraksta filtri un scroll pēc detaļas");
  it.todo("SCR-006: Pavadzīmes - openAtTop un skata cilne bez URL");
  it.todo("SCR-007: Sludinājumi desktop - iekšējais ritinātājs un lappuse");
  it.todo("SCR-008: Sludinājumi - router.refresh un listSig reset");
  it.todo("SCR-009: Admin mobilais PTR - router.refresh un scroll");
  it.todo("SCR-010: B2B demo pasūtījumi - filtrs un lapa state");
  it.todo("SCR-011: B2B partnera arhīvs - meklēšana state");
  it.todo("SCR-012: Izsoļu arhīvs - garš scroll pēc darbības");
  it.todo("SCR-013: Publiskā - maršrutu maiņa un scroll mantojums");
  it.todo("SCR-015: IRISS loģistika - skats un scroll (saskaņot ar URL-017)");
});