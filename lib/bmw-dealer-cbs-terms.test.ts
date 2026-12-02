import { describe, expect, it } from "vitest";
import { parseBmwDealerReport } from "@/lib/bmw-dealer-report-parse";
import { extractDealerReport } from "@/lib/dealer-report-extract";
import { isFutureLvDate } from "@/lib/mileage-future-date";
import { parseVendorPdfAgentPayload } from "@/lib/vendor-pdf-agent-payload";

/**
 * CheckThisReg BMW izdruka (E91, Key Read History ar CBS tabulām) - pdf-parse teksta slānis.
 * VIN un dīleris viltoti. CBS rindas («Engine oilNot due» + «01/05/20278,078 mi / 13,000 km»)
 * ir nākamās apkopes termiņš un atlikušie km, nevis odometrs.
 */
const BMW_CBS_TEXT = `BMW E91
MODEL SERIES
E91
VIN
WBAUX00000A000000
VEHICLE TYPE
UX31
PRODUCTION DATE
22/07/2009
FIRST REGISTRATION
03/08/2009
Service History
No service history found.
Key Read History
02/06/2026233,133 mi / 375,191 km
IconComponentStatusDue DateRemaining Distance
Standard scopeNot due
--
Brake FluidNot due
01/07/2026-
Rear brakeNot due
-2,796 mi / 4,500 km
Engine oilNot due
01/05/20278,078 mi / 13,000 km
Vehicle checkNot due01/10/202818,020 mi / 29,000 km
Front brakeNot due
-43,496 mi / 70,000 km
Statutory vehicle inspectionNot due
01/12/2027-
Fuel filterNot due
01/05/20278,078 mi / 13,000 km
MicrofilterNot due
01/05/20278,078 mi / 13,000 km
04/03/2021166,307 mi / 267,646 km
IconComponentStatusDue DateRemaining Distance
Standard scope---
Engine oilNot due
30/06/2021435 mi / 700 km
Air filter element---
Vehicle check-
30/09/20212,361 mi / 3,800 km
Rear brake-
-2,423 mi / 3,900 km
Brake Fluid-
31/01/2022-
Front brake--20,505 mi / 33,000 km
MicrofilterNot due30/06/2021435 mi / 700 km

17/07/201014,287 mi / 22,993 km
IconComponentStatusDue DateRemaining Distance
Engine oil-
26/06/20114,971 mi / 8,000 km
Brake Fluid-
26/06/2011-
Repair History
30/01/201237,327 mi / 60,072 kmAutohaus Muster GmbH, SpeyerOrder: 100000-00|1
Part NamePart NumberQuantity
Set oil-filter element114278071771
`;

const NOW = new Date(Date.UTC(2026, 11, 2));

describe("BMW Key Read History - CBS termiņi nav nobraukums", () => {
  it("nolasījumi ir tikai galvenes ar komponentu tabulu", () => {
    const parse = parseBmwDealerReport(BMW_CBS_TEXT, { now: NOW });
    expect(parse.keyReads.map((r) => `${r.date}|${r.odometer}`)).toEqual([
      "02.06.2026|375191",
      "04.03.2021|267646",
      "17.07.2010|22993",
    ]);
  });

  it("nobraukuma tabulā nav CBS termiņu (ne nākotnes, ne pagātnes)", () => {
    const { mileage } = extractDealerReport(BMW_CBS_TEXT, { now: NOW });
    const keys = mileage.map((r) => `${r.date}|${r.odometer}`);
    expect(keys).toEqual(["02.06.2026|375191", "04.03.2021|267646", "30.01.2012|60072", "17.07.2010|22993"]);
    expect(keys).not.toContain("01.05.2027|13000");
    expect(keys).not.toContain("01.10.2028|29000");
    expect(keys).not.toContain("30.06.2021|700");
    expect(keys).not.toContain("30.09.2021|3800");
    expect(mileage.every((r) => !isFutureLvDate(r.date, NOW))).toBe(true);
  });

  it("servisa vēsturē nav fiktīvu Key Read rindu no termiņiem", () => {
    const { serviceHistory } = extractDealerReport(BMW_CBS_TEXT, { now: NOW });
    expect(serviceHistory.some((e) => e.date === "01.05.2027" || e.odometer === "13000")).toBe(false);
  });

  it("CBS termiņus saglabā kā servisa termiņus ar atlikušajiem km", () => {
    const parse = parseBmwDealerReport(BMW_CBS_TEXT, { now: NOW });
    const latest = parse.keyReads[0]!;
    expect(latest.dueDates).toContainEqual({ component: "Motoreļļa", dueDate: "01.05.2027", remainingKm: "13000" });
    expect(latest.dueDates).toContainEqual({ component: "Bremžu šķidrums", dueDate: "01.07.2026" });
    expect(latest.dueDates.find((d) => d.remainingKm === "4500")?.dueDate).toBe("");
    expect(latest.dueDates.find((d) => d.remainingKm === "29000")?.dueDate).toBe("01.10.2028");

    const notes = extractDealerReport(BMW_CBS_TEXT, { now: NOW }).serviceHistoryNotes;
    expect(notes).toContain("Atslēgas nolasījumi (Key Read History): 3 - pēdējais 02.06.2026 · 375 191 km.");
    expect(notes).toContain("Servisa termiņi pēc nolasījuma 02.06.2026 (375 191 km):");
    expect(notes).toContain("Motoreļļa - 01.05.2027, atlikuši 13 000 km");
  });

  it("AI atbildē nākotnes datums ar km netiek ņemts kā nobraukums", () => {
    const out = parseVendorPdfAgentPayload(
      JSON.stringify({
        vendor: "dealer",
        mileage: [
          { date: "02.06.2026", odometer: "375191", country: "" },
          { date: "01.05.2099", odometer: "13000", country: "" },
        ],
        incidents: [],
        countryTimeline: [],
        serviceHistory: [],
      }),
      "dealer",
    );
    expect(out.mileage.map((r) => r.date)).toEqual(["02.06.2026"]);
  });

  it("isFutureLvDate", () => {
    expect(isFutureLvDate("01.05.2027", NOW)).toBe(true);
    expect(isFutureLvDate("02.12.2026", NOW)).toBe(false);
    expect(isFutureLvDate("05.2027", NOW)).toBe(true);
    expect(isFutureLvDate("", NOW)).toBe(false);
  });
});
