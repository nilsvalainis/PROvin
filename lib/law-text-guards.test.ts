import { describe, expect, it } from "vitest";
import { CSDD_REMOVED_NOT_EXPORT_FACT_LV } from "@/lib/csdd-registry-signals";
import {
  evidenceHasExport,
  findExportClaimsWithoutEvidence,
  findKmRangeSentences,
  findOilSkippedClaims,
  rewriteExportClaimsWithoutEvidence,
} from "@/lib/law-text-guards";

/** Izdomāti dati (nav reāla pasūtījuma). */
const DEREG_FACTS = `- Reģistrācijas statuss: noņemts no uzskaites (termiņš tekstā nav norādīts). ${CSDD_REMOVED_NOT_EXPORT_FACT_LV}`;

describe("noņemts no uzskaites nav izvests (09.12) - formula kodā", () => {
  it("faktu lapas instrukcija ar «izvests» / «eksports» nav eksporta pierādījums (18.12 kļūda)", () => {
    expect(evidenceHasExport(DEREG_FACTS)).toBe(false);
    expect(findExportClaimsWithoutEvidence("Auto 2019. gadā izvests no Latvijas.", DEREG_FACTS)).toHaveLength(1);
  });

  it("CSDD «Eksports» vai car.info «Eksportēts» - drīkst", () => {
    expect(evidenceHasExport(`${DEREG_FACTS}\nCSDD statuss: Eksports 12.03.2019`)).toBe(true);
    expect(findExportClaimsWithoutEvidence("Auto izvests.", "car.info: Eksportēts 2019")).toEqual([]);
  });

  it("automātisks labojums tikai ar zināmu avotu tekstu; dzimte saglabāta", () => {
    expect(rewriteExportClaimsWithoutEvidence("Automašīna izvesta no Latvijas 2019. gadā.", DEREG_FACTS)).toBe(
      "Automašīna noņemta no uzskaites 2019. gadā.",
    );
    expect(rewriteExportClaimsWithoutEvidence("Auto izvests 2019. gadā.", null)).toBe("Auto izvests 2019. gadā.");
  });
});

describe("eļļa un km diapazoni - formulas", () => {
  it("«nav veikta» ir apgalvojums, kanoniskā piebilde - nav", () => {
    expect(findOilSkippedClaims("Eļļas maiņa 2022. gadā izlaista.")).toHaveLength(1);
    expect(findOilSkippedClaims("Tas nenozīmē, ka eļļas maiņa nav veikta - tā var būt veikta neatkarīgā servisā.")).toEqual([]);
  });

  it("diapazons ir, slieksnis no dīlera ieraksta nav", () => {
    expect(findKmRangeSentences("Var parādīties no 120 000 līdz 180 000 km.")).toHaveLength(1);
    expect(findKmRangeSentences("Mainīts pie 140 000 km.")).toEqual([]);
  });
});
