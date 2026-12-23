import { describe, expect, it } from "vitest";
import { cleanVinPreviewItems, isPreviewVin, mergeVinPreviewItems, parseVinPreviewLine, vinPreviewTestRequested } from "@/lib/vin-preview";
import { getVinPreviewCopy } from "@/lib/vin-preview-copy";

describe("priekšskata dati", () => {
  it("vienu notikumu vairākos avotos nesummē: ņem lielāko skaitu, secība pēc veida", () => {
    expect(
      mergeVinPreviewItems(
        [{ type: "photos", count: 24 }, { type: "mileage", count: 5, from: 2019, to: 2021 }],
        [{ type: "mileage", count: 12, from: 2018, to: 2024 }],
      ),
    ).toEqual([
      { type: "mileage", count: 12, from: 2018, to: 2024 },
      { type: "photos", count: 24 },
    ]);
  });

  it("izmet nulles, svešus veidus un liekus laukus (VIN, avots, numurzīme)", () => {
    expect(
      cleanVinPreviewItems([
        { type: "damage", count: 0 },
        { type: "owners", count: 3 },
        { type: "service", count: 2.5 },
        { type: "auctions", count: 1, from: 2024, to: 2022, vin: "WVWZZZ3CZJE123456", source: "x", plate: "AB1234" },
        null,
      ]),
    ).toEqual([{ type: "auctions", count: 1, from: 2022, to: 2024 }]);
  });

  it("servera rinda: bojāta -> null; «found» bez ierakstiem nav «nav ierakstu»", () => {
    expect(parseVinPreviewLine("{")).toBeNull();
    expect(parseVinPreviewLine("null")).toBeNull();
    expect(parseVinPreviewLine('{"items":[]}')).toEqual({ items: [] });
    expect(parseVinPreviewLine('{"items":[],"state":"found"}')).toEqual({ items: [], state: "unavailable" });
    expect(parseVinPreviewLine('{"items":[],"state":"empty"}')).toEqual({ items: [], state: "empty" });
    expect(parseVinPreviewLine('{"items":[],"state":"kautkas"}')).toEqual({ items: [], state: "unavailable" });
  });

  it("tikai pilns VIN; numurzīme un nepilns VIN - nē", () => {
    expect(isPreviewVin("WVWZZZ3CZJE123456")).toBe(true);
    expect(isPreviewVin("AB1234")).toBe(false);
    expect(isPreviewVin("WVWZZZ3CZJE12345")).toBe(false);
    expect(isPreviewVin("WVWZZZ3CZJE12345O")).toBe(false);
  });

  it("testa slēdzis ar un bez garumzīmes", () => {
    expect(vinPreviewTestRequested(new URLSearchParams("priek%C5%A1skats"))).toBe(true);
    expect(vinPreviewTestRequested(new URLSearchParams("prieksskats=1"))).toBe(true);
    expect(vinPreviewTestRequested(new URLSearchParams("vin=1"))).toBe(false);
  });

  it("teksti 4 valodās: bez garās domuzīmes un avotu nosaukumiem", () => {
    const all = ["lv", "en", "ru", "de"].map((l) => JSON.stringify(getVinPreviewCopy(l)));
    expect(new Set(all).size).toBe(4);
    for (const text of all) expect(text).not.toMatch(/[—–]|autodna|carfax|carvertical|csdd|openlane|autobid|esyn/i);
  });
});
