import { describe, expect, it } from "vitest";
import { mapOutvinEquipmentFromPayload, mapOutvinVehicleJsonToInfo } from "@/lib/outvin-dealer-map";

const VIN = "TESTVIN00000000001";

describe("mapOutvinVehicleJsonToInfo", () => {
  it("reads nested vehicle fields and normalizes VIN", () => {
    const payload = {
      data: {
        vehicle: {
          vin: ` ${VIN} `,
          model: "Test Hatch",
          modelSeries: "Gen1",
        },
      },
    };
    const info = mapOutvinVehicleJsonToInfo(payload, "FALLBACK0000001");
    expect(info.vinCode).toBe(VIN);
    expect(info.model).toBe("Test Hatch");
  });

  it("uses fallback VIN when missing", () => {
    const info = mapOutvinVehicleJsonToInfo({}, VIN);
    expect(info.vinCode).toBe(VIN);
  });
});

describe("mapOutvinEquipmentFromPayload", () => {
  it("collects equipment lines from arrays", () => {
    const payload = {
      data: {
        equipment: [
          { code: "ABS", description: "Brakes" },
          "Sunroof package",
        ],
      },
    };
    const lines = mapOutvinEquipmentFromPayload(payload);
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.some((l) => /ABS|Sunroof/i.test(l.code + l.description))).toBe(true);
  });

  it("returns empty for junk input", () => {
    expect(mapOutvinEquipmentFromPayload(null)).toEqual([]);
  });
});