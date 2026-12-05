import { describe, expect, it } from "vitest";
import {
  adminMobileCanUseHistoryBack,
  consumeAdminBack,
  readAdminNavStack,
  syncAdminNavStack,
  type AdminNavStorage,
} from "@/lib/admin-mobile-back";

function memoryStorage(): AdminNavStorage {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}

describe("admin mobilā atpakaļ vēsture", () => {
  it("tukša vēsture un tukšs referrer iet uz fiksēto sarakstu, ne uz login", () => {
    const storage = memoryStorage();
    expect(adminMobileCanUseHistoryBack({ stack: [], pathname: "/admin/statistika" })).toBe(false);
    expect(consumeAdminBack(storage, "/admin/statistika", "/admin/dashboard")).toBe("/admin/dashboard");
    expect(consumeAdminBack(storage, "/admin/statistika", "/admin/login")).toBe("/admin/dashboard");
    expect(readAdminNavStack(storage).some((p) => p.includes("login"))).toBe(false);
  });

  it("SPA pāreja bez referrer atgriež iepriekšējo admin lapu", () => {
    const storage = memoryStorage();
    syncAdminNavStack(storage, "/admin/orders");
    syncAdminNavStack(storage, "/admin/statistika");
    expect(adminMobileCanUseHistoryBack({ stack: readAdminNavStack(storage), pathname: "/admin/statistika" })).toBe(true);
    expect(consumeAdminBack(storage, "/admin/statistika", "/admin/dashboard")).toBe("/admin/orders");
    expect(readAdminNavStack(storage)).toEqual(["/admin/orders"]);
  });

  it("pēc /admin/login atpakaļ mērķis nav login", () => {
    const storage = memoryStorage();
    syncAdminNavStack(storage, "/admin/login");
    syncAdminNavStack(storage, "/admin/dashboard");
    syncAdminNavStack(storage, "/admin/statistika");
    expect(readAdminNavStack(storage)).toEqual(["/admin/dashboard", "/admin/statistika"]);
    expect(consumeAdminBack(storage, "/admin/statistika", "/admin/dashboard")).toBe("/admin/dashboard");
    expect(readAdminNavStack(storage).join(" ")).not.toContain("login");
  });

  it("login vēstures vidū tiek izlaists", () => {
    const storage = memoryStorage();
    syncAdminNavStack(storage, "/admin/orders");
    syncAdminNavStack(storage, "/admin/login?next=/admin/statistika");
    syncAdminNavStack(storage, "/admin/statistika");
    expect(consumeAdminBack(storage, "/admin/statistika", "/admin/dashboard")).toBe("/admin/orders");
  });

  it("ārēja lapa un viena atvērta lapa nedod history back", () => {
    const storage = memoryStorage();
    syncAdminNavStack(storage, "https://example.com/");
    syncAdminNavStack(storage, "/admin/statistika");
    expect(readAdminNavStack(storage)).toEqual(["/admin/statistika"]);
    expect(adminMobileCanUseHistoryBack({ stack: readAdminNavStack(storage), pathname: "/admin/statistika" })).toBe(false);
  });
});
