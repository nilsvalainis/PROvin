import { describe, expect, it } from "vitest";

import { formatDealerServicePlace } from "@/lib/pdf-dealer-service-visits";
import { looksLikeNonWorkshopServiceProvider, plausibleServiceLocation } from "@/lib/service-provider-plausibility";

describe("neticams dīlera nosaukums klientam", () => {
  it.each(["Massagepraxis Muster, Beispielweg 1, 86157 Augsburg, Germany", "Bäckerei Muster GmbH, Ulm, Germany", "Muster Versicherung AG, Germany", "Parkhotel Muster, Germany", "Kirchengemeinde Muster, Germany"])(
    "svešu uzņēmumu nerāda, valsts paliek: %s",
    (location) => {
      expect(formatDealerServicePlace(location)).toEqual({ place: "", country: "Vācija" });
    },
  );

  it("bez zināmas valsts vieta ir tukša", () => {
    expect(plausibleServiceLocation("1.SKK Gut Holz Muster e.V.")).toBe("");
  });

  it.each([
    "Albert Muster GmbH, Hotelstraße 5, 24941 Flensburg, Germany",
    "Muster & Söhne, Kirchenweg 2, Vereinsstraße 1, Germany",
    "Autohaus Club Muster GmbH, Germany",
    "Volkswagen Bank Service, Germany",
    "Muster Neunkirchen, Germany",
    "Hotelmann GmbH, Germany",
    "Hospital Street Lexus, United Kingdom",
  ])("dīleri un ne-auto vārdu adresē neaiztiek: %s", (location) => {
    expect(looksLikeNonWorkshopServiceProvider(location)).toBe(false);
    expect(formatDealerServicePlace(location).place).toContain(location.split(",")[0]);
  });
});
