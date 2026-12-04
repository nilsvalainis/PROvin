import { describe, expect, it } from "vitest";
import {
  adminAutoparksV2CabinetTitle,
  adminIrissOrderDetailTitle,
  adminIrissPdDetailTitle,
  adminIrissScanDetailTitle,
  adminListingPeekDetailTitle,
  adminOrderDetailTitle,
  adminOrderTabLabel,
  adminTitleIriss,
  adminTitlePro,
  irissAdminParentBackHref,
} from "@/lib/admin-page-titles";

describe("admin-page-titles", () => {
  it("PRO un IRISS zīmola šabloni", () => {
    expect(adminTitlePro("Pasūtījumi")).toBe("Pasūtījumi | PROVIN");
    expect(adminTitleIriss("Radars")).toBe("Radars | IRISS");
  });

  it("adminOrderTabLabel izmanto VIN beigas", () => {
    expect(adminOrderTabLabel("cs_test_123", "WBAPL51060FH42873")).toMatch(/2873/);
  });

  it("adminOrderDetailTitle", () => {
    expect(adminOrderDetailTitle("cs_abc", "1HGBH41JXMN109186")).toContain("PROVIN");
    expect(adminOrderDetailTitle("cs_abc", "1HGBH41JXMN109186")).toMatch(/9186/);
  });

  it("IRISS pasūtījums un PD", () => {
    expect(adminIrissOrderDetailTitle("Volvo XC60", "ord_1")).toContain("Volvo");
    expect(adminIrissOrderDetailTitle("Volvo XC60", "ord_1")).toContain("IRISS");
    expect(adminIrissPdDetailTitle(217)).toBe("Piedāvājums PD-0217 | IRISS");
  });

  it("autoparks un listing peek", () => {
    expect(adminAutoparksV2CabinetTitle("AB-1234", null)).toBe("Auto AB-1234 | IRISS");
    expect(adminListingPeekDetailTitle("1HGBH41JXMN109186", "peek_1")).toMatch(/9186/);
  });

  it("scan detaļa", () => {
    expect(adminIrissScanDetailTitle("BMW 320", "WVWZZZ1JZ3W386752")).toMatch(/6752/);
  });

  it("irissAdminParentBackHref", () => {
    expect(irissAdminParentBackHref("/admin/iriss")).toBeNull();
    expect(irissAdminParentBackHref("/admin/iriss/pavadzimes")).toBe("/admin/iriss");
    expect(irissAdminParentBackHref("/admin/iriss/pasutijumi/abc")).toBe("/admin/iriss/pasutijumi");
    expect(irissAdminParentBackHref("/admin/iriss/autoparks-v2/x/cenu-lapa")).toBe("/admin/iriss/autoparks-v2/x");
  });
});