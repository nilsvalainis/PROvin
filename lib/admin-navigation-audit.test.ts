import { readFileSync } from "node:fs";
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

const read = (rel: string) => readFileSync(path.join(process.cwd(), rel), "utf8");

describe("admin-navigation-audit guards", () => {
  it("ADMIN_NAVIGATION_KNOWN_DEBT_COUNT atbilst reģistram", () => {
    expect(ADMIN_NAVIGATION_KNOWN_DEBT_COUNT).toBe(ADMIN_NAVIGATION_DEBT.length);
    expect(ADMIN_NAVIGATION_DEBT.map((d) => d.id)).toEqual([
      "NAV-001",
      "NAV-002",
      "NAV-003",
      "NAV-004",
      "NAV-005",
      "NAV-006",
      "NAV-007",
      "NAV-008",
      "NAV-009",
      "NAV-010",
      "NAV-011",
      "NAV-012",
      "NAV-013",
      "NAV-014",
      "NAV-015",
      "NAV-016",
      "NAV-017",
      "NAV-018",
      "NAV-019",
      "NAV-020",
    ]);
  });

  it("visi AdminSidebar href eksistē kā app/admin page.tsx (vai zināms redirect)", () => {
    const sidebar = collectAdminSidebarNavHrefs(ADMIN_NAV_GROUPS);
    const pages = listAdminAppPageHrefs();
    const missing = sidebarHrefsMissingAdminPage(sidebar, pages);
    expect(missing).toEqual([]);
  });

  it("adminPageFileToHref atpazīst (dashboard) grupu", () => {
    const href = listAdminAppPageHrefs().find((h) => h === "/admin/dashboard");
    expect(href).toBe("/admin/dashboard");
  });

  it("IrissAdminSidebarNav nav importēts produkcijas čaulā", () => {
    const sources = [
      "components/admin/AdminShell.tsx",
      "components/admin/IrissStaffAppShell.tsx",
      "app/admin/iriss/layout.tsx",
    ];
    for (const f of sources) {
      expect(read(f)).not.toMatch(/IrissAdminSidebarNav/);
    }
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

describe("admin-navigation-audit known debt (todo līdz labojumiem)", () => {
  for (const item of ADMIN_NAVIGATION_DEBT) {
    it.todo(`[${item.id}] ${item.summary}`);
  }
});