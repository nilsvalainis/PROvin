import { describe, expect, it } from "vitest";
import { adminListMatchesSearchQuery, compactSearchToken, foldSearchText } from "@/lib/admin-list-search";

describe("adminListMatchesSearchQuery", () => {
  it("garumzīmes, lielie/mazie burti, vairāki vārdi", () => {
    const hay = "Anna Bērziņa VW Golf";
    expect(adminListMatchesSearchQuery(hay, "berzina")).toBe(true);
    expect(adminListMatchesSearchQuery(hay, "škoda")).toBe(false);
    expect(adminListMatchesSearchQuery(hay, "ANNA GOLF")).toBe(true);
    expect(adminListMatchesSearchQuery(hay, "golf anna")).toBe(true);
  });

  it("daļējs VIN un numurzīme", () => {
    expect(
      adminListMatchesSearchQuery("Audi A6", "386752", { vin: "WVWZZZ1JZ3W386752" }),
    ).toBe(true);
    expect(
      adminListMatchesSearchQuery("VW Passat", "ab1234", { plate: "AB-1234" }),
    ).toBe(true);
    expect(adminListMatchesSearchQuery("VW Passat", "ab-12", { plate: "AB-1234" })).toBe(true);
  });

  it("compactHay: atstarpes markā ignorētas", () => {
    const hay = "Mercedes-Benz E 350";
    expect(adminListMatchesSearchQuery(hay, "e350", { compactHay: true })).toBe(true);
    expect(adminListMatchesSearchQuery(hay, "E 350", { compactHay: true })).toBe(true);
  });

  it("foldSearchText un compactSearchToken", () => {
    expect(foldSearchText("Škoda")).toBe("skoda");
    expect(compactSearchToken("AB-1234")).toBe("ab1234");
  });
});