/**
 * Atlikušie fontu parādi pēc 2. solī drošajiem labojumiem.
 * Atrisinātie (FONT-003, 005-008, 010) vēsturiski aprakstīti docs/audits/fonts.md.
 */
export const FONT_AUDIT_DEBT_IDS = [
  "FONT-001",
  "FONT-002",
  "FONT-004",
  "FONT-009",
] as const;

export type FontAuditDebtId = (typeof FONT_AUDIT_DEBT_IDS)[number];

export const FONTS_KNOWN_DEBT_COUNT = FONT_AUDIT_DEBT_IDS.length;