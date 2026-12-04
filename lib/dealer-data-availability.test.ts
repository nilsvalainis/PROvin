import { describe, expect, it } from "vitest";
import {
  DEALER_DATA_UNAVAILABLE_MAKES,
  dealerCheckoutPrecheck,
  dealerDataUnavailableForVin,
  dealerUnavailableClientText,
  dealerWeakCoverageClientText,
} from "@/lib/dealer-data-availability";

const NOW = new Date("2026-12-02T10:00:00Z");

describe("dīlera datu pieejamība (Nils 02.12)", () => {
  it("Volvo konfigurācija vienā vietā ar datumu un piezīmi", () => {
    expect(DEALER_DATA_UNAVAILABLE_MAKES.map((m) => m.make)).toEqual(["Volvo"]);
    expect(DEALER_DATA_UNAVAILABLE_MAKES[0]!.since).toBe("2026-10-29");
  });

  it("Volvo VIN (visi WMI) -> nav pieejams; numurzīme / nepilns VIN -> neko nebloķē", () => {
    for (const vin of ["YV1LCA4BCG1067242", "YV4A22PKXH1Z00151", "LVYZZZ00000000000", "LYVUZZZZZZZZZZZZZ", "YV2XZZZ0000000000", "7JRZZZ00000000000"]) {
      expect(dealerDataUnavailableForVin(vin)?.make).toBe("Volvo");
      expect(dealerCheckoutPrecheck(vin, NOW)?.kind).toBe("unavailable");
    }
    expect(dealerDataUnavailableForVin("AB1234")).toBeNull();
    expect(dealerCheckoutPrecheck("AB1234", NOW)).toBeNull();
    expect(dealerCheckoutPrecheck("YV1LCA4BCG10672", NOW)).toBeNull();
    expect(dealerDataUnavailableForVin("WBA8A71070K000000")).toBeNull();
  });

  it("vājas markas/gadi -> «weak» (Audi/VW ≤2016, Tesla, Ford, Kia u.c.)", () => {
    // Audi 10. zīme G = 2016
    expect(dealerCheckoutPrecheck("WAUZZZ4G0GN000000", NOW)).toMatchObject({ kind: "weak", make: "Audi", year: 2016, reason: "low" });
    // VW 10. zīme B = 2011
    expect(dealerCheckoutPrecheck("WVWZZZ1KZBW000000", NOW)).toMatchObject({ kind: "weak", make: "Volkswagen", reason: "low" });
    expect(dealerCheckoutPrecheck("5YJ3E7EA1KF000000", NOW)).toMatchObject({ kind: "weak", make: "Tesla", reason: "weak_make" });
    expect(dealerCheckoutPrecheck("WF0XXXGCDXKY00000", NOW)).toMatchObject({ kind: "weak", make: "Ford" });
    expect(dealerCheckoutPrecheck("KNAZZZ00000000000", NOW)).toMatchObject({ kind: "weak", make: "Kia", reason: "campaign_only" });
  });

  it("labs pārklājums -> «ok» (BMW, Audi 2019, VW 2021, nezināma marka)", () => {
    expect(dealerCheckoutPrecheck("WBA8A71070K000000", NOW)?.kind).toBe("ok");
    // Audi 10. zīme K = 2019
    expect(dealerCheckoutPrecheck("WAUZZZF40KA000000", NOW)?.kind).toBe("ok");
    // VW 10. zīme M = 2021
    expect(dealerCheckoutPrecheck("WVWZZZCDZMW000000", NOW)?.kind).toBe("ok");
    // Audi bez droša gada (10. zīme nav gada kods) -> markas «vidēja» -> ok
    expect(dealerCheckoutPrecheck("ZZZZZZZZZZZZZZZZZ", NOW)).toMatchObject({ kind: "ok", make: null });
  });

  it("teksti 4 valodās", () => {
    expect(dealerUnavailableClientText("Volvo", "lv")).toContain("Volvo oficiālā dīlera dati pašlaik nav pieejami");
    expect(dealerUnavailableClientText("Volvo", "en")).toContain("currently not available");
    expect(dealerUnavailableClientText("Volvo", "de")).toContain("derzeit nicht verfügbar");
    expect(dealerUnavailableClientText("Volvo", "ru")).toContain("недоступны");
    expect(dealerWeakCoverageClientText("lv")).toBe(
      "Šim auto oficiālā dīlera dati var būt nepilnīgi. Ja datu nebūs - 100% atmaksa.",
    );
    for (const l of ["lv", "en", "de", "ru"]) {
      expect(dealerWeakCoverageClientText(l)).not.toMatch(/[—–]/);
      expect(dealerUnavailableClientText("Volvo", l)).not.toMatch(/[—–]/);
    }
  });
});
