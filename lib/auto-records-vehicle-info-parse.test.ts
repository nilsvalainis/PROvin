import { describe, expect, it } from "vitest";
import { parseOutvinVehicleInfoFromAutoRecordsText } from "@/lib/auto-records-vehicle-info-parse";

const VIN = "TESTVIN00000000001";

describe("parseOutvinVehicleInfoFromAutoRecordsText", () => {
  it("parses VEHICLE INFORMATION block", () => {
    const text = `
VEHICLE INFORMATION
VIN Code: ${VIN}
Model: Example 320
Generation: G20
Color: Alpine white (A96)
Interior: Leather Montana (PN6SW)
Transmission: Automatic
ODOMETER CHECK
`;
    const info = parseOutvinVehicleInfoFromAutoRecordsText(text);
    expect(info.vinCode).toBe(VIN);
    expect(info.model).toBe("Example 320");
    expect(info.modelSeries).toBe("G20");
    expect(info.colorCode).toBe("A96");
    expect(info.interiorCode).toBe("PN6SW");
  });

  it("ignores placeholders and reads value on next line", () => {
    const text = `
VEHICLE INFORMATION
VIN Code:
${VIN}
Model: -
Engine code: no data
`;
    const info = parseOutvinVehicleInfoFromAutoRecordsText(text);
    expect(info.vinCode).toBe(VIN);
    expect(info.model).toBeUndefined();
    expect(info.engineCode).toBeUndefined();
  });

  it("maps Series to modelSeries when Generation missing", () => {
    const text = `
VEHICLE INFORMATION
Series: 3
Model: 330i
ODOMETER CHECK
`;
    expect(parseOutvinVehicleInfoFromAutoRecordsText(text).modelSeries).toBe("3");
  });
});