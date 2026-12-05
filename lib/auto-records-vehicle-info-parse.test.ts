import { describe, expect, it } from "vitest";
import { parseOutvinVehicleInfoFromAutoRecordsText } from "@/lib/auto-records-vehicle-info-parse";

const SAMPLE = `
VEHICLE INFORMATION
VIN Code: WBYTEST0000000001
Model: Test Hatchback
Generation: F40
Type code: 1S31
Engine code: B38A15M0
Steering side: Left
Colour: Mystic-blau metallic (L0A07)
Interior: Leather Montana (PN6SW)
Transmission: Automatic
Series: 1

ODOMETER CHECK
`;

describe("parseOutvinVehicleInfoFromAutoRecordsText", () => {
  it("parses vehicle section until ODOMETER CHECK", () => {
    const info = parseOutvinVehicleInfoFromAutoRecordsText(SAMPLE);
    expect(info.vinCode).toBe("WBYTEST0000000001");
    expect(info.model).toBe("Test Hatchback");
    expect(info.modelSeries).toBe("F40");
    expect(info.vehicleType).toBe("1S31");
    expect(info.engineCode).toBe("B38A15M0");
    expect(info.steeringSide).toBe("Left");
    expect(info.transmission).toBe("Automatic");
    expect(info.modelCode).toBe("1S31");
  });

  it("extracts factory codes from parentheses", () => {
    const info = parseOutvinVehicleInfoFromAutoRecordsText(SAMPLE);
    expect(info.color).toContain("Mystic-blau");
    expect(info.colorCode).toBe("L0A07");
    expect(info.interiorCode).toBe("PN6SW");
  });

  it("returns empty object when section is missing", () => {
    expect(parseOutvinVehicleInfoFromAutoRecordsText("no vehicle block")).toEqual({});
  });

  it("treats no data placeholders as empty", () => {
    const raw = `
VEHICLE INFORMATION
Color: —
Interior: no data
Model: Valid Name
ODOMETER CHECK
`;
    const info = parseOutvinVehicleInfoFromAutoRecordsText(raw);
    expect(info.color).toBeUndefined();
    expect(info.interior).toBeUndefined();
    expect(info.model).toBe("Valid Name");
  });
});