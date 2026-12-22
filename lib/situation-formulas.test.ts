/** Likumi kā formulas, 3. daļa (22.12.2026): jauns auto, stāvēšana, bojājumu smagums, summu veidi. Izdomāti dati. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import golden from "@/lib/ai-eval/fixtures/golden-comments.json";
import { createDefaultSourceBlocks } from "@/lib/admin-source-blocks";
import { runDeterministicCritic } from "@/lib/ai-critic";
import { SITUATION_MAP_MAX_CHARS, buildSituationMap } from "@/lib/ai-situation-map";
import { damageAmountKindsLine, damageSeverityOf, findDamageAmountMixups, findDamageSeverityMismatches, type DamageSeverityFacts } from "@/lib/damage-severity";
import { buildLawOrderContext } from "@/lib/law-order-context";
import { findNewCarPowertrainFocus, isPracticallyNewCar } from "@/lib/new-car-formula";
import { checkAiCommentLint } from "@/lib/pre-pdf-ai-lint";
import { beforeSaleStandstill, findStandstillReasonGuess, serviceStandstills, standstillSentenceLv, textMentionsStandstill } from "@/lib/service-standstill";

const NOW = new Date("2026-12-22T10:00:00Z");

describe("praktiski jauns auto (08.12): līdz 24 mēn. un zem 30 000 km", () => {
  it("robežas; bez nobraukuma vai vecuma neapgalvo", () => {
    expect(isPracticallyNewCar({ ageMonths: 24, km: 29_999 })).toBe(true);
    expect(isPracticallyNewCar({ ageMonths: 25, km: 10_000 })).toBe(false);
    expect(isPracticallyNewCar({ ageMonths: 12, km: 30_000 })).toBe(false);
    expect(isPracticallyNewCar({ ageMonths: 12, km: null })).toBe(false);
    expect(isPracticallyNewCar({ ageMonths: null, km: 5_000 })).toBe(false);
  });

  it("mehānikas akcents atrasts; virsbūve, garantija un konkrēts ieraksts - nē", () => {
    expect(findNewCarPowertrainFocus("Testa braucienā jāpārbauda kārbas darbība.")).toHaveLength(1);
    expect(findNewCarPowertrainFocus("Dzinējam raksturīgs ķēdes nolietojums.")).toHaveLength(1);
    for (const s of [
      "Virsbūve jāpārbauda ar krāsas biezuma mērītāju.",
      "Dokumentos jāpārbauda dzinēja un kārbas garantijas termiņš.",
      "Dzinēja atsaukuma izpilde jāpārbauda pie dīlera.",
      "2026. gadā mainīts turbokompresors - jāpārbauda dokumenti.",
      "Auto aprīkots ar 1,5 l dzinēju un automātisko kārbu.",
    ]) {
      expect(findNewCarPowertrainFocus(s), s).toEqual([]);
    }
  });
});

describe("stāvēšana ilgāk par 3 nedēļām", () => {
  const row = (date: string, odometer: string) => ({ date, odometer });

  it("dīlera ieraksti ar to pašu nobraukumu: vairāki darbi = viena stāvēšana, datumi un nedēļas no koda", () => {
    const s = serviceStandstills([row("01.03.2024", "80 000"), row("20.03.2024", "80 010"), row("12.04.2024", "80 020"), row("10.03.2025", "95 000")]);
    expect(s).toEqual([{ kind: "service", fromDate: "01.03.2024", toDate: "12.04.2024", weeks: 6 }]);
    expect(standstillSentenceLv(s[0]!)).toBe(
      "Starp dīlera ierakstiem 01.03.2024 un 12.04.2024 ir 6 nedēļas bez nobraukuma pieauguma; iemesls datos nav redzams.",
    );
  });

  it("tieši 21 diena, jauna auto sagatavošana, nobraukuma pieaugums un > gads - nav stāvēšana", () => {
    expect(serviceStandstills([row("01.03.2024", "80 000"), row("22.03.2024", "80 000")])).toEqual([]);
    expect(serviceStandstills([row("01.03.2024", "8"), row("01.05.2024", "15")])).toEqual([]);
    expect(serviceStandstills([row("01.03.2024", "80 000"), row("01.05.2024", "81 000")])).toEqual([]);
    expect(serviceStandstills([row("01.03.2022", "80 000"), row("01.05.2024", "80 000")])).toEqual([]);
  });

  it("pirms pārdošanas: tikai ievestam auto ar apstiprinātu LV datumu", () => {
    const base = { importedFromLv: "Vācija", lvFirstRegDate: "01.09.2026", lvFirstRegDerived: false, listingCreated: "15.11.2026", readings: [{ date: "03.09.2026", km: 90_000 }, { date: "15.11.2026", km: 90_120 }] };
    expect(beforeSaleStandstill(base)).toMatchObject({ kind: "before_sale", weeks: 11 });
    expect(beforeSaleStandstill({ ...base, importedFromLv: "" })).toBeNull();
    expect(beforeSaleStandstill({ ...base, lvFirstRegDerived: true })).toBeNull();
    expect(beforeSaleStandstill({ ...base, lvFirstRegDate: "01.09.2020" })).toBeNull();
  });

  it("iemesla minējums atrasts; kanons un mēneša forma ir pieminēšana", () => {
    const s = serviceStandstills([row("01.03.2024", "80 000"), row("12.04.2024", "80 000")])[0]!;
    expect(findStandstillReasonGuess("No 01.03.2024 līdz 12.04.2024 auto, visticamāk, remontēts.", s)).toBeTruthy();
    expect(findStandstillReasonGuess(standstillSentenceLv(s), s)).toBeNull();
    expect(textMentionsStandstill("No 03.2024 līdz 04.2024 nobraukums nav audzis.", s)).toBe(true);
    expect(textMentionsStandstill("Nobraukums aug vienmērīgi.", s)).toBe(false);
  });
});

describe("bojājumu smaguma klase", () => {
  it("nesošās daļas tikai pēc apraksta, nekad pēc summas; «Front End» bez summas nav «kosmētisks»", () => {
    expect(damageSeverityOf({ descriptionLv: "Total loss" })).toBe("total_loss");
    expect(damageSeverityOf({ descriptionLv: "Nostrādājis drošības spilvens", amount: "900 €" })).toBe("structural");
    expect(damageSeverityOf({ descriptionLv: "Bojājuma ieraksts", amount: "1 000 - 2 000 €" })).toBe("cosmetic");
    expect(damageSeverityOf({ descriptionLv: "Bojājuma ieraksts", amount: "14 000 €" })).toBe("medium");
    expect(damageSeverityOf({ descriptionLv: "Front End" })).toBe("unknown");
    expect(damageSeverityOf({ descriptionLv: "Ierāmēts numurs" })).toBe("unknown");
  });

  const f = (byYear: DamageSeverityFacts["byYear"]): DamageSeverityFacts => ({ byYear, worst: "unknown" });

  it("teksts runā pretī datiem - trauksme; pareizs, nosacīts un nezināms - nē", () => {
    const medium = f([{ year: "2021", severity: "medium" }]);
    const mixed = f([{ year: "2019", severity: "cosmetic" }, { year: "2021", severity: "medium" }]);
    const mild = f([{ year: "2019", severity: "cosmetic" }]);
    expect(findDamageSeverityMismatches("Fiksētie bojājumi ir nelieli un kosmētiski.", medium)).toHaveLength(1);
    expect(findDamageSeverityMismatches("2019. gada bojājumi ir kosmētiski.", mixed)).toEqual([]);
    expect(findDamageSeverityMismatches("2021. gada bojājumi ir kosmētiski.", mixed)).toHaveLength(1);
    expect(findDamageSeverityMismatches("Fiksētie bojājumi ir nelieli.", mixed)).toEqual([]);
    expect(findDamageSeverityMismatches("2019. gadā bijis smags bojājums.", mild)).toHaveLength(1);
    expect(findDamageSeverityMismatches("Nav smagu bojājumu.", mild)).toEqual([]);
    expect(findDamageSeverityMismatches("Jāpārbauda, vai bojājums skāris nesošās daļas.", mild)).toEqual([]);
    expect(findDamageSeverityMismatches("Bojājumi ir nelieli.", f([{ year: "2021", severity: "unknown" }]))).toEqual([]);
  });
});

describe("remonta summas pret apdrošināšanas summām", () => {
  const facts = [
    { kind: "insurance" as const, lo: 5_600, hi: 5_600 },
    { kind: "repair" as const, lo: 8_000, hi: 9_000 },
  ];

  it("sajaukts veids vai saskaitītas summas - trauksme; pareizs apzīmējums - nē", () => {
    expect(findDamageAmountMixups("Remonta izmaksas bija 5 600 €.", facts)).toHaveLength(1);
    expect(findDamageAmountMixups("Apdrošināšanas atlīdzība ir 9 000 €.", facts)).toHaveLength(1);
    expect(findDamageAmountMixups("Kopējie zaudējumi ir 14 600 €.", facts)).toHaveLength(1);
    for (const s of ["LTAB atlīdzība 5 600 €.", "Remonta tāme 8 000 €.", "Zaudējumu summa 5 600 €.", "Auto pārdots par 12 000 €."]) {
      expect(findDamageAmountMixups(s, facts), s).toEqual([]);
    }
    expect(damageAmountKindsLine(facts)).toContain("apdrošināšanas atlīdzība 5600 €; remonta aplēse 8000-9000 €");
    expect(damageAmountKindsLine(facts.slice(0, 1))).toBe("");
  });
});

describe("karte -> critic -> pirms PDF (viens aprēķins)", () => {
  function newCar() {
    const b = createDefaultSourceBlocks();
    b.csdd = {
      ...b.csdd,
      makeModel: "SKODA OCTAVIA",
      registrationNumber: "XX0000",
      registrationStatus: "Reģistrēts",
      firstRegistration: "2025-12-02",
      mileageHistory: [{ date: "02.12.2026", odometer: "18 000", country: "Latvija" }],
    } as typeof b.csdd;
    b.auto_records = {
      ...b.auto_records,
      serviceWorks: [
        { date: "01.03.2026", odometer: "9 000", works: "Durvju nomaiņa" },
        { date: "20.04.2026", odometer: "9 000", works: "Krāsošana" },
      ] as typeof b.auto_records.serviceWorks,
    };
    b.ltab = { ...b.ltab, rows: [{ incidentNo: "1", csngDate: "20.02.2026", lossAmount: "4 200 €" }] } as typeof b.ltab;
    return b;
  }

  it("karte satur formulas, critic un pirms-PDF pārbaude saka to pašu", () => {
    const map = buildSituationMap({ vin: null, sourceBlocks: newCar() }, { now: NOW });
    expect(map.practicallyNew).toBe(true);
    expect(map.text).toContain("PRAKTISKI JAUNS AUTO: JĀ");
    expect(map.text).toContain("Starp dīlera ierakstiem 01.03.2026 un 20.04.2026 ir 7 nedēļas");
    expect(map.text).toContain("2026 - vidēja apjoma");
    expect(map.text.length).toBeLessThanOrEqual(SITUATION_MAP_MAX_CHARS);

    const text = "Testa braucienā jāpārbauda kārbas darbība. 2026. gada bojājums ir kosmētisks.";
    const critic = runDeterministicCritic([{ id: "inspection", label: "a", text }], { evidenceText: "", intermediary: false, situation: map });
    expect(critic.map((c) => c.kind)).toEqual(["situacija", "fakts"]);
    expect(runDeterministicCritic([{ id: "technical_risks", label: "a", text: "Dzinējam raksturīga noplūde." }], { evidenceText: "", intermediary: false, situation: map })).toEqual([]);

    const order = buildLawOrderContext({ sourceBlocks: newCar(), vin: null, now: NOW });
    const ids = (label: string, t: string) => checkAiCommentLint([{ label, text: t }], { totalLossFound: false, order }).map((x) => x.id);
    expect(ids("Ieteikumi klātienes apskatei", text)).toEqual(["law_new_car_focus", "law_damage_severity"]);
    expect(ids("NOBRAUKUMA VĒSTURES KOMENTĀRS", "Nobraukums aug vienmērīgi.")).toEqual(["law_standstill_missing"]);
    expect(ids("NOBRAUKUMA VĒSTURES KOMENTĀRS", standstillSentenceLv(map.standstills![0]!))).toEqual([]);
    expect(ids("LTAB", "Remonta izmaksas bija 4 200 €.")).toContain("law_damage_amount_kind");
  });

  it("vecs auto bez bojājumiem - nevienas jaunas rindas kartē", () => {
    const b = createDefaultSourceBlocks();
    b.csdd = { ...b.csdd, registrationNumber: "XX0000", firstRegistration: "2015-04-10", registrationStatus: "Reģistrēts" };
    expect(buildSituationMap({ vin: null, sourceBlocks: b }, { now: NOW }).text).not.toMatch(/JAUNS AUTO|nedēļas|smagums|Summu veidi/);
  });

  it("etaloni: bojājumu smagums nav sajaukts tekstos ar kosmētiskiem datiem", () => {
    const fewShot = readFileSync(path.join(process.cwd(), "data/kb/examples/04-few-shot-paraugi.md"), "utf8");
    const mild: DamageSeverityFacts = { byYear: [{ year: "2019", severity: "cosmetic" }], worst: "cosmetic" };
    for (const t of [...golden.filter((g) => g.expectPass).map((g) => g.text), fewShot]) {
      expect(findDamageSeverityMismatches(t, mild)).toEqual([]);
    }
  });
});
