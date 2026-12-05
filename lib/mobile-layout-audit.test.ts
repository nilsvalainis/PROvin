import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  ADMIN_COPILOT_PANEL_H,
  ADMIN_DRAWER_MAX_H_88_44,
  ADMIN_MODAL_MAX_H_85_720,
  ADMIN_MODAL_MAX_H_90,
  ADMIN_MODAL_MAX_H_92_720,
  ADMIN_PANEL_MAX_H_88_960,
} from "@/lib/mobile-viewport-height";

const readRepo = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

/**
 * Atlikušie MOB-ID bez uzvedības testa (docs/audits/mobile-layout.md).
 * Samazini pēc kļūdas novēršanas; dizaina izvēles paliek ar it.todo.
 */
export const MOBILE_LAYOUT_KNOWN_DEBT_COUNT = 13;

describe("mobilā izkārtojuma audits - labotie (2. solis)", () => {
  it("MOB-001: konsultāciju nav telefonā nav sticky (tikai md+)", () => {
    const src = readRepo("components/admin/ConsultationDetailWorkspace.tsx");
    expect(src).toMatch(/md:sticky md:top-0/);
    expect(src).not.toMatch(
      /className="sticky top-0 z-30 -mx-1 border-b border-\[var\(--admin-border-subtle\)\]/,
    );
  });

  it("MOB-002: AdminOrderProgressNavStrip bez sticky top-0", () => {
    const src = readRepo("components/admin/AdminOrderProgressNav.tsx");
    expect(src).toMatch(/function AdminOrderProgressNavStrip/);
    expect(src).not.toMatch(/AdminOrderProgressNavStrip[\s\S]*?sticky top-0/);
  });

  it("MOB-015: VIN SCAN v4 nobraukuma tabula overflow-x-auto konteinerī", () => {
    const src = readRepo("components/admin/vin-scan-v4/AdminVinScanV4.tsx");
    expect(src).toMatch(/overflow-x-auto[\s\S]*data-v4-mileage-table/);
  });

  it("MOB-016: VIN SCAN v4 odometrs telefonā var lauzties", () => {
    const src = readRepo("components/admin/vin-scan-v4/AdminVinScanV4.tsx");
    expect(src).toMatch(/max-sm:whitespace-normal max-sm:break-all/);
  });

  it("MOB-017: B2B arhīva mobilais VIN ar break-all", () => {
    const src = readRepo("components/b2b/B2bPartnerArchive.tsx");
    expect(src).toMatch(/lg:hidden[\s\S]*break-all/);
  });

  it("MOB-018: B2B maciņa atmaksas teksts nav tikai nowrap", () => {
    const src = readRepo("components/b2b/B2bPartnerWalletHome.tsx");
    expect(src).toMatch(/\[overflow-wrap:anywhere\][^<]*t\("walletRefundNote"\)/);
    expect(src).not.toContain("whitespace-nowrap");
  });

  it("MOB-019…022: modāļu augstumi izmanto vh ar dvh fallback", () => {
    for (const token of [
      ADMIN_MODAL_MAX_H_90,
      ADMIN_MODAL_MAX_H_85_720,
      ADMIN_MODAL_MAX_H_92_720,
      ADMIN_PANEL_MAX_H_88_960,
      ADMIN_COPILOT_PANEL_H,
      ADMIN_DRAWER_MAX_H_88_44,
    ]) {
      expect(token).toContain("supports-[height:100dvh]");
    }
    const workspace = readRepo("components/admin/OrderDetailWorkspace.tsx");
    expect(workspace).toContain("ADMIN_MODAL_MAX_H_90");
    expect(workspace).toContain("ADMIN_MODAL_MAX_H_92_720");
    const copilot = readRepo("components/admin/AdminOrderCopilotPanel.tsx");
    expect(copilot).toContain("ADMIN_COPILOT_PANEL_H");
    const drawer = readRepo("components/admin/IrissScanLinksDrawer.tsx");
    expect(drawer).toContain("ADMIN_DRAWER_MAX_H_88_44");
  });
});

describe("mobilā izkārtojuma audits - atlikušais parāds", () => {
  it("MOB-003: admin-mobile.css .am-topbar-sticky nav sticky galveni", () => {
    const css = readRepo("app/admin/admin-mobile.css");
    expect(css).not.toMatch(/\.am-topbar-sticky\s*\{[\s\S]*?position:\s*sticky/);
  });
  it.todo("MOB-004: OrderForm input ≥16px mobilajā - lēmums Claude/Nils (caur Dizaineri)");
  it.todo("MOB-005: OrderForm 1. solis VIN bez 10.5px fonta ievadē - lēmums Claude/Nils (caur Dizaineri)");
  it.todo("MOB-006: demo-mobile-narrow hero ievades ≥16px - lēmums Claude/Nils (caur Dizaineri)");
  it.todo("MOB-007: AdminSavableTextField mobilā ievade ≥16px - lēmums Claude/Nils (caur Dizaineri)");
  it.todo("MOB-008: AdminListingAnalysis dense input nav 10px mobilajā - lēmums Claude/Nils (caur Dizaineri)");
  it.todo("MOB-009: AdminMobileSearchField ≥16px - lēmums Claude/Nils (caur Dizaineri)");
  it.todo("MOB-010: IrissLogistikaNewPurchase VIN ievade ≥16px - lēmums Claude/Nils (caur Dizaineri)");
  it.todo("MOB-011: IrissLogistikaRouteTemplates ievades ≥16px - lēmums Claude/Nils (caur Dizaineri)");
  it.todo("MOB-012: AdminVinScanV4 pogas ≥44px mobilajā - lēmums Claude/Nils (caur Dizaineri)");
  it.todo("MOB-013: Iriss sludinājumi skata pārslēgs ≥44px vai tikai ⋯ - lēmums Claude/Nils (caur Dizaineri)");
  it.todo("MOB-014: IrissWaybillSaruna sūtīšanas poga ≥44px - lēmums Claude/Nils (caur Dizaineri)");
  it.todo("MOB-023: pages-glass dīlera sticky load CTA (dizaina lēmums)");
  it.todo("MOB-024: pasūtījuma Saglabāt + docks sadalījums (dizaina lēmums)");
});