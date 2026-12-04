import { describe, expect, it } from "vitest";
import { carfaxCountryFormIso, carfaxDefectLv, carfaxFuelConsumptionLv, carfaxQuickTextLv, carfaxTechValueLv, splitMergedQuickText } from "@/lib/carfax-client-text";
import { carfaxPdfFactTexts } from "@/lib/carfax-report";
import { joinWrappedHistoryLines, parseCarfaxReportText, repairCarfaxReport } from "@/lib/carfax-report-parse";
import { CARFAX_FIXTURE_NL_IMPORT } from "@/lib/carfax-nl-import.fixtures";
import { countryNameLvAccusative, countryNameLvGenitive } from "@/lib/country-names-lv";
import { translateClientReportLvTerms } from "@/lib/client-report-lv-terms-i18n";

const NOW = new Date("2026-12-04T12:00:00Z");
const EN_LEFT = /\b(vehicle|repaired|sale|used|incorrectly|pressure|imported from|registered in|de-registered|judgement|reliable|structural|the Netherlands)\b/i;

describe("CARFAX klienta teksti (04.12)", () => {
  const r = parseCarfaxReportText(CARFAX_FIXTURE_NL_IMPORT, { now: NOW })!;

  it("Zviedrija -> Nīderlande ir viens notikums ar pareiziem locījumiem un valsti", () => {
    const imp = r.history.filter((e) => e.kind === "import");
    expect(imp.map((e) => e.eventLv)).toContain("Importēts no Zviedrijas uz Nīderlandi");
    expect(r.history.some((e) => e.event === "Netherlands")).toBe(false);
    const wrapped = r.history.find((e) => e.eventLv === "Importēts no Zviedrijas uz Nīderlandi")!;
    expect(wrapped.country).toBe("Nīderlande");
  });

  it("visi vēstures notikumi latviski, valsts kolonna aizpildīta", () => {
    const lv = r.history.map((e) => e.eventLv);
    expect(lv).toEqual(
      expect.arrayContaining([
        "Importēts",
        "Pirmā reģistrācija ārvalstīs",
        "Noņemts no uzskaites",
        "Noņemšanas iemesls: eksports",
        "Piedāvāts pārdošanai",
        "Lietots komerciāli",
        "Lietots kā personīgais auto",
        "Veikts remonts",
        "Apskates piezīme: tuvās gaismas nepareizi noregulētas",
        "Apskates piezīme: riepu spiediens neatbilst normai",
        "Izturēta izplūdes gāzu pārbaude",
      ]),
    );
    for (const e of r.history) expect(`${e.eventLv} ${e.country}`).not.toMatch(EN_LEFT);
    const dereg = r.history.find((e) => e.event === "De-registered in Sweden") ?? r.history.find((e) => e.eventLv === "Noņemts no uzskaites")!;
    expect(dereg.country).toBe("Zviedrija");
  });

  it("ātrā pārbaude: RDW un Structural Damage ir atsevišķas rindas", () => {
    const mj = r.quickChecks.find((q) => q.title === "Mileage judgement")!;
    expect(mj.titleLv).toBe("Nobraukuma vērtējums");
    expect(mj.textLv).toBe("RDW (Nīderlandes valsts reģistrs) nevar novērtēt odometra stāvokli: nepietiek informācijas drošam vērtējumam");
    expect(mj.text).not.toMatch(/Structural/);
    const sd = r.quickChecks.find((q) => q.title === "Structural Damage")!;
    expect(sd).toMatchObject({ titleLv: "Konstrukcijas bojājumi", textLv: "CARFAX nav ziņots", status: "ok" });
    expect(r.quickChecks.find((q) => q.title === "Inspections")?.titleLv).toBe("Tehniskās apskates");
    expect(r.quickChecks.find((q) => q.title === "Import")?.textLv).toBe("Importēts no Zviedrijas");
    const facts = carfaxPdfFactTexts(r);
    expect(facts.statusRecords).toContain("Konstrukcijas bojājumi: CARFAX nav ziņots");
    expect(facts.statusRecords).not.toMatch(EN_LEFT);
  });

  it("īpašnieki numurēti 1., 2., 3. ar latviskām valstīm; imports bez nogriezuma", () => {
    expect(r.owners.map((o) => [o.index, o.country])).toEqual([[1, "Zviedrija"], [2, "Nīderlande"], [3, "Nīderlande"]]);
    const facts = carfaxPdfFactTexts(r);
    expect(facts.ownersSummary).toContain("3. īpašnieka periods: Nīderlande");
    expect(facts.ownersSummary).not.toMatch(/the Netherlands/);
    expect(facts.autoNotes).toContain("Imports: 04.12.2026".slice(0, 8) === "" ? "" : "no Zviedrijas uz Nīderlandi");
  });

  it("tehniskie dati: patēriņš, tilpums, ZS, tukšās rindas", () => {
    const get = (l: string) => [...r.vehicle, ...r.technical].find((x) => x.label === l)?.value;
    expect(get("Degvielas patēriņš (jauktais cikls)")).toBe("13,2 l/100 km");
    expect(get("Motora tilpums")).toBe("3 996 cm³");
    expect(get("Iekšdedzes motora jauda")).toBe("441 kW / 600 ZS");
    expect(carfaxTechValueLv("Degvielas patēriņš", "13 248 l/100km")).toBe("13,2 l/100 km");
    expect(carfaxFuelConsumptionLv("5,1 l/100km")).toBe("5,1 l/100 km");
  });

  it("vecais saglabātais ieraksts (angļu, sadalīts) tiek sakārtots renderēšanas laikā", () => {
    const old = {
      ...r,
      history: [
        { date: "06.02.2021", odometerKm: "", event: "Imported from Sweden to the", eventLv: "Importēts no Zviedrija uz the", country: "the", details: [], kind: "import" as const },
        { date: "06.02.2021", odometerKm: "", event: "Netherlands", eventLv: "Netherlands", country: "the", details: [], kind: "other" as const },
        { date: "06.02.2021", odometerKm: "", event: "Vehicle for sale", eventLv: "Vehicle for sale", country: "", details: [], kind: "other" as const },
        { date: "07.02.2021", odometerKm: "", event: "Something odd happened", eventLv: "Something odd happened", country: "", details: [], kind: "other" as const },
      ],
      quickChecks: [
        { title: "Mileage judgement", titleLv: "Mileage judgement", status: "attention" as const, text: "RDW cannot judge the odometer status of this vehicle. There is not enough information available for a reliable judgement. Structural Damage No structural damage reported to CARFAX.", textLv: "x" },
      ],
      owners: [
        { index: 1, country: "Zviedrija", purchaseYear: "", lengthOfUse: "", ownerType: "" },
        { index: 1, country: "the Netherlands", purchaseYear: "", lengthOfUse: "", ownerType: "" },
        { index: 2, country: "the Netherlands", purchaseYear: "", lengthOfUse: "", ownerType: "" },
      ],
      technical: [{ label: "Degvielas patēriņš (jauktais cikls)", value: "13 248 l/100km" }],
    };
    const fixed = repairCarfaxReport(old);
    expect(fixed.history).toHaveLength(3);
    expect(fixed.history[0]).toMatchObject({ eventLv: "Importēts no Zviedrijas uz Nīderlandi", country: "Nīderlande" });
    expect(fixed.history[1]!.eventLv).toBe("Piedāvāts pārdošanai");
    expect(fixed.history[2]!.eventLv).toBe("Cits notikums (Something odd happened)");
    expect(fixed.quickChecks.map((q) => q.titleLv)).toEqual(["Nobraukuma vērtējums", "Konstrukcijas bojājumi"]);
    expect(fixed.owners.map((o) => `${o.index}:${o.country}`)).toEqual(["1:Zviedrija", "2:Nīderlande", "3:Nīderlande"]);
    expect(fixed.technical[0]!.value).toBe("13,2 l/100 km");
    expect(repairCarfaxReport(fixed)).toEqual(fixed);
  });

  it("palīgfunkcijas: defekti, valstu locījumi, rindu apvienošana, citas valodas", () => {
    expect(carfaxDefectLv("Low beam incorrectly adjusted")).toBe("tuvās gaismas nepareizi noregulētas");
    expect(countryNameLvGenitive("Sweden")).toBe("Zviedrijas");
    expect(countryNameLvAccusative("the Netherlands")).toBe("Nīderlandi");
    expect(countryNameLvGenitive("Latvia")).toBe("Latvijas");
    expect(countryNameLvAccusative("Germany")).toBe("Vāciju");
    expect(carfaxCountryFormIso("Zviedrijas")).toBe("SE");
    expect(joinWrappedHistoryLines(["Imported from Sweden to the", "Netherlands", "Registered"])).toEqual(["Imported from Sweden to the Netherlands", "Registered"]);
    expect(splitMergedQuickText("Mileage judgement", "A b. Structural Damage No x.")).toHaveLength(2);
    expect(carfaxQuickTextLv("Weird new notice").lv).toBe("Ziņojums (Weird new notice)");
    expect(translateClientReportLvTerms("Importēts no Zviedrijas uz Nīderlandi", "en")).toBe("Imported from Sweden to Netherlands");
    expect(translateClientReportLvTerms("Veikts remonts", "de")).toBe("Repariert");
    expect(translateClientReportLvTerms("441 kW / 600 ZS", "ru")).toContain("л.с.");
    expect(translateClientReportLvTerms("441 kW / 600 ZS", "de")).toContain("PS");
    expect(translateClientReportLvTerms("Apskates piezīme: tuvās gaismas nepareizi noregulētas", "en")).toBe("Inspection note: low beam incorrectly adjusted");
  });
});
