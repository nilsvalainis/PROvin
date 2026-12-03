import { describe, expect, it } from "vitest";

import { translateDealerVehicleValue, translateFuelValue } from "@/lib/dealer-vehicle-value-i18n";

describe("degviela klienta valodā (03.12, Lexus)", () => {
  it("PETROL/ELECTRIC -> Benzīns/elektro un citās valodās", () => {
    expect(translateFuelValue("PETROL/ELECTRIC", "lv")).toBe("benzīns/elektro");
    expect(translateFuelValue("PETROL/ELECTRIC", "en")).toBe("petrol/electric");
    expect(translateFuelValue("PETROL/ELECTRIC", "ru")).toBe("бензин/электро");
    expect(translateFuelValue("PETROL/ELECTRIC", "de")).toBe("Benzin/Elektro");
    expect(translateFuelValue("Diesel", "lv")).toBe("dīzelis");
    expect(translateFuelValue("Petrol, Electric", "lv")).toBe("benzīns/elektro");
    expect(translateFuelValue("Raketes degviela", "lv")).toBeNull();
  });

  it("dīlera lauks «fuel» iet caur to pašu tulkojumu", () => {
    expect(translateDealerVehicleValue("fuel", "PETROL/ELECTRIC", "lv")).toBe("benzīns/elektro");
    expect(translateDealerVehicleValue("fuel", "DIESEL", "ru")).toBe("дизель");
  });
});
