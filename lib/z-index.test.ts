import { describe, expect, it } from "vitest";
import {
  Z_INDEX,
  isGlobalSearchBelowModalLayer,
  isMenuBelowModalLayer,
  isModalGuardAboveModals,
  isZIndexAbove,
  zIndexTw,
} from "@/lib/z-index";

describe("Z_INDEX skalas invarianti", () => {
  it("portāla izvēlne ir zem modāļa sliekšņa (80)", () => {
    expect(isMenuBelowModalLayer(Z_INDEX.menuPortal)).toBe(true);
    expect(Z_INDEX.menuPortal).toBe(70);
  });

  it("global search ir zem modāļa sliekšņa (80)", () => {
    expect(isGlobalSearchBelowModalLayer(Z_INDEX.globalSearch)).toBe(true);
    expect(Z_INDEX.globalSearch).toBe(79);
  });

  it("modāļa toast slānis nav zem menuPortal/globalSearch", () => {
    expect(isZIndexAbove(Z_INDEX.toast, Z_INDEX.menuPortal)).toBe(true);
    expect(isZIndexAbove(Z_INDEX.toast, Z_INDEX.globalSearch)).toBe(true);
  });

  it("modalGuard ir virs visām parastajām modāļu vērtībām", () => {
    expect(isModalGuardAboveModals(Z_INDEX.modalGuard)).toBe(true);
    expect(isZIndexAbove(Z_INDEX.modalGuard, Z_INDEX.modalHigher)).toBe(true);
  });

  it("zIndexTw ģenerē Tailwind klasi", () => {
    expect(zIndexTw(Z_INDEX.modal)).toBe("z-[80]");
  });
});