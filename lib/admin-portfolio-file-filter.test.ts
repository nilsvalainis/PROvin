import { describe, expect, it } from "vitest";
import {
  isAdminPortfolioImageFile,
  isAdminPortfolioPickerFile,
} from "@/lib/admin-portfolio-file-filter";

describe("isAdminPortfolioImageFile", () => {
  it("accepts image mime and common extensions", () => {
    expect(isAdminPortfolioImageFile({ type: "image/png", name: "x.bin" })).toBe(true);
    expect(isAdminPortfolioImageFile({ type: "", name: "photo.heic" })).toBe(true);
  });

  it("rejects pdf", () => {
    expect(isAdminPortfolioImageFile({ type: "application/pdf", name: "a.pdf" })).toBe(false);
  });
});

describe("isAdminPortfolioPickerFile", () => {
  it("accepts pdf for file picker path", () => {
    expect(isAdminPortfolioPickerFile({ type: "application/pdf", name: "a.pdf" })).toBe(true);
  });
});