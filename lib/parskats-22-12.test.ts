/** Neatkarīgā pārskata (22.12.2026) kļūdas - katrai savs piemērs. Princips: pareizu vai Nila tekstu kods klusi nemaina. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createDefaultSourceBlocks } from "@/lib/admin-source-blocks";
import { runDeterministicCritic } from "@/lib/ai-critic";
import { buildSituationMap } from "@/lib/ai-situation-map";
import { damageSeverityOf } from "@/lib/damage-severity";
import { applyFlashMaxReviewFinding, isWarningOnlyFinding } from "@/lib/flash-max-final-review";
import { INTERMEDIARY_REPLACEMENT_SENTENCE as REPL, rewriteSellerHistoryAsks } from "@/lib/intermediary-import-guard";
import { ensureOilNotSkippedNote, findOdometerCorrectionMismatches, findOemOilIntervalClaims, stripOemOilIntervalClaims, type OdometerLawFacts } from "@/lib/law-order-guards";
import { findNewCarPowertrainFocus } from "@/lib/new-car-formula";
import { beforeSaleStandstill } from "@/lib/service-standstill";

const { generate } = vi.hoisted(() => ({ generate: vi.fn<() => Promise<string>>() }));
vi.mock("@/lib/admin-ai-dispatch", async (orig) => ({ ...(await orig<object>()), adminGenerateExpertText: generate }));
import { generateMileageCommentWithAi } from "@/lib/admin-ai-mileage-comment";

describe("2: lūgums pārdevējam ārā, fakts paliek", () => {
  it("fakta daļa vārds vārdā", () => {
    expect(rewriteSellerHistoryAsks("No 2020. līdz 2022. gadam nobraukts tikai ap 5 000 km gadā, neparasti maz - pajautājiet pārdevējam par nobraukumu.", true)).toBe(
      `No 2020. līdz 2022. gadam nobraukts tikai ap 5 000 km gadā, neparasti maz. ${REPL}`,
    );
    expect(rewriteSellerHistoryAsks("Fiksēts kritums par 60 000 km, tā ir odometra manipulācija - lūdziet pārdevējam paskaidrojumu par nobraukumu.", true)).toBe(
      `Fiksēts kritums par 60 000 km, tā ir odometra manipulācija. ${REPL}`,
    );
    expect(rewriteSellerHistoryAsks("Tā kā 2014. gadā bijis remonts, pajautājiet pārdevējam par remontu; krāsa ir oriģināla.", true)).toBe(
      `2014. gadā bijis remonts. ${REPL} Krāsa ir oriģināla.`,
    );
  });

  it("ja fakts ir pašā lūgumā - teikumu nemaina, critic tikai brīdina", () => {
    const t = "Pajautājiet pārdevējam, kāpēc nobraukums divos gados audzis tikai par 9 900 km.";
    expect(rewriteSellerHistoryAsks(t, true)).toBe(t);
    const f = runDeterministicCritic([{ id: "mileage", label: "n", text: t }], { evidenceText: "", intermediary: true });
    expect(f).toHaveLength(1);
    expect(isWarningOnlyFinding(f[0]!)).toBe(true);
    expect(applyFlashMaxReviewFinding(t, f[0]!)).toBe(t);
  });

  describe("nobraukuma lauks (AI - mock)", () => {
    beforeEach(() => generate.mockReset());
    it("tempa anomālija paliek, lūgums pazūd", async () => {
      const b = createDefaultSourceBlocks();
      const km = [["15.06.2018", "70000", "Vācija"], ["15.06.2019", "97000", "Vācija"], ["15.06.2020", "124000", "Vācija"], ["15.06.2021", "129000", "Nīderlande"], ["15.06.2022", "133900", "Nīderlande"], ["15.06.2023", "155000", "Nīderlande"], ["15.06.2024", "176000", "Nīderlande"]];
      b.csdd = { ...b.csdd, comments: "Nav piemērojams - auto nav reģistrēts LV." };
      b.carvertical = { ...b.carvertical, serviceHistory: km.map(([date, odometer, country]) => ({ date: date!, odometer: odometer!, country: country! })) };
      b.listing_analysis = { ...b.listing_analysis, listingPasteRaw: "Pārdod autoplacis, tikko ievests no Nīderlandes." };
      expect(buildSituationMap({ vin: null, sourceBlocks: b }).intermediaryImport).toBe(true);
      generate.mockResolvedValue("No 2020. līdz 2022. gadam nobraukts tikai ap 5 000 km gadā, neparasti maz - pajautājiet pārdevējam par nobraukumu.");
      const out = await generateMileageCommentWithAi({ sessionId: "t", vin: null, listingUrl: null, customerName: null, notes: null, sourceBlocks: b });
      expect(out).toContain("neparasti maz");
      expect(out).toMatch(/5 000 km gadā/);
      expect(out).not.toMatch(/pajautājiet/i);
    });
  });
});

describe("3: bojājumu smagums", () => {
  it.each([
    ["Auto norakstīts", "total_loss"],
    ["Transportlīdzeklis norakstīta statusā", "total_loss"],
    ["Drošības spilveni nav nostrādājuši", "unknown"],
    ["Airbags not deployed", "unknown"],
    ["Not a total loss", "unknown"],
    ["Durvju rāmis saskrāpēts", "cosmetic"],
    ["Nav braucams, bojāts lonžerons", "structural"],
    ["Rāmis deformēts", "structural"],
  ])("%s -> %s", (descriptionLv, expected) => expect(damageSeverityOf({ descriptionLv })).toBe(expected));
});

it("4: īsā piebilde jau ir - otru neliek", () => {
  for (const t of [
    "Eļļas maiņas intervāls ir pārsniegts, bet tas nenozīmē, ka maiņa nav veikta.",
    "Eļļas maiņas intervāls ir pārsniegts. Tas nenozīmē, ka eļļas maiņa nav veikta.",
  ]) expect(ensureOilNotSkippedNote(t)).toBe(t);
});

it("5: pirms pārdošanas - tikai, ja nobraukums zināms un nav audzis", () => {
  const base = { importedFromLv: "Vācija", lvFirstRegDate: "15.01.2026", lvFirstRegDerived: false, listingCreated: "15.11.2026" };
  const r = (date: string, km: number) => ({ date, km });
  expect(beforeSaleStandstill({ ...base, readings: [r("15.01.2026", 90_000), r("15.11.2026", 104_000)] })).toBeNull();
  expect(beforeSaleStandstill({ ...base, readings: [] })).toBeNull();
  expect(beforeSaleStandstill({ ...base, readings: [r("15.01.2026", 90_000)] })).toBeNull();
  expect(beforeSaleStandstill({ ...base, readings: [r("15.01.2026", 90_000), r("15.11.2026", 90_050)] })).toMatchObject({ weeks: 43 });
});

it("6: motora pārsegs ir virsbūve", () => {
  expect(findNewCarPowertrainFocus("Motora pārsegs jāpārbauda ar krāsas biezuma mērītāju.")).toEqual([]);
  expect(findNewCarPowertrainFocus("Zem motora pārsega jāpārbauda turbīnas nolietojums.")).toHaveLength(1);
});

describe("7: odometra korekcija - tikai brīdinājums", () => {
  const odo = { odometerCorrection: null, rollbacks: [{ fromKm: 212_400, toKm: 150_000, minDropKm: 62_400 }], odometerLowReadings: [], mileageKms: [212_400, 150_000], mileageReadings: [], latestKm: 150_000, listingMileage: null } as unknown as OdometerLawFacts;
  it("«ap 210 000 km» un diapazons, kurā ir fakts - bez trauksmes", () => {
    for (const t of ["Pirms manipulācijas nobraukums bija ap 210 000 km.", "Odometra korekcija ir 60 000-70 000 km.", "Odometra korekcija ir 60 000 līdz 70 000 km."]) {
      expect(findOdometerCorrectionMismatches(t, odo), t).toEqual([]);
    }
  });
  it("cits skaitlis: critic neiesaka dzēst manipulācijas teikumu", () => {
    const t = "Fiksēta odometra manipulācija par 90 000 km.";
    const f = runDeterministicCritic([{ id: "mileage", label: "n", text: t }], { evidenceText: "", intermediary: false, odometer: odo });
    expect(f.map((x) => x.replace)).toEqual([t]);
  });
});

it("8: PROVIN ieteikums un «intervāls ievērots» nav ražotāja norma; teikumu ar gadu kods neizmet", () => {
  const ok = "Eļļas maiņa ieteicama biežāk par ražotāja intervālu - ik pēc 10 000-12 000 km. Ražotāja garantija 5 gadi, apkopes intervāls ievērots.";
  expect(findOemOilIntervalClaims(ok)).toEqual([]);
  expect(stripOemOilIntervalClaims(ok)).toBe(ok);
  const fact = "Eļļa mainīta 2021. gadā, ražotāja intervāls ir 30 000 km.";
  expect(findOemOilIntervalClaims(fact)).toHaveLength(1);
  expect(stripOemOilIntervalClaims(fact)).toBe(fact);
  expect(stripOemOilIntervalClaims("Ražotājs nosaka eļļas maiņu ik pēc 30 000 km. Teksts.")).toBe("Teksts.");
});

it("starpnieki: gads pirms lūguma bez komata ir fakts - teikums paliek", async () => {
  const { splitSellerAsk } = await import("@/lib/intermediary-import-guard");
  expect(splitSellerAsk("Auto 2019. gadā bijis negadījumā un ieteicams pajautāt pārdevējam par remontu.")).toBeNull();
});
