import { describe, expect, it } from "vitest";
import {
  getOutvinHistoryTypesToProbe,
  isOutvinOfficialHistoryType,
  outvinHistoryTypeLabel,
  OUTVIN_OFFICIAL_HISTORY_TYPES,
} from "@/lib/outvin-official-types";

describe("outvin official history types", () => {
  it("accepts only swagger types 1 and 2", () => {
    expect(isOutvinOfficialHistoryType(1)).toBe(true);
    expect(isOutvinOfficialHistoryType(2)).toBe(true);
    expect(isOutvinOfficialHistoryType(3)).toBe(false);
  });

  it("labels known types", () => {
    expect(outvinHistoryTypeLabel(1)).toBe("service history");
    expect(outvinHistoryTypeLabel(2)).toBe("carfax");
    expect(outvinHistoryTypeLabel(9)).toMatch(/unsupported/);
  });

  it("probe list matches constants", () => {
    expect(getOutvinHistoryTypesToProbe()).toEqual([...OUTVIN_OFFICIAL_HISTORY_TYPES]);
  });
});