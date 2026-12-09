import { describe, expect, it } from "vitest";
import { ADMIN_DELETED_PARTNER_LABEL_LV, adminPartnerCompanyDisplay } from "@/lib/admin-partner-display";

const PID = "ptr_0123456789abcdef";

describe("adminPartnerCompanyDisplay", () => {
  it("prioritizes resolved company name", () => {
    expect(
      adminPartnerCompanyDisplay({
        partnerId: PID,
        resolvedName: "SIA Demo Auto",
        partnerLookupAttempted: true,
        partnerFound: true,
      }),
    ).toBe("SIA Demo Auto");
  });

  it("shows deleted label when partner id exists but lookup missed", () => {
    expect(
      adminPartnerCompanyDisplay({
        partnerId: PID,
        resolvedName: "",
        partnerLookupAttempted: true,
        partnerFound: false,
      }),
    ).toBe(ADMIN_DELETED_PARTNER_LABEL_LV);
  });

  it("returns null when there is no partner id", () => {
    expect(
      adminPartnerCompanyDisplay({
        partnerId: null,
        resolvedName: "",
        partnerLookupAttempted: false,
        partnerFound: false,
      }),
    ).toBeNull();
  });
});