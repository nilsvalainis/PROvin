/** Admin «Pieredze» rinda dīlera datos: klienta teksts + skaitļi adminam (drīkst %). */
import React from "react";
import { describe, expect, it } from "vitest";

import { AdminDealerCoverageKbRow } from "@/components/admin/AdminDealerCoverageKbRow";
import { buildDealerCoverageKb, type DealerKbObservation } from "@/lib/dealer-coverage-kb";
import { renderText } from "@/lib/test-render";

const obs: DealerKbObservation[] = Array.from({ length: 10 }, (_, i) => ({
  k: `a${i}`,
  make: "Audi",
  year: 2019 + (i % 5),
  res: "full",
  n: 5,
  first: 2019 + (i % 5),
  types: ["maintenance", "mileage"],
  d: "2026-11",
}));
const kb = buildDealerCoverageKb(obs, { now: new Date("2026-12-03T00:00:00Z") });

describe("AdminDealerCoverageKbRow", () => {
  it("pēc VIN rāda klienta tekstu un admina skaitļus", () => {
    const t = renderText(<AdminDealerCoverageKbRow vin="WAUZZZ00ZLA000001" initialKb={kb} />);
    expect(t).toContain("Pieredze: Šim ražotājam apkopju ieraksti parasti ir pieejami.");
    expect(t).toMatch(/Audi: 10 VIN, ar datiem 10 \(100%\).*apkopes 10\/10 \(100%\)/);
    expect(t).toContain("šis auto 2020");
  });

  it("nepilns VIN bez markas - nekā", () => {
    expect(renderText(<AdminDealerCoverageKbRow vin="WAUZZ" initialKb={kb} />)).toBe("");
  });
});
