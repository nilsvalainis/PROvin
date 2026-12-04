import { describe, expect, it } from "vitest";
import {
  orderConfirmationFirstRegIso,
  parseOrderConfirmationDisplacementCm3,
  parseOrderConfirmationMileageKm,
  parseOrderConfirmationPowerKw,
  parseOrderConfirmationText,
} from "@/lib/iriss-autoparks-order-confirmation-parse";

const SAMPLE = `
Auto1 Order Confirmation
VIN WBA5A71000FH12345
Make / Model BMW 320d Touring
First registration 03/2021
Odometer 64,312 km
Horsepower 140 kW (190 HP)
Cylinder capacity 1995 ccm
Fuel type Diesel
Gear box Automatic
Colour Black
`;

describe("parseOrderConfirmationText", () => {
  it("izvelk pamatlaukus bez CSDD un bez maksas API", () => {
    const f = parseOrderConfirmationText(SAMPLE);
    expect(f.vin).toBe("WBA5A71000FH12345");
    expect(f.mileageKm).toBe(64312);
    expect(f.powerKw).toBe(140);
    expect(f.displacementCm3).toBe(1995);
    expect(f.firstRegDate).toBe("2021-03-01");
    expect(f.fuel).toMatch(/Diesel/i);
    expect(f.gearbox).toMatch(/Automatic/i);
  });

  it("jauda 23052012 no datuma netiek pieņemta", () => {
    expect(parseOrderConfirmationPowerKw("First registration 23.05.2012")).toBeNull();
  });
});

describe("orderConfirmationFirstRegIso", () => {
  it("DD.MM.GGGG un MM.GGGG", () => {
    expect(orderConfirmationFirstRegIso("First registration 23.05.2012")).toBe("2012-05-23");
    expect(orderConfirmationFirstRegIso("Erstzulassung 03/2021")).toBe("2021-03-01");
  });
});

describe("atsevišķi parsētāji", () => {
  it("nobraukums un tilpums", () => {
    expect(parseOrderConfirmationMileageKm("Mileage 148 950 km")).toBe(148950);
    expect(parseOrderConfirmationDisplacementCm3("Engine capacity 1.968 ccm")).toBe(1968);
  });
});