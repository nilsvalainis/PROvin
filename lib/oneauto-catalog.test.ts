import { describe, expect, it } from "vitest";
import {
  ONEAUTO_DEFAULT_PRODUCT_IDS,
  ONEAUTO_PRODUCTS,
  ONEAUTO_SERVICE_TIMELINE_MAX,
  ONEAUTO_SOFT_COOLDOWN_MS,
  buildOneautoDisplay,
  formatOneautoCostEur,
  oneautoChargedCostCents,
  oneautoPayloadIsPending,
  oneautoPayloadPrimaryMessage,
  oneautoProductStatusLabel,
  oneautoProductsCostCents,
  oneautoProductsInSoftCooldown,
  oneautoResultTone,
  oneautoSelectedHaveProblem,
  composeOneautoServiceWorks,
  oneautoOdometerToKm,
  oneautoPayloadIsApiUnavailable,
  oneautoPayloadIsNoData,
  oneautoPayloadIsServiceNotEnabled,
  oneautoServiceHistoryIsEmpty,
  padOneautoKvRows,
  padOneautoServiceRows,
  parseOneautoProductIds,
} from "@/lib/oneauto-catalog";

describe("OneAuto katalogs", () => {
  it("produktu paskaidrojumi adminā ir latviski (QA 03.12)", () => {
    for (const p of ONEAUTO_PRODUCTS) {
      expect(p.hint).not.toMatch(/\b(Engine|Trim|Colou?rs?|Factory|Options|Codes|Dealer|Service|Records)\b/);
    }
    expect(ONEAUTO_PRODUCTS.find((p) => p.id === "oe_service_history")?.hint).toBe("Dīlera servisa ieraksti");
  });

  it("summē atzīmēto produktu cenas", () => {
    expect(oneautoProductsCostCents(["oe_build_sheet", "oe_service_history"])).toBe(495);
    expect(formatOneautoCostEur(495)).toBe("€4.95");
  });

  it("tukšām tabulām atstāj vienu rindu", () => {
    expect(padOneautoKvRows([])).toEqual([{ label: "", value: "" }]);
    expect(padOneautoServiceRows([])[0]?.date).toBe("");
  });

  it("atlasa tikai zināmos produktu id", () => {
    expect(parseOneautoProductIds(["vin_decoder", "nope", "vin_decoder"])).toEqual(["vin_decoder"]);
    expect(parseOneautoProductIds(["oe_unknown_product", "oe_service_history"])).toEqual([
      "oe_service_history",
    ]);
    expect(ONEAUTO_DEFAULT_PRODUCT_IDS).toEqual(["oe_service_history"]);
  });

  it("VIN Decoder (€0.18) sauc Cartell, Ezyvin OE VIN Lookup ir atsevišķs produkts", () => {
    const decoder = ONEAUTO_PRODUCTS.find((p) => p.id === "vin_decoder");
    expect(decoder?.path).toBe("/cartell/vindecoder");
    expect(decoder?.priceCents).toBe(18);
    const oeLookup = ONEAUTO_PRODUCTS.find((p) => p.id === "oe_vin_lookup");
    expect(oeLookup?.path).toBe("/ezyvin/vinlookup/");
    expect(oeLookup?.priceCents).toBe(36);
    expect(ONEAUTO_DEFAULT_PRODUCT_IDS).not.toContain("vin_decoder");
    expect(ONEAUTO_DEFAULT_PRODUCT_IDS).not.toContain("oe_vin_lookup");
  });

  it("Cartell VIN Decoder atbilde nonāk dzinēja / identifikācijas rindās", () => {
    const display = buildOneautoDisplay({
      vin_decoder: {
        success: true,
        result: {
          manufacturer_desc: "VAUXHALL",
          model_range_desc: "CROSSLAND",
          derivative_desc: "1.2 TURBO SE 5dr",
          fuel_type_desc: "PETROL",
          transmission_desc: "MANUAL",
          manufactured_year: 2022,
        },
      },
    });
    const text = display.powertrain.map((r) => `${r.label}: ${r.value}`).join("\n");
    expect(text).toMatch(/manufacturer desc: VAUXHALL/);
    expect(text).toMatch(/fuel type desc: PETROL/);
    // 24.11: VIN Decoder `manufactured_year` (VIN 10. pozīcija) netiek rādīts - ražošanas datums tikai no OE.
    expect(text).not.toMatch(/manufactured year/);
  });

  it("VIN Decoder kārba netiek rādīta - tā nāk no VIN šablona, ne no auto (27.11)", () => {
    // Jeep Grand Cherokee 2014: dīlera ierakstā «Replace 8 Speed Automatic», VIN Decoder - «MANUAL».
    const display = buildOneautoDisplay({
      vin_decoder: {
        success: true,
        result: {
          manufacturer_desc: "JEEP",
          model_range_desc: "GRAND CHEROKEE",
          derivative_desc: "CRD",
          fuel_type_desc: "DIESEL",
          transmission_desc: "MANUAL",
          manufactured_year: 2022,
        },
      },
    });
    const text = display.powertrain.map((r) => `${r.label}: ${r.value}`).join("\n");
    expect(text).toMatch(/fuel type desc: DIESEL/);
    expect(text).not.toMatch(/transmission/i);
    expect(text).not.toMatch(/MANUAL/);
  });

  it("OE VIN Lookup kārba paliek", () => {
    const display = buildOneautoDisplay({
      oe_vin_lookup: {
        result: { oem_transmission_type_desc: "Automatic Transmission (GA8HP-50X)", oem_fuel_type_desc: "Petrol" },
      },
    });
    const text = display.powertrain.map((r) => `${r.label}: ${r.value}`).join("\n");
    expect(text).toMatch(/GA8HP-50X/);
  });

  it("OE Build Sheet (Europe) sauc oficiālo asinhrono /v2 ceļu", () => {
    expect(ONEAUTO_PRODUCTS.find((p) => p.id === "oe_build_sheet")?.path).toBe(
      "/oneauto/oebuildsheeteuropefromvin/v2",
    );
  });

  it("izvelk servisa laika skalu un komplektāciju no OneAuto JSON", () => {
    const display = buildOneautoDisplay({
      oe_build_sheet: {
        result: {
          options: [{ name: "Panoramic roof", code: "PR3L" }],
          engine: "2.0 TDI",
        },
      },
      oe_service_history: {
        result: {
          service_events: [
            {
              date_of_service_event: "2019-10-21",
              mileage_observed: 69343,
              service_provider: "premier Service Centre",
              service_actions: ["Engine: oil and filter change."],
            },
          ],
        },
      },
    });
    expect(display.serviceTimeline[0]?.date).toBe("21.10.2019");
    expect(display.serviceTimeline[0]?.odometer).toBe("69343");
    expect(display.serviceTimeline[0]?.place).toBe("Premier Service Centre");
    expect(display.equipment.some((r) => /Panoramic|PR3L/i.test(`${r.label} ${r.value}`))).toBe(true);
    expect(display.powertrain.some((r) => /2\.0 TDI/.test(r.value))).toBe(true);
  });

  it("lasa oficiālos Europe Build Sheet factory_code / factory_desc laukus", () => {
    const display = buildOneautoDisplay({
      oe_build_sheet: {
        success: true,
        result: {
          oem_colour_desc: "Mineral-weiss metallic (A96)",
          oem_interior_trim_desc: "Leather",
          options: [
            {
              factory_code: "S403A",
              factory_desc: "Glass roof, electrical",
              additional_desc: "Panorama",
            },
          ],
        },
      },
    });
    expect(display.equipment.some((r) => r.label === "S403A" && /Glass roof/i.test(r.value))).toBe(true);
    expect(display.equipment.some((r) => /Panorama/i.test(r.value))).toBe(true);
    expect(display.powertrain.some((r) => /Mineral-weiss/i.test(r.value))).toBe(true);
  });

  it("202 un request_id bez result ir pending, ne gatavi dati", () => {
    expect(oneautoPayloadIsPending(202, { success: true, request_id: "abc" })).toBe(true);
    expect(oneautoPayloadIsPending(200, { success: true, request_id: "abc" })).toBe(true);
    expect(
      oneautoPayloadIsPending(200, {
        success: true,
        result: { vehicle_identification_number: "X", service_events: [] },
      }),
    ).toBe(false);
  });

  it("OEM no-data ziņa nav tīkla kļūda", () => {
    const payload = {
      success: false,
      error: "There is no data available for this vehicle identification number. You have not been charged.",
    };
    expect(oneautoPayloadIsNoData(payload)).toBe(true);
    expect(oneautoServiceHistoryIsEmpty(payload)).toBe(true);
    expect(oneautoPayloadIsNoData(null, JSON.stringify(payload))).toBe(true);
    expect(oneautoPayloadPrimaryMessage(payload)).toMatch(/no data available/i);
    expect(oneautoResultTone({ ok: false, error: "no_data", payload })).toBe("problem");
    expect(oneautoProductStatusLabel({ ok: false, error: "no_data", payload })).toBe(
      "nav datu (nav iekasēts)",
    );
    expect(
      oneautoProductStatusLabel({ ok: false, error: "no_data", payload, fallback: "vin_scan" }),
    ).toBe("nav datu (nav iekasēts) · fallback: lokālais VIN dekodējums");
  });

  it("no_data un kļūdas produktus neiekasē un neslēpj sarkanajā kopsavilkumā", () => {
    const noData = {
      vin_decoder: {
        ok: false,
        error: "no_data",
        payload: {
          success: false,
          error:
            "There is no data available for this vehicle identification number. You have not been charged.",
        },
      },
    };
    expect(oneautoChargedCostCents(["vin_decoder"], noData)).toBe(0);
    expect(formatOneautoCostEur(0)).toBe("€0.00");
    expect(oneautoSelectedHaveProblem(["vin_decoder"], noData)).toBe(true);
    expect(
      oneautoChargedCostCents(["vin_decoder", "oe_service_history"], {
        ...noData,
        oe_service_history: {
          ok: true,
          payload: { success: true, result: { service_events: [{ date: "2020-01-01" }] } },
        },
      }),
    ).toBe(300);
    expect(
      oneautoResultTone({
        ok: true,
        payload: {
          success: false,
          error:
            "There is no data available for this vehicle identification number. You have not been charged.",
        },
      }),
    ).toBe("problem");
    expect(oneautoResultTone({ ok: true, payload: { success: true, make: "BMW" } })).toBe("ok");
    expect(oneautoProductStatusLabel({ ok: true, payload: { success: true } })).toBe("ielādēts");
    expect(oneautoResultTone({ ok: false, error: "upstream_error" })).toBe("problem");
  });

  it("24h mīkstais cooldown attiecas tikai uz veiksmīgiem produktiem", () => {
    const fetchedAt = "2026-10-14T16:00:00.000Z";
    const now = Date.parse(fetchedAt) + 60 * 60 * 1000;
    const results = {
      vin_decoder: { ok: false, error: "no_data" as const, payload: { success: false } },
      oe_service_history: { ok: true, payload: { success: true } },
    };
    expect(
      oneautoProductsInSoftCooldown(
        ["vin_decoder", "oe_service_history"],
        results,
        fetchedAt,
        now,
      ),
    ).toEqual(["oe_service_history"]);
    expect(
      oneautoProductsInSoftCooldown(
        ["vin_decoder", "oe_service_history"],
        results,
        fetchedAt,
        Date.parse(fetchedAt) + ONEAUTO_SOFT_COOLDOWN_MS + 1,
      ),
    ).toEqual([]);
  });

  it("Build Sheet v2 Accepted (bez request_id) ir pending un jāpollē", () => {
    expect(
      oneautoPayloadIsPending(202, {
        success: true,
        result: {
          function: "OE Build Sheet Europe From VIN",
          status: "Accepted",
          message: "poll this method until a non-202 result is returned",
        },
      }),
    ).toBe(true);
  });

  it("Build Sheet API-not-available ir OEM atbilde, ne 502", () => {
    const payload = {
      success: false,
      result: {
        error: "Requested API is not available. Please contact support at help@oneautoapi.com for assistance",
      },
    };
    expect(oneautoPayloadIsApiUnavailable(payload)).toBe(true);
    expect(oneautoPayloadIsNoData(payload)).toBe(false);
    expect(oneautoPayloadIsServiceNotEnabled(payload)).toBe(false);
    expect(oneautoPayloadIsApiUnavailable(null, JSON.stringify(payload))).toBe(true);
  });

  it("Your Plan slēdzis OFF ir atsevišķs no neesoša ceļa", () => {
    const payload = {
      success: false,
      result: {
        error:
          "The requested service has not been enabled. It can be enabled in the 'Your Plan' section when logged into the One Auto API website.",
      },
    };
    expect(oneautoPayloadIsServiceNotEnabled(payload)).toBe(true);
    expect(oneautoPayloadIsApiUnavailable(payload)).toBe(false);
  });

  it("tukšs service_events ir derīga tukša atbilde", () => {
    expect(
      oneautoServiceHistoryIsEmpty({
        success: true,
        result: { vehicle_identification_number: "X", service_events: [] },
      }),
    ).toBe(true);
  });

  it("sadalā darbus pēc semikola un ISO datumu pārvērš DD.MM.YYYY", () => {
    const display = buildOneautoDisplay({
      oe_service_history: {
        result: {
          service_events: [
            {
              date_of_service_event: "2020-12-23",
              mileage_observed: 142220,
              service_actions: "End fitting 2 sides install acc.; Actie uitgevoerd. Mvg, Inge.",
            },
          ],
        },
      },
    });
    expect(display.serviceTimeline[0]?.date).toBe("23.12.2020");
    expect(display.serviceTimeline[0]?.works).toContain("End fitting 2 sides install acc.");
    expect(display.serviceTimeline[0]?.works).toContain("Actie uitgevoerd. Mvg, Inge.");
    expect(display.serviceTimeline[0]?.works).not.toContain(";");
  });

  it("pārrēķina jūdzes un pievieno servisa tipu, ja tas nav vispārīgs", () => {
    expect(oneautoOdometerToKm("43000", "miles")).toBe("69202");
    expect(oneautoOdometerToKm("69343", "km")).toBe("69343");
    expect(composeOneautoServiceWorks("Engine: oil and filter change.", "service")).toBe(
      "Engine: oil and filter change.",
    );
    expect(composeOneautoServiceWorks("Airbag campaign.", "recall")).toBe("recall: Airbag campaign.");
    const display = buildOneautoDisplay({
      oe_service_history: {
        result: {
          service_events: [
            {
              date_of_service_event: "2019-10-21",
              mileage_observed: 43000,
              mileage_unit: "miles",
              service_provider: "Premier Service Centre, Leicester, United Kingdom",
              service_type: "warranty",
              service_actions: ["Campaign 12. Update."],
            },
          ],
        },
      },
    });
    expect(display.serviceTimeline[0]?.odometer).toBe("69202");
    expect(display.serviceTimeline[0]?.works).toMatch(/warranty/i);
    expect(display.serviceTimeline[0]?.place).toContain("Premier");
  });

  it("lasa workshop remarks un VIN decoder laukus", () => {
    const display = buildOneautoDisplay({
      vin_decoder: {
        result: {
          oem_engine_desc: "EB2ADTS",
          oem_transmission_type_desc: "automatic",
          power_kw: 96,
        },
      },
      oe_service_history: {
        result: {
          workshop_remarks: [
            {
              date: "2024-03-12",
              mileage: 41200,
              remark: "Warranty inspection.",
            },
          ],
        },
      },
    });
    expect(display.serviceTimeline[0]?.date).toBe("12.03.2024");
    expect(display.serviceTimeline[0]?.works).toMatch(/Warranty/);
    expect(display.powertrain.some((r) => r.value === "EB2ADTS")).toBe(true);
  });

  it("nesagriež garu OE servisa vēsturi pie 80 ierakstiem", () => {
    const events = Array.from({ length: 90 }, (_, i) => ({
      date_of_service_event: `2024-01-${String((i % 28) + 1).padStart(2, "0")}`,
      mileage_observed: 1000 + i * 250,
      service_actions: [i % 9 === 0 ? "Engine oil change" : "Inspection"],
    }));
    const display = buildOneautoDisplay({
      oe_service_history: { result: { service_events: events } },
    });
    expect(ONEAUTO_SERVICE_TIMELINE_MAX).toBeGreaterThanOrEqual(90);
    expect(display.serviceTimeline).toHaveLength(90);
    expect(display.serviceTimeline.some((ev) => /Engine oil/i.test(ev.works))).toBe(true);
  });
});
