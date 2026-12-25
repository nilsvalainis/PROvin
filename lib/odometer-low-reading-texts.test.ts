import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const generateJson = vi.fn();
vi.mock("@/lib/admin-ai-dispatch", () => ({ adminGenerateJsonText: (o: unknown) => generateJson(o) }));

import {
  LOW_READING_CROSS_COUNTRY_CAUTIOUS_KM,
  LOW_READING_PROVEN_DROP_KM,
  classifyLowOdometerReadings,
  enforceOdometerLowReadingText,
  odometerLowReadingSentenceLv,
  odometerLowReadingTextsLv,
  type OdometerLowReading,
} from "@/lib/odometer-isolated-low";
import { CROSS_COUNTRY_CAUTIOUS_DROP_MAX_KM } from "@/lib/canonical-facts-sheet";
import { ODOMETER_CORRECTION_MIN_PROVABLE_KM } from "@/lib/odometer-correction-estimate";
import { isCodeProtectedSentence } from "@/lib/code-protected-sentences";
import { maskOdometerSentences, unmaskOdometerSentences } from "@/lib/odometer-low-reading-i18n";
import { translateClientReportTexts } from "@/lib/client-report-translate";
import { checkTranslatedPdfTexts } from "@/lib/pdf-translation-fact-check";

/** Izdomāti rādījumi. */
const ISOLATED = [
  { date: "10.02.2016", km: 61_000 },
  { date: "12.03.2018", km: 101_200 },
  { date: "15.03.2019", km: 12_170 },
  { date: "16.03.2020", km: 141_900 },
];
const PROVEN = [
  { date: "04.02.2015", km: 90_000, country: "Vācija" },
  { date: "10.02.2019", km: 254_000, country: "Vācija" },
  { date: "20.08.2019", km: 118_500, country: "Latvija" },
  { date: "21.08.2020", km: 129_000, country: "Latvija" },
];
const SMALL_CROSS = [
  { date: "04.02.2015", km: 30_000, country: "Vācija" },
  { date: "10.02.2019", km: 104_000, country: "Vācija" },
  { date: "20.08.2019", km: 96_500, country: "Latvija" },
  { date: "21.08.2020", km: 108_000, country: "Latvija" },
];
const only = (xs: Parameters<typeof classifyLowOdometerReadings>[0]) => {
  const lows = classifyLowOdometerReadings(xs);
  expect(lows).toHaveLength(1);
  return lows[0]!;
};

describe("nobraukuma teksts pēc Nila 25.12 versijas", () => {
  it("izolēts rādījums: korekcija pirmā, tad aprēķins, ievades kļūda tikai kā alternatīva", () => {
    expect(odometerLowReadingSentenceLv({ ...only(ISOLATED), listingStated: true })).toBe(
      "12.03.2018 fiksēti 101 200 km, bet 15.03.2019 tikai 12 170 km - par 89 030 km mazāk. " +
        "Tā var būt odometra korekcija pirms 03.2019, un faktiskais nobraukums var būt lielāks par sludinājumā norādīto. " +
        "Lai rādījums būtu īsts, no 03.2019 līdz 03.2020 būtu jānobrauc ap 130 000 km - ap 129 000 km gadā. " +
        "Ja, ievadot rādījumu, izlaists viens cipars (piemēram, 121 570 km), secība ir vienmērīga - ap 20 000 km gadā. " +
        "Diagnostikā ieteicams salīdzināt nobraukumu vairākos vadības blokos.",
    );
  });

  it("pierādāms kritums ievešanas brīdī: manipulācija, bez ievades kļūdas versijas", () => {
    expect(odometerLowReadingSentenceLv({ ...only(PROVEN), listingStated: true })).toBe(
      "10.02.2019 fiksēti 254 000 km, bet 20.08.2019 tikai 118 500 km - par 135 500 km mazāk. " +
        "Tā ir odometra manipulācija: turpmākie rādījumi pieaug no zemākā līmeņa, tātad nobraukums samazināts pirms reģistrācijas Latvijā. " +
        "Faktiskais nobraukums ir lielāks par sludinājumā norādīto. " +
        "Diagnostikā ieteicams salīdzināt nobraukumu vairākos vadības blokos.",
    );
  });

  it("mazāks kritums starp valstīm, jūdžu attiecība un pēdējais rādījums - tikai «iespējama»", () => {
    expect(odometerLowReadingSentenceLv(only(SMALL_CROSS))).toContain("Iespējama odometra korekcija vai datu neatbilstība starp valstu reģistriem: ");
    const miles: OdometerLowReading = { ...only(PROVEN), prevKm: 160_934, km: 100_000 };
    expect(odometerLowReadingSentenceLv(miles)).not.toContain("manipulācija");
    const last = only(PROVEN.slice(0, 3));
    expect(odometerLowReadingSentenceLv(last)).toMatch(/Iespējama odometra korekcija, tāpēc/);
    expect(odometerLowReadingSentenceLv(last)).not.toMatch(/turpmākie|Lai rādījums|Ja, ievadot/);
  });

  it("īss posms (< 6 mēn.) - bez gada tempa; nav derīga cipara - bez ievades kļūdas teikuma", () => {
    const l = only(ISOLATED);
    const short = { ...l, nextDate: "10.06.2019", nextT: Date.UTC(2019, 5, 10) };
    const t = odometerLowReadingSentenceLv(short);
    expect(t).toContain("būtu jānobrauc ap 130 000 km.");
    const noDigit = odometerLowReadingSentenceLv({ ...l, km: 55_555 });
    expect(noDigit).not.toContain("Ja, ievadot");
  });

  it("nevienmērīga secība netiek saukta par vienmērīgu", () => {
    const l = only([
      { date: "10.02.2010", km: 11_000 },
      { date: "12.03.2018", km: 148_000 },
      { date: "15.03.2020", km: 90_400 },
      { date: "16.03.2022", km: 236_000 },
    ]);
    expect(odometerLowReadingSentenceLv(l)).toMatch(/\(piemēram, 190 400 km\), secība ir vienmērīga/);
    expect(odometerLowReadingSentenceLv({ ...l, nextKm: 260_000 })).toMatch(/rādījums iekļaujas secībā - vidēji ap 28 000 km gadā/);
  });

  it("sliekšņi ir tie paši, kas korekcijas aprēķinā un faktu lapā", () => {
    expect(LOW_READING_PROVEN_DROP_KM).toBe(ODOMETER_CORRECTION_MIN_PROVABLE_KM);
    expect(LOW_READING_CROSS_COUNTRY_CAUTIOUS_KM).toBe(CROSS_COUNTRY_CAUTIOUS_DROP_MAX_KM);
  });

  it("vairāki rādījumi: ieteikums vienreiz; ievietošana idempotenta, vecais šablons no AI ārā", () => {
    const lows = [only(PROVEN), only(ISOLATED)];
    expect(odometerLowReadingTextsLv(lows).join(" ").match(/Diagnostikā ieteicams/g)).toHaveLength(1);
    const old =
      "Vēsture sākas Vācijā. 15.03.2019 rādījums (12 170 km) ir par 89 030 km zemāks nekā 12.03.2018 ierakstā (101 200 km). Vienlaikus ir citas ticamas alternatīvas, ko nevar pilnībā izslēgt, piemēram, datu ievades kļūda.";
    const out = enforceOdometerLowReadingText(old, lows, { insertParagraph: 0 });
    expect(out).toBe(`Vēsture sākas Vācijā. ${odometerLowReadingTextsLv(lows).join(" ")}`);
    expect(enforceOdometerLowReadingText(out, lows, { insertParagraph: 0 })).toBe(out);
  });
});

const ALL = [
  { ...only(ISOLATED), listingStated: true },
  { ...only(PROVEN), listingStated: true },
  only(PROVEN),
  only(SMALL_CROSS),
  only(PROVEN.slice(0, 3)),
  { ...only(PROVEN), country: "Polija" },
  { ...only(ISOLATED), nextKm: 190_000 },
  { ...only(ISOLATED), nextT: Date.UTC(2019, 5, 10) },
].map((l) => odometerLowReadingSentenceLv(l));

describe("visas valodas un aizsardzība", () => {
  it("katrs teikums ir aizsargāts no noslēguma pārbaudes labojumiem", () => {
    for (const t of ALL) for (const s of t.split(/(?<=\.)\s+(?=[\p{Lu}\d])/u)) expect(isCodeProtectedSentence(s), s).toBe(true);
  });

  it.each(["en", "ru", "de"] as const)("%s: iztulkots katrs teikums, skaitļi un datumi nemainās", (lang) => {
    for (const lv of ALL) {
      const m = maskOdometerSentences(`Ievads. ${lv} Beigas.`, lang);
      expect(m.text.replace(/\[\[PV\d+\]\]/g, "").replace(/\s+/g, " ")).toBe("Ievads. Beigas.");
      const out = unmaskOdometerSentences(m.text, m.sentences)!;
      expect(out).not.toMatch(/undefined|rādījum|nobrauk|korekcij|[—–]/);
      const nums = (s: string) => (s.match(/\d+/g) ?? []).sort();
      expect(nums(out)).toEqual(nums(lv));
      expect(checkTranslatedPdfTexts({ lv: { "main.mileageComment": lv }, translated: { "main.mileageComment": out }, lang })).toEqual([]);
    }
  });

  it("AI tulkojums saņem zīmes, gala tekstā ir koda teikumi", async () => {
    generateJson.mockReset().mockImplementation(async (o: { userPrompt: string }) => {
      expect(o.userPrompt).not.toContain("fiksēti");
      return o.userPrompt.slice(o.userPrompt.indexOf("{")).replace("Ievads.", "Intro.");
    });
    const r = await translateClientReportTexts({ a: `Ievads. ${ALL[0]}` }, "en");
    expect(generateJson).toHaveBeenCalledTimes(1);
    expect(r.texts.a).toMatch(/^Intro\. 12\.03\.2018: 101 200 km recorded, but on 15\.03\.2019 only 12 170 km/);
    expect(r.mismatchKeys).toEqual([]);
  });

  it("modelis pazaudē zīmi - lauku tulko parasti, teikums nepazūd", async () => {
    generateJson.mockReset().mockResolvedValueOnce(JSON.stringify({ a: "Intro." })).mockResolvedValue(JSON.stringify({ a: "Pilns AI tulkojums" }));
    const r = await translateClientReportTexts({ a: `Ievads. ${ALL[1]}` }, "de");
    expect((generateJson.mock.calls[1]![0] as { userPrompt: string }).userPrompt).toContain("odometra manipulācija");
    expect(r.texts.a).toBe("Pilns AI tulkojums");
  });
});
