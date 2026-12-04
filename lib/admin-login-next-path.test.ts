import { describe, expect, it } from "vitest";
import {
  resolveAdminLoginNextPath,
  sanitizeAdminIntendedPath,
  sanitizeAdminNextPath,
  sanitizeB2bDemoNextPath,
  sanitizeLoginNextPath,
} from "@/lib/admin-login-next-path";

describe("admin login next parametrs", () => {
  it("atļauj tikai /admin ceļus (izņemot /admin/login)", () => {
    expect(resolveAdminLoginNextPath("/admin/dashboard")).toBe("/admin/dashboard");
    expect(resolveAdminLoginNextPath("/admin/iriss/pasutijumi?x=1")).toBe("/admin/iriss/pasutijumi?x=1");
    expect(resolveAdminLoginNextPath("/admin/login")).toBe("/admin");
    expect(resolveAdminLoginNextPath("/admin/login/foo")).toBe("/admin");
    expect(resolveAdminLoginNextPath("https://evil.example")).toBe("/admin");
    expect(resolveAdminLoginNextPath(undefined)).toBe("/admin");
    expect(resolveAdminLoginNextPath("/adminevil")).toBe("/admin");
  });

  it("noraida open redirect uzbrukumu variantus", () => {
    const attacks = [
      "//evil.com",
      "/\\evil.com",
      "https://evil.com/admin",
      "http://evil.com",
      "javascript:alert(1)",
      "%2F%2Fevil.com",
      "/admin%0d%0aLocation:https://evil.com",
      "/admin\t/evil",
      "/admin\n/evil",
      "\t/admin/dashboard",
      "/admin/\x00evil",
    ];
    for (const raw of attacks) {
      expect(sanitizeAdminNextPath(raw), JSON.stringify(raw)).toBe("/admin");
    }
  });

  it("login lapas next un OAuth sanitizācija ir vienādas", () => {
    expect(resolveAdminLoginNextPath("/admin/orders?x=1")).toBe(sanitizeAdminNextPath("/admin/orders?x=1"));
    expect(resolveAdminLoginNextPath("/adminevil")).toBe(sanitizeAdminNextPath("/adminevil"));
    expect(resolveAdminLoginNextPath("//evil.example/admin")).toBe(sanitizeAdminNextPath("//evil.example/admin"));
  });

  it("intended path izmanto zonas noklusējumu", () => {
    expect(sanitizeAdminIntendedPath("/admin/iriss/logistika", "/admin/iriss")).toBe("/admin/iriss/logistika");
    expect(sanitizeAdminIntendedPath("//evil.com", "/admin/iriss")).toBe("/admin/iriss");
    expect(sanitizeAdminIntendedPath("/adminevil", "/admin/dashboard")).toBe("/admin/dashboard");
    expect(sanitizeAdminIntendedPath(undefined, "/admin/dashboard")).toBe("/admin/dashboard");
  });
});

describe("b2b-demo login next", () => {
  it("atļauj tikai /b2b-demo ceļus", () => {
    expect(sanitizeB2bDemoNextPath("/b2b-demo/pasutijumi")).toBe("/b2b-demo/pasutijumi");
    expect(sanitizeB2bDemoNextPath("/b2b-demo/login")).toBe("/b2b-demo/pasutijumi");
    expect(sanitizeB2bDemoNextPath("/admin/iriss")).toBe("/b2b-demo/pasutijumi");
    expect(sanitizeB2bDemoNextPath("//evil.com")).toBe("/b2b-demo/pasutijumi");
  });
});

describe("sanitizeLoginNextPath", () => {
  it("prefiksa robeža darbojas arī garākiem sakņiem", () => {
    expect(
      sanitizeLoginNextPath("/admin/iriss-evil", {
        allowedPrefix: "/admin/iriss",
        defaultPath: "/admin/iriss",
      }),
    ).toBe("/admin/iriss");
    expect(
      sanitizeLoginNextPath("/admin/iriss/pasutijumi", {
        allowedPrefix: "/admin/iriss",
        defaultPath: "/admin/iriss",
      }),
    ).toBe("/admin/iriss/pasutijumi");
  });
});