import { describe, expect, it } from "vitest";
import {
  adminLoginRedirectTarget,
  isSafeAdminRelativePath,
  LISTING_PEEK_ADMIN_HOME,
  safeAdminRelativeBack,
} from "@/lib/admin-server-action-gate";

describe("isSafeAdminRelativePath", () => {
  it("pieņem /admin apakšceļus", () => {
    expect(isSafeAdminRelativePath("/admin/atras-vertesanas")).toBe(true);
    expect(isSafeAdminRelativePath("/admin/atras-vertesanas/zz999?tab=all")).toBe(true);
    expect(isSafeAdminRelativePath("/admin/orders")).toBe(true);
  });

  it("noraida shēmas, protokolu-relative un backslash", () => {
    expect(isSafeAdminRelativePath("https://evil.example/phish")).toBe(false);
    expect(isSafeAdminRelativePath("//evil.example/admin")).toBe(false);
    expect(isSafeAdminRelativePath("/admin\\evil")).toBe(false);
    expect(isSafeAdminRelativePath("/public/foo")).toBe(false);
    expect(isSafeAdminRelativePath("/admin/../evil")).toBe(false);
  });
});

describe("safeAdminRelativeBack", () => {
  it("atgriež fallback, ja ceļš nedrošs", () => {
    expect(safeAdminRelativeBack("https://evil.example", LISTING_PEEK_ADMIN_HOME)).toBe(LISTING_PEEK_ADMIN_HOME);
    expect(safeAdminRelativeBack("//evil", LISTING_PEEK_ADMIN_HOME)).toBe(LISTING_PEEK_ADMIN_HOME);
    expect(safeAdminRelativeBack(null, LISTING_PEEK_ADMIN_HOME)).toBe(LISTING_PEEK_ADMIN_HOME);
  });

  it("saglabā derīgu /admin ceļu", () => {
    expect(safeAdminRelativeBack("/admin/atras-vertesanas/abc", LISTING_PEEK_ADMIN_HOME)).toBe(
      "/admin/atras-vertesanas/abc",
    );
  });
});

describe("adminLoginRedirectTarget", () => {
  it("kodē next parametru no droša back", () => {
    expect(adminLoginRedirectTarget("/admin/atras-vertesanas/zz999")).toBe(
      "/admin/login?next=%2Fadmin%2Fatras-vertesanas%2Fzz999",
    );
  });

  it("nokrīt uz fallback, ja back nedrošs", () => {
    expect(adminLoginRedirectTarget("//evil")).toBe(
      "/admin/login?next=%2Fadmin%2Fatras-vertesanas",
    );
  });
});