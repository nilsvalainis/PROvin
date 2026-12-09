import { describe, expect, it } from "vitest";
import { resolveAdminLoginNextPath } from "@/lib/admin-login-next-path";
import { sanitizeAdminNextPath } from "@/lib/admin-google-oidc";

describe("admin login next parametrs", () => {
  it("atļauj tikai /admin ceļus (izņemot /admin/login)", () => {
    expect(resolveAdminLoginNextPath("/admin/dashboard")).toBe("/admin/dashboard");
    expect(resolveAdminLoginNextPath("/admin/login")).toBe("/admin");
    expect(resolveAdminLoginNextPath("https://evil.example")).toBe("/admin");
    expect(resolveAdminLoginNextPath(undefined)).toBe("/admin");
  });

  it("Google OAuth sanitizācija ir stingrāka par login lapas next (zināma atšķirība)", () => {
    expect(resolveAdminLoginNextPath("/adminevil")).toBe("/adminevil");
    expect(sanitizeAdminNextPath("/adminevil")).toBe("/admin");
  });
});