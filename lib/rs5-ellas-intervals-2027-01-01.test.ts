/** Nils 01.01.2027 (Audi RS5 DECA): 30 000 km nav fiksēts intervāls; robi datos vienmēr ar atrunu par starptautisko sistēmu. */
import { describe, expect, it } from "vitest";
import { emptyAutoRecordsBlock } from "@/lib/admin-source-blocks";
import { defaultOemOilIntervalForVehicle, parseOemOilIntervalFromText } from "@/lib/oem-oil-interval";
import { applyDefaultOemLine, oilIntervalNotesWithRequiredNotes, resolveOilIntervalOemWithSource } from "@/lib/oil-change-interval-chart";
import { buildOilCommentFromFacts } from "@/lib/oil-comment-template";
import { findMisplacedOilNotSkippedNote, findOilThoughtProblem, OIL_NOT_SKIPPED_NOTE } from "@/lib/oil-interval-dealer-notes";

const NOW = Date.UTC(2027, 0, 1);
const row = (date: string, odometer: string, works: string) => ({ date, odometer, works, location: "Vācija" });
function rs5(regime = "(flexible)") {
  const b = emptyAutoRecordsBlock();
  b.outvinReport = { vehicleInfo: { vinCode: "WUAZZZF59JA901984", model: "Audi RS5 quattro coupe", fuel: "Petrol", engineCode: "DECA" }, equipment: [] } as never;
  b.serviceWorks = [
    row("25.10.2017", "0", "Pre-delivery inspection"),
    row("24.07.2018", "28021", "Workshop remark"),
    row("19.04.2021", "72132", `Inspection with Oil change ${regime}`),
    row("23.05.2022", "106717", `Inspection with Oil change ${regime}`),
    row("25.05.2023", "127491", `Inspection with Oil change ${regime}`),
  ];
  return b;
}

describe("RS5 eļļas intervāls", () => {
  it("dīlera «(flexible)» -> mainīgs 15 000 līdz 30 000, arī ja laukā jau stāv fiksēts 30 000", () => {
    const b = { ...rs5(), oilChangeIntervalNotes: "Ražotāja intervāls: 30 000 km / 24 mēn. (DECA)" };
    expect(resolveOilIntervalOemWithSource(b)).toEqual({ oem: { km: 30_000, kmMin: 15_000, months: 24 }, source: "dealer_flexible" });
  });
  it("«(fixed)» -> 15 000 km / 12 mēn.; RS bez režīma -> nav zināms; parasts VAG -> diapazons", () => {
    expect(resolveOilIntervalOemWithSource(rs5("(fixed)"))?.oem).toEqual({ km: 15_000, kmMin: null, months: 12 });
    expect(resolveOilIntervalOemWithSource(rs5(""))).toBeNull();
    expect(defaultOemOilIntervalForVehicle({ vin: "WVWZZZ3CZNE054721", fuel: ["Diesel"] })).toEqual({ km: 30_000, kmMin: 15_000, months: 24 });
  });
  it("vecā rinda «mainīgs: 15 000 līdz 30 000 km / 24 mēn.» izvadē pati kļūst par abiem režīmiem, otrreiz nemainās", () => {
    const old = "Ražotāja intervāls mainīgs: 15 000 līdz 30 000 km / 24 mēn. (DECA)<br><br>Teksts.";
    const out = applyDefaultOemLine(rs5(), old);
    expect(out).toBe("Ražotāja intervāls: 15 000 km / 12 mēn. vai mainīgais līdz 30 000 km / 24 mēn. (DECA)<br><br>Teksts.");
    expect(applyDefaultOemLine(rs5(), out)).toBe(out);
    expect(parseOemOilIntervalFromText(out)).toEqual({ km: 30_000, kmMin: 15_000, months: 24 });
  });
  it.each(["lv", "en", "ru", "de"] as const)("%s: nosauc robu pirms pirmās maiņas, periodu bez datiem un vienu atrunu", (lang) => {
    const t = buildOilCommentFromFacts(rs5(), { lang, nowMs: NOW })!;
    expect(t).toContain("Ražotāja intervāls: 15 000 km / 12 mēn. vai mainīgais līdz 30 000 km / 24 mēn. (DECA)");
    // Īsi: datumi un km ir tabulā, tekstā tie neatkārtojas.
    expect(t).not.toMatch(/\d\d\.\d\d\.\d{4}|72 132|106 717|127 491/);
    expect(t.length).toBeLessThan(720);
    expect(t).toContain("34 585");
    // «Workshop remark» 28 021 km: eļļas maiņu nevaram droši apliecināt.
    expect(t).toMatch(/viens ieraksts|one record|одна запись|einen Händlereintrag/);
    expect(t).toMatch(/skaidri norādītas trīs|three engine oil changes are clearly|четко указаны три|drei Motorölwechsel eindeutig/);
    expect(t.split(OIL_NOT_SKIPPED_NOTE[lang])).toHaveLength(2);
    expect(findOilThoughtProblem(t)).toBeNull();
    expect(findMisplacedOilNotSkippedNote(t)).toBeNull();
    const b = { ...rs5(), oilChangeIntervalNotes: t };
    expect(oilIntervalNotesWithRequiredNotes(b, t, lang, { nowMs: NOW })).toBe(t);
  });
});
