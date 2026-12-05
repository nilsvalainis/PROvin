import { describe, expect, it } from "vitest";
import {
  carfaxDateToLv,
  carfaxDigits,
  carfaxNumberLv,
  carfaxTextLines,
  looksLikeCarfaxReport,
  splitCarfaxComponents,
} from "@/lib/carfax-report-parse";

describe("carfaxDigits", () => {
  it("strips non-digit separators", () => {
    expect(carfaxDigits("235,525")).toBe("235525");
    expect(carfaxDigits("93 419")).toBe("93419");
    expect(carfaxDigits("")).toBe("");
  });
});

describe("carfaxDateToLv", () => {
  it("normalizes common CARFAX date formats", () => {
    expect(carfaxDateToLv("2024-03-15")).toBe("15.03.2024");
    expect(carfaxDateToLv("3/2024")).toBe("03.2024");
    expect(carfaxDateToLv("2024-03")).toBe("03.2024");
    expect(carfaxDateToLv("2019")).toBe("2019");
  });

  it("passes through unknown formats", () => {
    expect(carfaxDateToLv("invalid")).toBe("invalid");
  });
});

describe("carfaxNumberLv", () => {
  it("formats thousands with spaces and decimal comma", () => {
    expect(carfaxNumberLv("1,995 kg")).toBe("1 995 kg");
    expect(carfaxNumberLv("5.1 l/100km")).toBe("5,1 l/100km");
  });
});

describe("carfaxTextLines", () => {
  it("drops browser header/footer noise", () => {
    const raw = `11/9/26, 9:31 PM CARFAX Vehicle History Report
Quick check
https://www.carfax.eu/vhr?id=demo
`;
    const lines = carfaxTextLines(raw);
    expect(lines.some((l) => l.includes("https://"))).toBe(false);
    expect(lines).toContain("Quick check");
  });
});

describe("looksLikeCarfaxReport", () => {
  it("requires CARFAX markers together", () => {
    expect(looksLikeCarfaxReport("CARFAX Vehicle History Report\nQuick check")).toBe(true);
    expect(looksLikeCarfaxReport("Some other PDF")).toBe(false);
  });
});

describe("splitCarfaxComponents", () => {
  it("splits glued CamelCase component tokens", () => {
    expect(splitCarfaxComponents("FrontBumperLeft")).toEqual(["Front", "Bumper", "Left"]);
    expect(splitCarfaxComponents("")).toEqual([]);
  });
});