import { describe, expect, it } from "vitest";
import { maskVinForDemo } from "@/lib/demo-vin-mask";
import { formatDealerCoverVin } from "@/lib/pdf-dealer-section-cover";

describe("maskVinForDemo", () => {
  it("masks the last 6 characters of a 17-char VIN", () => {
    expect(maskVinForDemo("WDD2130011AZ00141")).toBe("WDD2130011AXXXXXX");
    expect(maskVinForDemo("wba vl12080vz00001")).toBe("WBAVL12080VXXXXXX");
  });

  it("leaves incomplete VIN unchanged", () => {
    expect(maskVinForDemo("WDD213")).toBe("WDD213");
    expect(maskVinForDemo("")).toBe("");
  });
});

describe("formatDealerCoverVin demo mask", () => {
  it("masks only when asked", () => {
    expect(formatDealerCoverVin("WBAVL120X0VZ00131")).toBe("WBAVL120X0VZ00131");
    expect(formatDealerCoverVin("WBAVL120X0VZ00131", { maskDemo: true })).toBe("WBAVL120X0VXXXXXX");
  });
});
