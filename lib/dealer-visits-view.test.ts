import { describe, expect, it } from "vitest";
import {
  addDealerVisit,
  applyDealerVisitPatch,
  buildDealerVisitRows,
  dealerVisitEntryErrors,
  deleteDealerVisitRow,
  type DealerVisitsState,
} from "@/lib/dealer-visits-view";

/** Viltoti dati. */
const state = (): DealerVisitsState => ({
  serviceHistory: [
    { date: "14.09.2025", odometer: "103435", country: "Latvija" },
    { date: "30.01.2022", odometer: "68200", country: "Beļģija" },
    { date: "02.04.2025", odometer: "96120", country: "Latvija" },
  ],
  serviceWorks: [
    { date: "14.09.2025", odometer: "103435", location: "Toyota Centrs Rīga", works: "Mazā apkope" },
    { date: "2.4.2025", odometer: "", location: "Toyota Centrs Rīga", works: "Riepu maiņa" },
    { date: "07.08.2019", odometer: "62570", location: "Toyota Autohaus", works: "Inspection 60 000 km" },
  ],
});

describe("apvienotā vizīšu tabula", () => {
  it("vizīte + rādījums ar to pašu datumu = viena rinda; bez vizītes - «Tikai odometrs»", () => {
    const rows = buildDealerVisitRows(state().serviceHistory, state().serviceWorks);
    expect(rows.map((r) => [r.date, r.kind, r.country])).toEqual([
      ["14.09.2025", "visit", "Latvija"],
      ["2.4.2025", "visit", "Latvija"],
      ["30.01.2022", "odometer", "Beļģija"],
      ["07.08.2019", "visit", ""],
    ]);
    expect(rows[1]!.odometer).toBe("96120");
  });

  it("vizītei bez rādījuma rāda secināto valsti", () => {
    const s = state();
    const rows = buildDealerVisitRows(s.serviceHistory, s.serviceWorks, [undefined, undefined, { country: "Vācija", countryInferred: true }]);
    const v = rows.find((r) => r.date === "07.08.2019")!;
    expect(v.country).toBe("Vācija");
    expect(v.countryInferred).toBe(true);
  });

  it("tas pats datums, citi km - divas rindas", () => {
    const rows = buildDealerVisitRows(
      [{ date: "01.01.2020", odometer: "50000", country: "Vācija" }],
      [{ date: "01.01.2020", odometer: "50900", location: "X", works: "Y" }],
    );
    expect(rows.map((r) => r.kind)).toEqual(["visit", "odometer"]);
  });

  it("km labojums raksta abos sarakstos, valsts - rādījumā", () => {
    const s = state();
    const row = buildDealerVisitRows(s.serviceHistory, s.serviceWorks)[0]!;
    const next = applyDealerVisitPatch(s, row, { odometer: "103 500 km", country: "Igaunija" });
    expect(next.serviceWorks.find((w) => w.works === "Mazā apkope")!.odometer).toBe("103500");
    expect(next.serviceHistory.find((h) => h.date === "14.09.2025")).toEqual({ date: "14.09.2025", odometer: "103500", country: "Igaunija" });
  });

  it("valsts vizītei bez rādījuma izveido rādījumu ar to pašu datumu un km", () => {
    const s = state();
    const row = buildDealerVisitRows(s.serviceHistory, s.serviceWorks).find((r) => r.date === "07.08.2019")!;
    const next = applyDealerVisitPatch(s, row, { country: "Vācija" });
    expect(next.serviceHistory).toContainEqual({ date: "07.08.2019", odometer: "62570", country: "Vācija" });
    expect(buildDealerVisitRows(next.serviceHistory, next.serviceWorks).filter((r) => r.date === "07.08.2019")).toHaveLength(1);
  });

  it("«Tikai odometrs» ar darbiem kļūst par vizīti", () => {
    const s = state();
    const row = buildDealerVisitRows(s.serviceHistory, s.serviceWorks).find((r) => r.kind === "odometer")!;
    const next = applyDealerVisitPatch(s, row, { works: "Bremžu kluči" });
    const rows = buildDealerVisitRows(next.serviceHistory, next.serviceWorks);
    expect(rows.find((r) => r.date === "30.01.2022")).toMatchObject({ kind: "visit", works: "Bremžu kluči", country: "Beļģija" });
  });

  it("dzēst - vizīti un tās rādījumu", () => {
    const s = state();
    const row = buildDealerVisitRows(s.serviceHistory, s.serviceWorks)[0]!;
    const next = deleteDealerVisitRow(s, row);
    expect(next.serviceWorks.some((w) => w.works === "Mazā apkope")).toBe(false);
    expect(next.serviceHistory.some((h) => h.date === "14.09.2025")).toBe(false);
    expect(next.serviceHistory).toHaveLength(2);
  });

  it("pēdējās rindas dzēšana atstāj vienu tukšu rindu (kā līdz šim)", () => {
    const one: DealerVisitsState = { serviceHistory: [{ date: "01.01.2020", odometer: "1000", country: "" }], serviceWorks: [] };
    const next = deleteDealerVisitRow(one, buildDealerVisitRows(one.serviceHistory, one.serviceWorks)[0]!);
    expect(next.serviceHistory).toEqual([{ date: "", odometer: "", country: "" }]);
    expect(buildDealerVisitRows(next.serviceHistory, next.serviceWorks)).toEqual([]);
  });

  it("+ Rinda: ar darbiem - vizīte un rādījums; bez darbiem - tikai rādījums", () => {
    const empty: DealerVisitsState = { serviceHistory: [], serviceWorks: [] };
    const v = addDealerVisit(empty, { date: "01.02.2024", odometer: "90 100", country: "Latvija", location: "Serviss", works: "Eļļa" });
    expect(buildDealerVisitRows(v.serviceHistory, v.serviceWorks)).toEqual([
      expect.objectContaining({ kind: "visit", odometer: "90100", country: "Latvija", works: "Eļļa" }),
    ]);
    const o = addDealerVisit(empty, { date: "01.02.2024", odometer: "90100", country: "Latvija" });
    expect(o.serviceWorks).toEqual([{ date: "", odometer: "", location: "", works: "" }]);
    expect(buildDealerVisitRows(o.serviceHistory, o.serviceWorks)[0]!.kind).toBe("odometer");
  });

  it("jūdžu vienība rādījumā saglabājas pēc labojuma", () => {
    const s: DealerVisitsState = { serviceHistory: [{ date: "01.01.2020", odometer: "30000", country: "ASV", unit: "mi" }], serviceWorks: [] };
    const next = applyDealerVisitPatch(s, buildDealerVisitRows(s.serviceHistory, s.serviceWorks)[0]!, { odometer: "31000" });
    expect(next.serviceHistory[0]).toEqual({ date: "01.01.2020", odometer: "31000", country: "ASV", unit: "mi" });
  });

  it("ievades kļūdu atzīme pa rindām", () => {
    const s: DealerVisitsState = {
      serviceHistory: [
        { date: "10.03.2018", odometer: "60100", country: "Vācija" },
        { date: "15.06.2019", odometer: "8640", country: "Vācija" },
      ],
      serviceWorks: [
        { date: "12.03.2019", odometer: "85000", location: "A", works: "B" },
        { date: "20.09.2019", odometer: "87300", location: "A", works: "C" },
        { date: "22.03.2021", odometer: "118000", location: "A", works: "D" },
      ],
    };
    const rows = buildDealerVisitRows(s.serviceHistory, s.serviceWorks);
    const errs = dealerVisitEntryErrors(rows, { now: new Date(Date.UTC(2026, 11, 3)) });
    expect([...errs.keys()]).toEqual([rows.find((r) => r.date === "15.06.2019")!.key]);
  });
});
