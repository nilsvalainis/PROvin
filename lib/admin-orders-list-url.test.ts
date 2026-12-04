import { describe, expect, it } from "vitest";
import {
  ADMIN_ORDERS_RESULT_PARAM,
  adminOrdersIngestToParam,
  applyAdminOrdersListUrlPatch,
  parseAdminOrdersResultFilter,
  parseAuctionArchiveListFilter,
  rememberAdminOrdersListReturnHref,
  resolveAdminOrdersListReturnHref,
  sanitizeAdminIntendedPath,
} from "@/lib/admin-orders-list-url";

describe("parseAdminOrdersResultFilter", () => {
  it("apstiprina whitelist un noklusējumu", () => {
    expect(parseAdminOrdersResultFilter(null)).toBe("all");
    expect(parseAdminOrdersResultFilter("<script>")).toBe("all");
    expect(parseAdminOrdersResultFilter("green")).toBe("green");
    expect(parseAdminOrdersResultFilter("none")).toBe("none");
  });
});

describe("applyAdminOrdersListUrlPatch", () => {
  it("saglabā q un pievieno rez", () => {
    const p = applyAdminOrdersListUrlPatch("q=vin", { rez: "red" });
    expect(p.get("q")).toBe("vin");
    expect(p.get(ADMIN_ORDERS_RESULT_PARAM)).toBe("red");
  });

  it("noņem ielase, kad ingest=all", () => {
    const p = applyAdminOrdersListUrlPatch("ielase=kludas&q=x", { ingest: "all" });
    expect(p.get("q")).toBe("x");
    expect(p.has("ielase")).toBe(false);
  });
});

describe("adminOrdersIngestToParam", () => {
  it("mapē filtru uz URL vērtību", () => {
    expect(adminOrdersIngestToParam("errors")).toBe("kludas");
    expect(adminOrdersIngestToParam("all")).toBeNull();
  });
});

describe("sanitizeAdminIntendedPath", () => {
  it("atļauj /admin ar query", () => {
    expect(sanitizeAdminIntendedPath("/admin/dashboard?q=zz", "/admin")).toBe("/admin/dashboard?q=zz");
  });

  it("noraida ārpus /admin", () => {
    expect(sanitizeAdminIntendedPath("https://evil.example/x", "/admin")).toBe("/admin");
    expect(sanitizeAdminIntendedPath("/admin/login?x=1", "/admin")).toBe("/admin");
  });
});

describe("parseAuctionArchiveListFilter", () => {
  it("ignorē nezināmas vērtības", () => {
    expect(parseAuctionArchiveListFilter("pending")).toBe("pending");
    expect(parseAuctionArchiveListFilter("evil")).toBeNull();
  });
});

describe("orders list return href", () => {
  it("glabā un atgriež dashboard query", () => {
    const storage = new Map<string, string>();
    const s = {
      setItem: (k: string, v: string) => storage.set(k, v),
      getItem: (k: string) => storage.get(k) ?? null,
      removeItem: (k: string) => storage.delete(k),
    };
    rememberAdminOrdersListReturnHref("/admin/dashboard?q=ZZ999EXAMPLE", s);
    expect(resolveAdminOrdersListReturnHref("/admin/dashboard", s)).toBe("/admin/dashboard?q=ZZ999EXAMPLE");
  });
});