import { describe, expect, it } from "vitest";
import { adminMobileCanUseHistoryBack } from "@/lib/admin-mobile-back";

describe("adminMobileCanUseHistoryBack", () => {
  const origin = "https://www.provin.lv";

  it("noraida jauna cilne bez referrer", () => {
    expect(
      adminMobileCanUseHistoryBack({
        historyLength: 2,
        referrer: "",
        origin,
        pathname: "/admin/statistika",
      }),
    ).toBe(false);
  });

  it("ļauj tikai iepriekšēju admin lapu", () => {
    expect(
      adminMobileCanUseHistoryBack({
        historyLength: 3,
        referrer: "https://www.provin.lv/admin/dashboard",
        origin,
        pathname: "/admin/statistika",
      }),
    ).toBe(true);
    expect(
      adminMobileCanUseHistoryBack({
        historyLength: 3,
        referrer: "https://example.com/",
        origin,
        pathname: "/admin/statistika",
      }),
    ).toBe(false);
  });

  it("noraida, ja history garums ir 1", () => {
    expect(
      adminMobileCanUseHistoryBack({
        historyLength: 1,
        referrer: "https://www.provin.lv/admin/dashboard",
        origin,
        pathname: "/admin/statistika",
      }),
    ).toBe(false);
  });
});