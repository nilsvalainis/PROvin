import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PRO_MOBILE_BACK_PATHS, proMobileNeedsBack } from "@/lib/admin-mobile-shell";

const read = (file: string) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");

describe("PRO mobile shell", () => {
  it("shows ‹ Atpakaļ on Vairāk list pages only, not on tabs or detail screens", () => {
    for (const p of ["/admin/statistika", "/admin/partneri/", "/admin/izmaksas", "/admin/blogs"]) {
      expect(proMobileNeedsBack(p)).toBe(true);
    }
    for (const p of ["/admin/dashboard", "/admin/vin-scan", "/admin/partneri/abc", "/admin/iriss/pasutijumi"]) {
      expect(proMobileNeedsBack(p)).toBe(false);
    }
    expect(proMobileNeedsBack("/admin/atras-vertesanas")).toBe(true);
    expect(proMobileNeedsBack("/admin/izsolu-arhivs")).toBe(true);
    expect(PRO_MOBILE_BACK_PATHS).toContain("/admin/kopsavilkums");
  });

  it("renders the back row in the PRO shell and Meklēt in the capsule", () => {
    const shell = read("components/admin/AdminShell.tsx");
    expect(shell).toContain("const showProBack = isProWorkspace && proMobileNeedsBack(pathname);");
    expect(shell).toContain("{showProBack ? <AdminMobileBackRow /> : null}");
    expect(shell).not.toContain("<AdminMobileSearchButton />");
    const sidebar = read("components/admin/AdminSidebar.tsx");
    expect(sidebar).toContain('aria-label="Meklēt"');
    const chrome = read("components/admin/mobile/AdminMobileChrome.tsx");
    expect(chrome).toContain("export function AdminMobileBackRow");
    expect(chrome).toContain("adminMobileCanUseHistoryBack");
  });
});
