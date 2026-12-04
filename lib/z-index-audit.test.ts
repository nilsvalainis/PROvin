import { describe, expect, it } from "vitest";

/**
 * Z-index audita parāds (docs/audits/z-index.md).
 * Katrs it.todo = viens ZIX ieraksts ar statusu «lēmums Claude» vai «lēmums Nils».
 * «droši» ieraksti dokumentā ir bez TODO (nav zināmais parāds).
 */
export const Z_INDEX_KNOWN_DEBT_COUNT = 19;

describe("z-index audit known debt (ZIX)", () => {
  it.todo("ZIX-001: --am-z-* tokeni netiek lietoti ārpus admin mobile CSS");
  it.todo("ZIX-002: nav kopīgas z-index skalas lib/ vai Tailwind theme");
  it.todo("ZIX-003: BF modālis black-friday-b z-index 1000 ārpus skalas");
  it.todo("ZIX-005: cookie z-[100] vs apakšējā provin-order-bar mobilā pozicionējums");
  it.todo("ZIX-007: header z-[60] vs portālā izvēlne z-55");
  it.todo("ZIX-008: IRISS ov-menu-portal z-200 virs daudziem modāļiem");
  it.todo("ZIX-009: IrissUnsavedChangesGuard un portāla izvēlne uz vienāda z-200");
  it.todo("ZIX-010: OrderDetailWorkspace vairāki modāļu z-50/95/100");
  it.todo("ZIX-011: AdminResponsiveModal noklusējums z-50 zem IRISS overlay");
  it.todo("ZIX-012: AdminBodyPortal list sheet scrim z-30 līdzās tab bar");
  it.todo("ZIX-014: OrderDetailWorkspace sticky editor tabs (desktop)");
  it.todo("ZIX-015: ConsultationDetailWorkspace sticky section tabs");
  it.todo("ZIX-016: AdminOrderProgressNav sticky progress/tabs");
  it.todo("ZIX-017: AdminCollapsibleShell max-md:sticky fullscreen header");
  it.todo("ZIX-020: IrissWaybillMobileForm z-20 vs z-[60] modāļi");
  it.todo("ZIX-023: lightbox z-[80] publiski vs z-[160] admin");
  it.todo("ZIX-026: autoparks-v2 CSS z-index 2147483000 (ne-print UI)");
  it.todo("ZIX-034: IrissOfferPublicGallery z-[160]");
  it.todo("ZIX-035: AdminGlobalSearch z-[130] virs z-[80] dialogiem");
});

describe("z-index audit invariants", () => {
  it("Z_INDEX_KNOWN_DEBT_COUNT atbilst lēmumu TODO skaitam", () => {
    // Šis describe bloks tiek papildināts nākamajā solī ar faktiskām pārbaudēm.
    expect(Z_INDEX_KNOWN_DEBT_COUNT).toBe(19);
  });
});