import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PRO_MOBILE_BACK_PATHS, isAdminDetailPath, proMobileBackFallback, proMobileNeedsBack } from "@/lib/admin-mobile-shell";

const read = (file: string) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");

describe("PRO mobile shell", () => {
  it("shows ‹ Atpakaļ on Vairāk list pages only, not on tabs or detail screens", () => {
    for (const p of ["/admin/statistika", "/admin/partneri/", "/admin/izmaksas", "/admin/blogs"]) {
      expect(proMobileNeedsBack(p)).toBe(true);
    }
    for (const p of ["/admin/dashboard", "/admin/vin-scan", "/admin/atras-vertesanas", "/admin/partneri/abc", "/admin/iriss/pasutijumi"]) {
      expect(proMobileNeedsBack(p)).toBe(false);
    }
    expect(PRO_MOBILE_BACK_PATHS).toContain("/admin/kopsavilkums");
  });

  it("rēķina lapa un partneru cilnes nav strupceļš: ir «‹ Atpakaļ» uz savu sarakstu", () => {
    for (const [p, back] of [
      ["/admin/commission-invoice/PKD-2026-001", "/admin/commission-invoice"],
      ["/admin/partneri/pieteikumi", "/admin/partneri"],
      ["/admin/partneri/statistika", "/admin/partneri"],
      ["/admin/pretrunu-statistika", "/admin/statistika"],
    ] as const) {
      expect(proMobileNeedsBack(p)).toBe(true);
      expect(proMobileBackFallback(p)).toBe(back);
    }
    expect(proMobileBackFallback("/admin/blogs")).toBe("/admin/dashboard");
  });

  it("partneru cilnes ir saraksta lapas (cilņu josla un atkāpes), partnera kartīte - detaļu lapa", () => {
    expect(isAdminDetailPath("/admin/partneri/pieteikumi")).toBe(false);
    expect(isAdminDetailPath("/admin/partneri/statistika")).toBe(false);
    expect(isAdminDetailPath("/admin/partneri/ptr_0123456789abcdef")).toBe(true);
    expect(isAdminDetailPath("/admin/orders/cs_test_1")).toBe(true);
    expect(isAdminDetailPath("/admin/partneri")).toBe(false);
  });

  it("renders the back row in the PRO shell and Meklēt in the capsule", () => {
    const shell = read("components/admin/AdminShell.tsx");
    expect(shell).toContain("const showProBack = isProWorkspace && proMobileNeedsBack(pathname);");
    expect(shell).not.toContain("<AdminMobileSearchButton />");
    const sidebar = read("components/admin/AdminSidebar.tsx");
    expect(sidebar).toContain('aria-label="Meklēt"');
    const chrome = read("components/admin/mobile/AdminMobileChrome.tsx");
    expect(chrome).toContain("export function AdminMobileBackRow");
    expect(chrome).toContain("router.back()");
  });
});
