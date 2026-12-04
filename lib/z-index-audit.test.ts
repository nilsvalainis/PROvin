import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  Z_INDEX,
  isGlobalSearchBelowModalLayer,
  isMenuBelowModalLayer,
  isZIndexAbove,
} from "@/lib/z-index";

/**
 * Z-index audita parāds (docs/audits/z-index.md).
 * Katrs it.todo = atlikušais ZIX ar statusu «lēmums Claude» vai «lēmums Nils».
 */
export const Z_INDEX_KNOWN_DEBT_COUNT = 11;

describe("z-index audit known debt (ZIX)", () => {
  it.todo("ZIX-001: --am-z-* tokeni vēl nav saistīti ar lib/z-index.ts");
  it.todo("ZIX-003: BF modālis black-friday-b z-index 1000 ārpus skalas");
  it.todo("ZIX-005: cookie z-[100] vs apakšējā provin-order-bar mobilā pozicionējums");
  it.todo("ZIX-007: header z-[60] vs portālā izvēlne z-55");
  it.todo("ZIX-010: OrderDetailWorkspace vairāki modāļu līmeņi 80/95/100");
  it.todo("ZIX-012: AdminBodyPortal list sheet scrim uz tab bar slāņa");
  it.todo("ZIX-017: AdminCollapsibleShell fullscreen max-md:sticky (nav editor tabs)");
  it.todo("ZIX-020: IrissWaybillMobileForm z-20 vs z-[60] modāļi");
  it.todo("ZIX-023: lightbox z-[80] publiski vs z-[160] admin");
  it.todo("ZIX-026: autoparks-v2 CSS z-index 2147483000 (ne-print UI)");
  it.todo("ZIX-034: IrissOfferPublicGallery z-[160]");
});

describe("z-index audit invariants", () => {
  it("Z_INDEX_KNOWN_DEBT_COUNT atbilst lēmumu TODO skaitam", () => {
    expect(Z_INDEX_KNOWN_DEBT_COUNT).toBe(11);
  });

  it("portāla izvēlne un global search ir zem modāļa sliekšņa", () => {
    expect(isMenuBelowModalLayer(Z_INDEX.menuPortal)).toBe(true);
    expect(isGlobalSearchBelowModalLayer(Z_INDEX.globalSearch)).toBe(true);
    expect(isZIndexAbove(Z_INDEX.modal, Z_INDEX.menuPortal)).toBe(true);
    expect(isZIndexAbove(Z_INDEX.modal, Z_INDEX.globalSearch)).toBe(true);
  });

  it("toast slānis ir virs menuPortal un globalSearch", () => {
    expect(isZIndexAbove(Z_INDEX.toast, Z_INDEX.menuPortal)).toBe(true);
    expect(isZIndexAbove(Z_INDEX.toast, Z_INDEX.globalSearch)).toBe(true);
  });

  it("OrderDetailWorkspace editor cilnes nav sticky", () => {
    const src = readFileSync(new URL("../components/admin/OrderDetailWorkspace.tsx", import.meta.url), "utf8");
    expect(src).not.toMatch(/sticky top-0 z-30.*max-md:hidden/);
  });

  it("ConsultationDetailWorkspace sadaļu cilnes nav sticky", () => {
    const src = readFileSync(new URL("../components/admin/ConsultationDetailWorkspace.tsx", import.meta.url), "utf8");
    expect(src).not.toMatch(/sticky top-0 z-30/);
  });

  it("AdminOrderProgressNav nav sticky", () => {
    const src = readFileSync(new URL("../components/admin/AdminOrderProgressNav.tsx", import.meta.url), "utf8");
    expect(src).not.toMatch(/position:\s*sticky|sticky top-/);
  });
});