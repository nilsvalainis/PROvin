import { applyIrissOrderRangeEdit } from "@/lib/iriss-order-range-fields";
import { emptyIrissPasutijums } from "@/lib/iriss-pasutijumi-types";
import { describe, expect, it } from "vitest";
import { listingExtrasI, LV_VAT_RATE } from "@/lib/iriss-listings-cost";
import { emptyIrissCriteria, emptyIrissCriteriaFilter, irissCriteriaValue } from "@/lib/iriss-criteria-types";
import {
  MARKETPLACE_EXTRA_RANGE_MESSAGE,
  MARKETPLACE_STRICT_FIELD_LABELS,
  marketplaceExtraRangeMissing,
  marketplaceMissingExtraRangeMessage,
  marketplaceMissingFieldsMessage,
  marketplaceOrderHasFetchBounds,
  marketplacePriceBoundsFromBudget,
  marketplaceQueryFromOrder,
  marketplaceStrictMissingFields,
  marketplaceTooBroadSkipReason,
  marketplaceVehicleMatchesOrder,
} from "@/lib/marketplace/query-from-order";

/** Noklusējuma izmaksas, Margin formula kā `listingMaxBid` (I × 1,21). */
const searchBound = (budget: number) => Math.round(budget - listingExtrasI() * (1 + LV_VAT_RATE));

describe("Nils 31.10: mobile.de cenas griesti no budžeta", () => {
  it("budžets mīnus 2 000 €: 5 000 -> 3 000, 15 000 -> 13 000, 20 000 -> 18 000", () => {
    expect(marketplacePriceBoundsFromBudget({ from: null, to: 5000 }).to).toBe(3000);
    expect(marketplacePriceBoundsFromBudget({ from: null, to: 15000 }).to).toBe(13000);
    expect(marketplacePriceBoundsFromBudget({ from: 10000, to: 20000 }).to).toBe(18000);
    expect(marketplacePriceBoundsFromBudget({ from: null, to: 15000 }).from).toBe(8300);
    expect(marketplacePriceBoundsFromBudget({ from: null, to: 1500 })).toEqual({ from: null, to: null });
  });
});

describe("marketplaceQueryFromOrder", () => {
  it("reads make/model/years/km/price/fuel/gearbox from the order form", () => {
    const q = marketplaceQueryFromOrder({
      brandModel: "Volvo XC60",
      productionYears: "2018-2020",
      maxMileage: "140000",
      totalBudget: "22000 €",
      engineType: "Dīzelis",
      transmission: "Automāts",
    });
    expect(q.make).toBe("Volvo");
    expect(q.model).toBe("XC60");
    expect(q.yearFrom).toBe(2018);
    expect(q.yearTo).toBe(2020);
    expect(q.mileageTo).toBe(140000);
    // Nils 31.10: budžets - 2 000 €; no 55 %.
    expect(q.priceTo).toBe(20000);
    expect(q.priceFrom).toBe(12100);
    expect(q.fuel).toMatch(/dīzel|diesel/i);
    expect(q.gearbox).toMatch(/autom|automatic/i);
    expect(q.vehicleCategory).toBe("car");
    expect(q.features).toEqual([]);
  });

  it("keeps passenger-car category for orders even with a van body", () => {
    const q = marketplaceQueryFromOrder({
      brandModel: "Mercedes-Benz Sprinter",
      productionYears: "2020-2026",
      maxMileage: "180000",
      totalBudget: "20000-40000",
      bodyType: "Furgons H2L4",
    });
    expect(q.vehicleCategory).toBe("car");
    expect(marketplaceOrderHasFetchBounds({
      brandModel: "Mercedes-Benz Sprinter",
      productionYears: "2020-2026",
      maxMileage: "180000",
      totalBudget: "20000-40000",
      bodyType: "Furgons H2L4",
    })).toBe(true);
  });

  it("prefers structured IrissCriteriaV1 when the form filter is on", () => {
    const filter = emptyIrissCriteriaFilter("flt-1", "Filtrs 1");
    filter.enabled = true;
    filter.useForm = true;
    filter.make = irissCriteriaValue(["BMW"]);
    filter.models = irissCriteriaValue(["X5"]);
    filter.yearFrom = irissCriteriaValue(2017);
    filter.yearTo = irissCriteriaValue(2019);
    filter.mileageTo = irissCriteriaValue(160000);
    filter.budgetTo = irissCriteriaValue(25000);
    filter.fuel = irissCriteriaValue([{ group: "diesel" }]);
    filter.gearbox = irissCriteriaValue([{ group: "automatic" }]);
    const criteria = emptyIrissCriteria();
    criteria.filters = [filter];
    const q = marketplaceQueryFromOrder({ brandModel: "Ignored Car", criteria });
    expect(q).toMatchObject({
      make: "BMW",
      model: "X5",
      yearFrom: 2017,
      yearTo: 2019,
      mileageTo: 160000,
      priceTo: 23000,
      fuel: "diesel",
      gearbox: "automatic",
    });
  });

  it("aizpildīti, bet nepareizi lauki: «Izlabo», nevis «Aizpildi»", () => {
    const inverted = marketplaceStrictMissingFields(
      applyIrissOrderRangeEdit(applyIrissOrderRangeEdit({ ...emptyIrissPasutijums("t", "2026-12-26T10:00:00.000Z"), brandModel: "Volvo XC60", totalBudget: "20000" }, "yearFrom", "2022", 1), "yearTo", "2015", 2),
    );
    expect(inverted).toEqual(["gadi (no lielāks par līdz)"]);
    expect(marketplaceMissingFieldsMessage(inverted)).toBe("Ielādēt nav iespējams. Izlabo: gadi (no lielāks par līdz).");
    expect(marketplaceMissingFieldsMessage(["marka", ...inverted])).toBe("Ielādēt nav iespējams. Aizpildi: marka. Izlabo: gadi (no lielāks par līdz).");
  });

  it("does not treat an empty or one-sided order as fetchable", () => {
    expect(marketplaceOrderHasFetchBounds({ brandModel: "" })).toBe(false);
    expect(marketplaceOrderHasFetchBounds({ brandModel: "Volvo XC60" })).toBe(false);
    expect(MARKETPLACE_STRICT_FIELD_LABELS).toMatchObject({
      yearFrom: "gadi no",
      yearTo: "gadi līdz",
    });
    expect(marketplaceStrictMissingFields({ brandModel: "Volvo XC60" })).toEqual(
      expect.arrayContaining(["cena no", "cena līdz", "gadi no", "gadi līdz"]),
    );
    expect(marketplaceStrictMissingFields({ brandModel: "Volvo XC60" }).join(",")).not.toMatch(
      /nobraukums|tilpums|jauda/,
    );
    expect(marketplaceExtraRangeMissing({ brandModel: "Volvo XC60" })).toBe(true);
    expect(marketplaceMissingFieldsMessage(["cena līdz", "gadi līdz"])).toBe(
      "Ielādēt nav iespējams. Aizpildi: cena līdz, gadi līdz.",
    );
    expect(marketplaceMissingExtraRangeMessage(true)).toBe(MARKETPLACE_EXTRA_RANGE_MESSAGE);
    expect(marketplaceTooBroadSkipReason({ brandModel: "Volvo XC60" })).toContain(MARKETPLACE_EXTRA_RANGE_MESSAGE);
    expect(marketplaceTooBroadSkipReason({ brandModel: "Volvo XC60" })).toContain("gadi līdz");
  });

  it("requires make, model, price from-to, years from-to and one extra range", () => {
    const full = {
      brandModel: "Volvo XC60",
      productionYears: "2018-2020",
      maxMileage: "150000",
      totalBudget: "10000-25000",
    };
    expect(marketplaceOrderHasFetchBounds(full)).toBe(true);
    expect(marketplaceStrictMissingFields(full)).toEqual([]);
    expect(
      marketplaceOrderHasFetchBounds({
        brandModel: "Volvo XC60",
        productionYears: "2018-2020",
        totalBudget: "10000-25000",
      }),
    ).toBe(false);
    expect(
      marketplaceStrictMissingFields({
        brandModel: "Volvo XC60",
        productionYears: "2018-2020",
        totalBudget: "10000-25000",
      }),
    ).toEqual([]);
    expect(
      marketplaceExtraRangeMissing({
        brandModel: "Volvo XC60",
        productionYears: "2018-2020",
        totalBudget: "10000-25000",
      }),
    ).toBe(true);
    expect(
      marketplaceTooBroadSkipReason({
        brandModel: "Volvo XC60",
        productionYears: "2018-2020",
        totalBudget: "10000-25000",
      }),
    ).toBe(`par plāši kritēriji. ${MARKETPLACE_EXTRA_RANGE_MESSAGE}`);
    expect(
      marketplaceOrderHasFetchBounds({
        brandModel: "Volvo XC60",
        productionYears: "2018-2020",
        totalBudget: "10000-25000",
        engineType: "2.0 140 kW",
      }),
    ).toBe(true);
  });
});

describe("marketplaceVehicleMatchesOrder", () => {
  const order = {
    brandModel: "Volvo XC60",
    productionYears: "2018-2020",
    maxMileage: "150000",
    totalBudget: "10000-25000",
    engineType: "diesel",
    transmission: "automatic",
  };

  it("keeps a fitting listing and drops year/price misses", () => {
    const fit = {
      title: "Volvo XC60 D4",
      manufacturer: "Volvo",
      year: "2019",
      mileageKm: 90000,
      fuel: "Diesel",
      transmission: "Automatic",
      priceCurrent: 18900,
    };
    expect(marketplaceVehicleMatchesOrder(fit, order)).toBe(true);
    expect(marketplaceVehicleMatchesOrder({ ...fit, year: "2023" }, order)).toBe(false);
    expect(marketplaceVehicleMatchesOrder({ ...fit, priceCurrent: 40000 }, order)).toBe(false);
    expect(marketplaceVehicleMatchesOrder({ ...fit, title: "BMW X5", manufacturer: "BMW" }, order)).toBe(false);
  });

  it("still matches a listing when only price-to is set", () => {
    const loose = {
      brandModel: "Volvo XC60",
      productionYears: "2018-2020",
      maxMileage: "150000",
      totalBudget: "25000",
    };
    // Nils 30.10: cena no = 55 % no budžeta, tāpēc šim pasūtījumam robežas jau ir.
    expect(marketplaceOrderHasFetchBounds(loose)).toBe(true);
    expect(
      marketplaceVehicleMatchesOrder(
        {
          title: "Volvo XC60 D4",
          manufacturer: "Volvo",
          year: "2019",
          mileageKm: 90000,
          priceCurrent: 18900,
        },
        loose,
      ),
    ).toBe(true);
  });
});

describe("Meklēšanas valstis (Nils 28.10)", () => {
  it("vienmēr Vācija, Nīderlande, Beļģija - arī ja vecajā pasūtījumā ierakstīts cits", async () => {
    const { buildAutoscout24SearchUrl } = await import("@/lib/marketplace/search-urls");
    const q = marketplaceQueryFromOrder({ brandModel: "Volvo XC60", totalBudget: "20000", productionYears: "2015", preferredCountries: "LT" });
    expect(q.countries).toEqual(["DE", "NL", "BE"]);
    expect(new URL(buildAutoscout24SearchUrl(q)).searchParams.get("cy")).toBe("D,NL,B");
  });
});
