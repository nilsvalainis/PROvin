import { describe, it } from "vitest";

/**
 * Zināmo mobilā izkārtojuma parādu skaits (docs/audits/mobile-layout.md).
 * Palielini tikai pie jauna MOB-ID; samazini, kad TODO aizstāts ar reālu testu.
 */
export const MOBILE_LAYOUT_KNOWN_DEBT_COUNT = 24;

describe("mobilā izkārtojuma audits (MOB-001 … MOB-024)", () => {
  it.todo("MOB-001: ConsultationDetailWorkspace nav bez sticky telefonā");
  it.todo("MOB-002: AdminOrderProgressNavStrip bez sticky telefonā");
  it.todo("MOB-003: admin-mobile.css bez .am-topbar-sticky regresijas");
  it.todo("MOB-004: OrderForm input ≥16px mobilajā");
  it.todo("MOB-005: OrderForm 1. solis VIN bez 10.5px fonta ievadē");
  it.todo("MOB-006: demo-mobile-narrow hero ievades ≥16px");
  it.todo("MOB-007: AdminSavableTextField mobilā ievade ≥16px");
  it.todo("MOB-008: AdminListingAnalysis dense input nav 10px mobilajā");
  it.todo("MOB-009: AdminMobileSearchField ≥16px");
  it.todo("MOB-010: IrissLogistikaNewPurchase VIN ievade ≥16px");
  it.todo("MOB-011: IrissLogistikaRouteTemplates ievades ≥16px");
  it.todo("MOB-012: AdminVinScanV4 pogas ≥44px mobilajā");
  it.todo("MOB-013: Iriss sludinājumi skata pārslēgs ≥44px vai tikai ⋯");
  it.todo("MOB-014: IrissWaybillSaruna sūtīšanas poga ≥44px");
  it.todo("MOB-015: AdminVinScanV4 nobraukuma tabula ar overflow-x");
  it.todo("MOB-016: AdminVinScanV4 odometrs bez horizontālas pārplūdes 360px");
  it.todo("MOB-017: B2B arhīva VIN mobilajā ar laušanu");
  it.todo("MOB-018: B2B maciņa atmaksas teksts nav tikai nowrap clip");
  it.todo("MOB-019: OrderDetailWorkspace modālis ar dvh augstumu");
  it.todo("MOB-020: IrissScanLinksDrawer ar dvh");
  it.todo("MOB-021: AdminOrderCopilotPanel ar dvh");
  it.todo("MOB-022: OrderDetailWorkspace visi modāļi ar dvh");
  it.todo("MOB-023: pages-glass dīlera sticky load CTA (dizaina lēmums)");
  it.todo("MOB-024: pasūtījuma Saglabāt + docks sadalījums (dizaina lēmums)");
});