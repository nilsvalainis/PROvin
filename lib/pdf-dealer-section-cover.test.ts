import { describe, expect, it } from "vitest";
import { emptyOutvinVehicleInfo } from "@/lib/outvin-dealer-types";
import { buildDealerSectionCoverHtml } from "@/lib/pdf-dealer-section-cover";

describe("PDF dīlera sadaļas vāks", () => {
  it("rāda modeli, VIN un vizīšu joslu", () => {
    const vehicle = emptyOutvinVehicleInfo();
    vehicle.model = "BMW X1 (E84) xDrive 20 d";
    vehicle.vinCode = "WBAVL120X0VZ00131";
    vehicle.colorCode = "A96";
    vehicle.power = "135 kW (184 hp)";
    const html = buildDealerSectionCoverHtml({
      vehicle,
      serviceWorks: [
        {
          date: "12.03.2024",
          odometer: "142220",
          location: "d.velop AG, Osnabrück",
          works: "Eļļas maiņa",
        },
        {
          date: "03.04.2016",
          odometer: "31400",
          location: "BMW Mobiler Service, Minhene",
          works: "",
        },
      ],
    });
    expect(html).toContain("pdf-dealer-cover");
    expect(html).not.toContain("PROVIN DĪLERIS");
    expect(html).toContain("BMW X1 (E84) xDrive 20 d");
    expect(html).toContain("WBAVL120X0VZ00131");
    expect(html).not.toContain("VIN WBAVL120X0VZ00131");
    expect(html).not.toContain(">VIN<");
    expect(html).not.toContain("A96");
    expect(html).toContain("135 kW (184 ZS)");
    expect(html).toContain("31 400 km");
    expect(html).toContain("142 220 km");
    expect(html).toContain("2 rādījumi");
    expect(html).not.toContain("vizītes");
    expect(html).not.toMatch(/vidēji/i);
    expect(html).toContain("pdf-dealer-cover-curve");
    expect(html).toContain("pdf-dealer-cover-curve-path");
    expect(html).toContain("NOBRAUKUMS PA GADIEM");
    expect(html).not.toContain("pdf-svc-span__bar");
    expect(html).not.toContain("Pirmais ieraksts");
    expect(html).not.toContain("\u2014");
    expect(html).not.toContain("\u2013");
  });

  it("does not draw a line for a single precise record", () => {
    const vehicle = emptyOutvinVehicleInfo();
    vehicle.model = "BMW X1";
    const html = buildDealerSectionCoverHtml({
      vehicle,
      serviceWorks: [
        {
          date: "12.03.2024",
          odometer: "142220",
          location: "BMW",
          works: "Apkope",
        },
      ],
    });
    expect(html).toContain("1 precīzs rādījums");
    expect(html).toContain("pdf-dealer-cover-curve");
    expect(html).not.toContain("pdf-dealer-cover-curve-path");
    expect(html).not.toContain("NOBRAUKUMS PA GADIEM");
    expect(html).not.toMatch(/vidēji/i);
  });

  it("masks demo VIN last 6 characters on the dealer cover", () => {
    const vehicle = emptyOutvinVehicleInfo();
    vehicle.model = "BMW X1";
    vehicle.vinCode = "WBAVL120X0VZ00131";
    const html = buildDealerSectionCoverHtml({
      vehicle,
      serviceWorks: [],
      maskDemoVin: true,
    });
    expect(html).toContain("WBAVL120X0VXXXXXX");
    expect(html).not.toContain("WBAVL120X0VZ00131");
  });

  it("tukšus datus neatgriež", () => {
    expect(
      buildDealerSectionCoverHtml({
        vehicle: emptyOutvinVehicleInfo(),
        serviceWorks: [],
      }),
    ).toBe("");
  });
});
