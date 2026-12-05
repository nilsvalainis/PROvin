import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Atvērti CLS punkti (docs/audits/layout-shift.md, tabulas rinda Status | Atvērts).
 */
export const LAYOUT_SHIFT_KNOWN_DEBT_COUNT = 1;

const layoutShiftAuditMd = readFileSync(new URL("../docs/audits/layout-shift.md", import.meta.url), "utf8");

function readRepo(rel: string): string {
  return readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");
}

describe("layout-shift audit dokumentācija", () => {
  it("saskaita tikai atvērtos CLS (tabulas rinda Status | Atvērts)", () => {
    const open = [...layoutShiftAuditMd.matchAll(/\| \*\*Status\*\* \| Atvērts \|/g)];
    expect(open.length).toBe(LAYOUT_SHIFT_KNOWN_DEBT_COUNT);
  });
});

describe("layout-shift audit solis 2 labojumi", () => {
  it("CLS-001: layout nodod initialNowMs BlackFridayProvider", () => {
    const layout = readRepo("app/[locale]/layout.tsx");
    expect(layout).toMatch(/blackFridayInitialNowMs/);
    expect(layout).toMatch(/initialNowMs=\{blackFridayInitialNowMs\}/);
  });

  it("CLS-002/004: BF konteksts un countdown rezervē vietu", () => {
    const promo = readRepo("components/promo/BlackFridayPromo.tsx");
    const bf = readRepo("components/promo/BlackFridayB.tsx");
    expect(promo).toMatch(/useBlackFridayContextNowMs/);
    expect(bf).toMatch(/useBlackFridayContextNowMs/);
    expect(bf).toMatch(/placeholder/);
  });

  it("CLS-005: scrollbar-gutter stable uz html", () => {
    expect(readRepo("app/globals.css")).toMatch(/scrollbar-gutter:\s*stable/);
  });

  it("CLS-006: acquireBodyScrollLock publiskajos modāļos", () => {
    expect(readRepo("components/HeaderClient.tsx")).toMatch(/acquireBodyScrollLock/);
    expect(readRepo("lib/body-scroll-lock.ts")).toMatch(/paddingRight/);
  });

  it("CLS-007: admin pasūtījums formatē summu bez ClientHydrationGate", () => {
    const view = readRepo("components/admin/AdminOrderDetailView.tsx");
    expect(view).not.toMatch(/ClientHydrationGate/);
    expect(view).toMatch(/formatMoneyEur\(order\.amountTotal/);
  });

  it("CLS-008: persistence banner loading rezervē augstumu", () => {
    expect(readRepo("components/admin/AdminPersistenceHealthBanner.tsx")).toMatch(/data-persistence-health-loading/);
    expect(readRepo("components/admin/AdminPersistenceHealthBanner.tsx")).toMatch(/min-h-\[2\.75rem\]/);
  });

  it("CLS-009: admin loading - tikai progress josla", () => {
    const pro = readRepo("app/admin/loading.tsx");
    const iriss = readRepo("app/admin/iriss/loading.tsx");
    expect(pro).toMatch(/admin-route-loading-bar/);
    expect(pro).not.toMatch(/animate-pulse/);
    expect(iriss).not.toMatch(/animate-pulse/);
  });

  it("CLS-010: VNC panelis vienāds augstums", () => {
    const src = readRepo("components/admin/IrissListingsLoginPanel.tsx");
    expect(src).toMatch(/h-\[min\(62vh,640px\)\]/);
    expect(src).not.toMatch(/min\(36vh,320px\)/);
  });

  it("CLS-011: atmaksas e-pasta preview min-height", () => {
    expect(readRepo("components/admin/AdminDealerRefundDialog.tsx")).toMatch(/min-h-\[420px\]/);
  });

  it("CLS-012: business partnera logo width/height", () => {
    const src = readRepo("components/business-link/BusinessPartnerLinkPage.tsx");
    expect(src).toMatch(/width=\{160\}/);
    expect(src).toMatch(/height=\{30\}/);
  });
});

describe("layout-shift audit atvērts parāds (it.todo)", () => {
  it.todo("CLS-003: HeroOrderCardV6 «vienādas rindas» vs BF izkārtojums - «lēmums Claude/Nils».");
});