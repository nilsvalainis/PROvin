import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ADMIN_NAV_GROUPS } from "@/components/admin/AdminSidebar";
import {
  ADMIN_NAVIGATION_DEBT,
  ADMIN_NAVIGATION_KNOWN_DEBT_COUNT,
  collectAdminSidebarNavHrefs,
  listAdminAppPageHrefs,
  sidebarHrefsMissingAdminPage,
} from "@/lib/admin-navigation-audit";
import { PRO_MOBILE_BACK_PATHS, proMobileNeedsBack } from "@/lib/admin-mobile-shell";

const read = (rel: string) => readFileSync(path.join(process.cwd(), rel), "utf8");

describe("admin-navigation-audit guards", () => {
  it("ADMIN_NAVIGATION_KNOWN_DEBT_COUNT atbilst atvērtajiem lēmumiem", () => {
    expect(ADMIN_NAVIGATION_KNOWN_DEBT_COUNT).toBe(ADMIN_NAVIGATION_DEBT.length);
    expect(ADMIN_NAVIGATION_DEBT.map((d) => d.id)).toEqual(["NAV-007", "NAV-008", "NAV-010", "NAV-013", "NAV-019"]);
  });

  it("visi AdminSidebar href eksistē kā app/admin page.tsx (vai zināms redirect)", () => {
    const sidebar = collectAdminSidebarNavHrefs(ADMIN_NAV_GROUPS);
    const pages = listAdminAppPageHrefs();
    const missing = sidebarHrefsMissingAdminPage(sidebar, pages);
    expect(missing).toEqual([]);
  });

  it("Statistika match iekļauj pretrunu-statistika", () => {
    expect(read("components/admin/AdminSidebar.tsx")).toContain("/admin/pretrunu-statistika");
  });

  it("PRO_MOBILE_BACK_PATHS iekļauj izsoļu arhīvu un ātrās vērtēšanas sarakstu", () => {
    expect(PRO_MOBILE_BACK_PATHS).toContain("/admin/izsolu-arhivs");
    expect(PRO_MOBILE_BACK_PATHS).toContain("/admin/atras-vertesanas");
    expect(proMobileNeedsBack("/admin/izsolu-arhivs")).toBe(true);
    expect(proMobileNeedsBack("/admin/atras-vertesanas")).toBe(true);
  });

  it("AdminMobileBackRow pārbauda referrer pirms history.back", () => {
    expect(read("components/admin/mobile/AdminMobileChrome.tsx")).toContain("adminMobileCanUseHistoryBack");
  });

  it("miris IrissAdminSidebarNav noņemts", () => {
    expect(existsSync(path.join(process.cwd(), "components/admin/IrissAdminSidebarNav.tsx"))).toBe(false);
  });

  it("lapu metadata: PRO dashboard un IRISS pasūtījumi", () => {
    expect(read("app/admin/(dashboard)/dashboard/page.tsx")).toContain('adminTitlePro("Pasūtījumi")');
    expect(read("app/admin/iriss/pasutijumi/page.tsx")).toContain('adminTitleIriss("Pasūtījumi")');
    expect(read("app/admin/(dashboard)/orders/[sessionId]/page.tsx")).toContain("generateMetadata");
    expect(read("app/admin/iriss/pavadzimes/page.tsx")).toContain('adminTitleIriss("Pavadzīmes")');
  });

  it("next.config saglabā PKD rēķina redirect uz commission-invoice", () => {
    expect(read("next.config.ts")).toContain('source: "/admin/pkd-rekins"');
    expect(read("next.config.ts")).toContain('destination: "/admin/commission-invoice"');
  });

  it("PRO pasūtījuma mobilā galvene ved atpakaļ uz pasūtījumu sarakstu", () => {
    expect(read("components/admin/OrderDetailWorkspace.tsx")).toContain('backHref="/admin/dashboard"');
  });

  it("IRISS pasūtījuma redaktors mobilajā norāda pasūtījumu sarakstu", () => {
    expect(read("components/admin/IrissPasutijumsEditor.tsx")).toContain('mobileBackHref="/admin/iriss/pasutijumi"');
  });
});

describe("admin-navigation-audit open debt (todo)", () => {
  for (const item of ADMIN_NAVIGATION_DEBT) {
    it.todo(`[${item.id}] ${item.summary}`);
  }
});