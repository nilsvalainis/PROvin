/**
 * LIKUMS (Nils 01.01.2027): nepierādītu ražotāja eļļas intervālu atskaitē nerāda vispār un pret to nevērtē -
 * tikai fakti un intervālu grafiks. Pierādīts = admins, ražotāja plāns šim VIN vai rūpnīcas komplektācijas kods.
 */
import { describe, expect, it } from "vitest";
import { emptyAutoRecordsBlock, mergeSourceBlocksWithDefaults } from "@/lib/admin-source-blocks";
import { buildEngineOilFactsLines } from "@/lib/engine-oil-prompt-list";
import {
  buildOilIntervalSeriesForBlock,
  oilExceededIntervalsForBlock,
  oilIntervalNotesWithRequiredNotes,
  resolveOilIntervalOemWithSource,
} from "@/lib/oil-change-interval-chart";
import { buildOilChangeIntervalPdfHtml } from "@/lib/oil-change-intervals";
import { buildOilCommentFromFacts } from "@/lib/oil-comment-template";
import { findMisplacedOilNotSkippedNote, findOilThoughtProblem, OIL_NOT_SKIPPED_NOTE } from "@/lib/oil-interval-dealer-notes";
import { stripUnprovenOemFromOilText } from "@/lib/oil-unproven-oem";

const NOW = Date.UTC(2027, 0, 1);
const LANGS = ["lv", "en", "ru", "de"] as const;
const row = (date: string, odometer: string, works: string) => ({ date, odometer, works, location: "Vācija" });
/** Jebkurš vārds, kas nosauc ražotāja intervālu vai vērtē pret to. */
const JUDGES = /ražotāj|manufacturer|производител|Hersteller|pārsnie|iekļauj|atbilst|exceed|within|превыш|укладыва|überschr|30 000 km|15 000 km/i;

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
function car(vin: string, model: string, fuel: string, steps: number[]) {
  const b = emptyAutoRecordsBlock();
  b.outvinReport = { vehicleInfo: { vinCode: vin, model, fuel, engineCode: "" }, equipment: [] } as never;
  let km = 10_000;
  b.serviceWorks = [0, ...steps].map((s, i) => row(`10.03.${2016 + i}`, String((km += s)), "Engine oil change"));
  return b;
}

describe("nepierādīts ražotāja intervāls", () => {
  it.each([
    ["VAG mainīgais", rs5()],
    ["VAG fiksētais", rs5("(fixed)")],
    ["BMW dīzelis", car("WBA5R1C0XLFH42873", "BMW 320d", "Diesel", [28_000, 41_000])],
    ["Toyota", car("JTMRWRFV00D123456", "Toyota RAV4", "Petrol", [14_000, 22_000])],
    ["Škoda", car("TMBJJ7NE0L0123456", "Skoda Octavia", "Diesel", [29_000])],
  ])("%s: markas, dzinēja vai lauka teksta skaitlis nav pierādījums; tekstā, tabulā un faktos nav vērtējuma", (_n, b) => {
    const old = { ...b, oilChangeIntervalNotes: "Ražotāja intervāls: 30 000 km / 24 mēn. (DECA)" };
    expect(resolveOilIntervalOemWithSource(old)).toBeNull();
    expect(oilExceededIntervalsForBlock(old)).toEqual([]);
    for (const lang of LANGS) expect(buildOilCommentFromFacts(old, { lang, nowMs: NOW })).not.toMatch(JUDGES);
    const html = buildOilChangeIntervalPdfHtml(buildOilIntervalSeriesForBlock(old, { nowMs: NOW }), { omitCaution: true });
    expect(html).not.toMatch(/ražotāj|seg--over|seg--ok|int__over"|__tk"|__band"|cov-over/i);
    expect(html).toContain("Intervāla grafiks");
    const facts = buildEngineOilFactsLines(mergeSourceBlocksWithDefaults({ auto_records: old } as never), { nowMs: NOW })!.join("\n");
    expect(facts).toContain("NEMIN VISPĀR");
    expect(facts).not.toMatch(/garāks par ražotāja/);
  });

  it.each(LANGS)("RS5 %s: fakti paliek - maiņu skaits, periodi bez ierakstiem un viena atruna", (lang) => {
    const t = buildOilCommentFromFacts(rs5(), { lang, nowMs: NOW })!;
    expect(t).toMatch(/skaidri norādītas trīs|three engine oil changes are clearly|четко указаны три|drei Motorölwechsel eindeutig/);
    expect(t).toMatch(/viens ieraksts|one record|одна запись|einen Händlereintrag/);
    expect(t.split(OIL_NOT_SKIPPED_NOTE[lang])).toHaveLength(2);
    expect(findOilThoughtProblem(t)).toBeNull();
    expect(findMisplacedOilNotSkippedNote(t)).toBeNull();
    expect(oilIntervalNotesWithRequiredNotes({ ...rs5(), oilChangeIntervalNotes: t }, t, lang, { nowMs: NOW })).toBe(t);
  });
});

describe("pierādīts intervāls strādā kā līdz šim", () => {
  const steps = car("WBA5R1C0XLFH42873", "BMW 320d", "Diesel", [24_000, 31_000]);
  it("rūpnīcas kods un admina ievade", () => {
    const eq = { ...steps, outvinReport: { ...steps.outvinReport!, equipment: [{ code: "8KB", description: "Oil service interval 24 months/25,000 km" }] } } as never;
    expect(resolveOilIntervalOemWithSource(eq)).toMatchObject({ source: "equipment", oem: { km: 25_000, months: 24 } });
    const t = buildOilCommentFromFacts(eq, { lang: "lv", nowMs: NOW })!;
    expect(t).toMatch(/^Ražotāja intervāls: 25 000 km \/ 24 mēn\./);
    expect(t).toContain("pārsniedz ražotāja");
    expect(oilIntervalNotesWithRequiredNotes(eq, t, "lv", { nowMs: NOW })).toBe(t);
    const admin = { ...steps, oilIntervalChart: { rows: [], oemKm: 30_000, oemMonths: 24, highlightOverOem: true, useSavedRows: false } };
    expect(resolveOilIntervalOemWithSource(admin)?.source).toBe("admin");
  });
});

describe("vecais saglabātais teksts PDF attīrās pats", () => {
  it("RS5 HTML: ražotāja rinda un «pārsniedz» ārā, fakti paliek", () => {
    const old =
      "Ražotāja intervāls mainīgs: 15 000 līdz 30 000 km / 24 mēn. (DECA)<br><br><strong>Eļļas maiņu regularitāte</strong><br>Mums pieejamajos dīlera datos skaidri norādītas trīs dzinēja eļļas maiņas. Viens intervāls starp tām (34 585 km un 13 mēneši) pārsniedz ražotāja noteikto. Par laiku pirms pirmās un pēc pēdējās no tām eļļas maiņu ierakstu mums nav. Tas nenozīmē, ka eļļas maiņa nav veikta - apkope, iespējams, nav ievadīta starptautiskajā sistēmā, no kuras iegūstam datus.";
    const out = oilIntervalNotesWithRequiredNotes({ ...rs5(), oilChangeIntervalNotes: old }, old, "lv", { nowMs: NOW });
    expect(out).toBe(
      "<strong>Eļļas maiņu regularitāte</strong><br>Mums pieejamajos dīlera datos skaidri norādītas trīs dzinēja eļļas maiņas. Par laiku pirms pirmās un pēc pēdējās no tām eļļas maiņu ierakstu mums nav. Tas nenozīmē, ka eļļas maiņa nav veikta - apkope, iespējams, nav ievadīta starptautiskajā sistēmā, no kuras iegūstam datus.",
    );
  });
  it("vērtējumu aiz komata nogriež, faktu atstāj; karājošos atrunu un tukšu virsrakstu izmet", () => {
    expect(stripUnprovenOemFromOilText("Starp tām ir 28 000 km un 13 mēneši, kas pēc nobraukuma iekļaujas ražotāja noteiktajā intervālā.")).toBe("Starp tām ir 28 000 km un 13 mēneši.");
    expect(stripUnprovenOemFromOilText("There are 28 000 km and 13 months between them, which exceeds the manufacturer interval.")).toBe("There are 28 000 km and 13 months between them.");
    expect(stripUnprovenOemFromOilText("Между ними 28 000 км, что превышает интервал производителя.")).toBe("Между ними 28 000 км.");
    expect(stripUnprovenOemFromOilText("Dazwischen liegen 28 000 km, das überschreitet das Herstellerintervall.")).toBe("Dazwischen liegen 28 000 km.");
    expect(stripUnprovenOemFromOilText("Norādītas divas maiņas.\n\nRažotāja intervāls\nIntervāls pārsniedz ražotāja noteikto. Tas nenozīmē, ka eļļas maiņa nav veikta.")).toBe("Norādītas divas maiņas.");
    expect(stripUnprovenOemFromOilText("Eļļas maiņas veiktas regulāri no 2018. līdz 2022. gadam.")).toBe("Eļļas maiņas veiktas no 2018. līdz 2022. gadam.");
  });
  it("faktus, plānotās apkopes un citus mezglus neaiztiek; otrreiz nemaina", () => {
    const t = "Šīs maiņas ir ražotāja plānotās apkopes, kas pēc ražotāja programmas ietver motoreļļas un eļļas filtra maiņu. Intervāli starp tām ir no 29 660 līdz 38 620 km. Ātrumkārbas eļļas intervāls pēc ražotāja plāna ir 60 000 km.";
    expect(stripUnprovenOemFromOilText(t)).toBe(t);
  });

  it("īstu saglabātu tekstu veidi (284 atskaites): vērtējums ārā, fakts un gramatika paliek", () => {
    const cases: [string, string][] = [
      ["Dīlera dati uzrāda regulāras un konsekventas dzinēja eļļas maiņas Vācijā.", "Dīlera dati uzrāda dzinēja eļļas maiņas Vācijā."],
      ["Pēdējā maiņa 01.02.2024. Kopumā eļļas maiņas ir veiktas atbilstoši nosacījumiem.", "Pēdējā maiņa 01.02.2024."],
      ["Pēdējā maiņa 01.02.2024. Pilsētas režīmā eļļas maiņu ieteicams veikt ik pēc 8 000-10 000 km.", "Pēdējā maiņa 01.02.2024."],
      ["Garākais posms ir 33 345 km (pārsniegums par 3 345 km).", "Garākais posms ir 33 345 km."],
      ["Ražotāja intervāls: 15 000 km / 12 mēn.\n(1.4 TSI, fiksētais intervāls).\n\nPēdējā maiņa 01.02.2024.", "Pēdējā maiņa 01.02.2024."],
      ["Intervālu dinamika un atbilstība\nStarp maiņām ir 20 000 km.", "Intervālu dinamika\nStarp maiņām ir 20 000 km."],
      ["Izmantota BMW Longlife-04 motoreļļa.", "Izmantota BMW Longlife-04 motoreļļa."],
    ];
    for (const [from, to] of cases) {
      expect(stripUnprovenOemFromOilText(from)).toBe(to);
      expect(stripUnprovenOemFromOilText(to)).toBe(to);
    }
  });
});
