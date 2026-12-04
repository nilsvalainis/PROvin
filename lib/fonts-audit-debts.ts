/**
 * Zināmo fontu parādu reģistrs (1. solis audits).
 * Avots: docs/audits/fonts.md. Katram ID atbilst it.todo fonts-audit.test.ts.
 */
export const FONT_AUDIT_DEBT_IDS = [
  "FONT-001",
  "FONT-002",
  "FONT-003",
  "FONT-004",
  "FONT-005",
  "FONT-006",
  "FONT-007",
  "FONT-008",
  "FONT-009",
  "FONT-010",
] as const;

export type FontAuditDebtId = (typeof FONT_AUDIT_DEBT_IDS)[number];

export const FONTS_KNOWN_DEBT_COUNT = FONT_AUDIT_DEBT_IDS.length;