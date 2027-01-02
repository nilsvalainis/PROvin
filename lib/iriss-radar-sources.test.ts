import { describe, expect, it } from "vitest";
import { emptyIrissCriteria, irissCriteriaValue } from "@/lib/iriss-criteria-types";
import { applyListingEntryFilter } from "@/lib/iriss-listings-search-filter";
import { buildIrissListingSources } from "@/lib/iriss-listings-sources";
import { irissScanSourceRows } from "@/lib/iriss-scan-listings";

const LINK =
  "https://www.auto1.com/en/app/merchant/cars?channel=24h&fuelTypes=diesel&manufacturers=Volvo&powerUnit=kw&regFrom=2010&regTo=2017&priceMin=3000&priceMax=13000&powerFrom=100&powerTo=130";

function radarSource(name: string, budgetTo: number | null) {
  const criteria = emptyIrissCriteria();
  if (budgetTo != null) criteria.filters[0]!.budgetTo = irissCriteriaValue(budgetTo, "", "form");
  const row = { id: "86541e4a-878e-4269-bcad-9f277e9cee89", brandModel: name, listingLinkAuto1: [LINK], criteria };
  return buildIrissListingSources(irissScanSourceRows([row as unknown as Parameters<typeof irissScanSourceRows>[0][number]]))[0]!;
}

const v60 = { platform: "auto1", manufacturer: "Volvo", title: "V60 2.0 D3", fuel: "Diesel", powerKw: "100", firstRegistration: "2013-06-01", priceBuyNow: 12_500 };

describe("radara nosaukums un cena", () => {
  it("brīvs nosaukums ar dzinēju neizmet auto, kas atbilst saitei", () => {
    const src = radarSource("Volvo 2.0D 5 cil. (radars A)", 13_000);
    expect(applyListingEntryFilter([v60, { ...v60, manufacturer: "Audi", title: "A4 2.0 TDI" }], src)).toEqual([v60]);
  });

  it("īsts modelis nosaukumā paliek filtrs", () => {
    expect(applyListingEntryFilter([v60], radarSource("Volvo XC90", 13_000))).toEqual([]);
  });

  it("radara cenai neatņem importa izmaksas", () => {
    expect(new URL(radarSource("Volvo 2.0D", 13_000).sourceUrl).searchParams.get("priceMax")).toBe("13000");
    expect(applyListingEntryFilter([{ ...v60, priceBuyNow: 13_500 }], radarSource("Volvo 2.0D", 13_000))).toEqual([]);
  });
});
