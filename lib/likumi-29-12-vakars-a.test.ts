/**
 * Nila 29.12.2026 vakara lēmumi kodā - 1. daļa: kopsavilkuma garums + dīkstāves (2), odometra starpība līdz 1 000 km (3),
 * eļļas atrunas novietojums (7). Aprēķins pirms AI / labojums pēc AI / brīdinājums pirms PDF - bez AI izsaukumiem.
 * Teksti izdomāti (bez īstiem VIN un klientu datiem).
 */
import { describe, expect, it } from "vitest";

import { createDefaultSourceBlocks } from "@/lib/admin-source-blocks";
import { ADMIN_SUMMARY_SECTION_SUMMARY_HEADING } from "@/lib/admin-workspace-field-labels";
import { applyExpertFieldGuards } from "@/lib/ai-expert-field-guards";
import { LENGTH_RULES_V2_SUMMARY } from "@/lib/ai-length-rules-v2";
import { buildLawOrderContext } from "@/lib/law-order-context";
import { ensureOilNotSkippedNote } from "@/lib/law-order-guards";
import {
  SMALL_ODOMETER_DROP_MAX_KM,
  findSmallDifferenceCorrectionClaims,
  isSmallDifferenceCorrectionClaim,
  rewriteSmallDifferenceCorrectionClaims,
} from "@/lib/odometer-small-drop";
import { ENTRY_ERROR_CONFIRM_KM } from "@/lib/admin-ai-mileage-forensics";
import { applySourceCommentFactGuards } from "@/lib/source-comment-fact-guards";
import {
  OIL_NOT_SKIPPED_NOTE,
  ensureOilIntervalNotes,
  findMisplacedOilNotSkippedNote,
} from "@/lib/oil-interval-dealer-notes";
import { checkAiCommentLint, checkOrderLawLint } from "@/lib/pre-pdf-ai-lint";
import type { Standstill } from "@/lib/service-standstill";
import { buildSummaryAlerts } from "@/lib/summary-alerts";
import { SUMMARY_HARD_MAX_CHARS, postprocessSummaryText, summaryMaxChars } from "@/lib/summary-postprocess";
import { SUMMARY_WARN_MAX_CHARS, checkSummaryShape } from "@/lib/summary-shape";

const NOTE = OIL_NOT_SKIPPED_NOTE.lv;

// -------------------------------------------------------------------------------------------
// 2. Kopsavilkums
// -------------------------------------------------------------------------------------------

const OPENING = "Datos ir punkts, kas jāpārbauda: nobraukuma tempa izmaiņa.";
/** ~1 900 zīmju «vienojošs stāsts» (kā Nila 27.12 teksts) - unikāli teikumi, bez dublikātiem. */
const LONG_SUMMARY = [
  OPENING,
  "Automašīna pirmo reizi reģistrēta Vācijā 2017. gadā, un tur tā pavadīja pirmos sešus gadus pie diviem īpašniekiem. Šajā laikā nobraukums pieauga vienmērīgi, vidēji ap 24 000 km gadā, kas atbilst ikdienas lietošanai darbā un ģimenes braucieniem.",
  "Pēc ievešanas Latvijā 2023. gada pavasarī temps samazinājās līdz ap 11 000 km gadā, un pēdējos divos gados auto lietots ievērojami mazāk nekā iepriekš. Rādījumi visos pieejamajos avotos veido secīgu pieaugumu bez kritumiem.",
  "Latvijā auto bijis pie viena īpašnieka, kurš to lietoja galvenokārt pilsētā un īsos braucienos, un šajā periodā nav fiksētu tehniskās apskates problēmu vai atkārtotu defektu ierakstu, kas liecinātu par sistemātisku nolaidību apkopēs.",
  "Vēsturē fiksēti divi nelieli, lokāli bojājumi 2019. un 2021. gadā, kas pēc rakstura atbilst kosmētiskiem virsbūves remontiem, bez pazīmēm par nesošo daļu bojājumiem.",
  "Kā nākamais solis vērts noskaidrot, vai pēc ievešanas veiktas apkopes, jo pēdējais zināmais servisa ieraksts ir no 2022. gada, un kopš tā nobraukti vairāk nekā 30 000 km.",
  "Svarīgākais tehniskais risks šim dzinējam ir sadales ķēdes un tās spriegotāja stāvoklis, jo pie šāda nobraukuma ķēdes izstiepšanās var būt sagaidāma, ja eļļas maiņas veiktas ar gariem intervāliem. Ja nav dokumentu par ķēdes pārbaudi, to vērts pārbaudīt servisā.",
].join("\n\n");

describe("2) kopsavilkums: bez cietas griešanas, secinājums pirmais, dīkstāves obligāti", () => {
  it("privātajam ~1 900 zīmes paliek pilnībā (agrāk griezās līdz 1 000 / 1 200); B2B griež", () => {
    expect(LONG_SUMMARY.length).toBeGreaterThan(1200);
    expect(summaryMaxChars("PRIVĀTS")).toBeNull();
    const priv = postprocessSummaryText(LONG_SUMMARY, { variant: "PRIVĀTS" });
    expect(priv).toBe(LONG_SUMMARY);
    expect(priv.split("\n\n")[0]).toBe(OPENING);
    const b2b = postprocessSummaryText(LONG_SUMMARY, { variant: "B2B" });
    expect(b2b.length).toBeLessThanOrEqual(SUMMARY_HARD_MAX_CHARS);
    expect(b2b.startsWith(OPENING)).toBe(true);
  });

  it("mērķis 1 500-2 000; brīdinājums tikai virs ~2 500 (pirms PDF), nevis griešana", () => {
    expect(LENGTH_RULES_V2_SUMMARY.targetMin).toBe(1500);
    expect(LENGTH_RULES_V2_SUMMARY.targetMax).toBe(2000);
    expect(SUMMARY_WARN_MAX_CHARS).toBe(2500);
    expect(checkSummaryShape(LONG_SUMMARY)).not.toContain("too_long");
    const lint = (t: string) =>
      checkAiCommentLint([{ label: ADMIN_SUMMARY_SECTION_SUMMARY_HEADING, text: t }], { totalLossFound: false })
        .filter((f) => f.id === "c11_summary_structure")
        .map((f) => f.message);
    expect(lint(LONG_SUMMARY)).toEqual([]);
    const tooLong = `${LONG_SUMMARY}\n\n${"Papildu stāsts par auto vēsturi un lietošanu. ".repeat(30)}`;
    expect(tooLong.length).toBeGreaterThan(2500);
    expect(lint(tooLong).join()).toMatch(/garāks par ~2500/);
  });

  const ST: Standstill = { kind: "service", fromDate: "04.03.2024", toDate: "15.04.2024", weeks: 6 };
  const SALE: Standstill = { kind: "before_sale", fromDate: "02.05.2025", toDate: "20.06.2025", weeks: 7 };

  it("dīkstāves nonāk kopsavilkumā (kods ieliek trūkstošās, idempotenti; iemeslu neminē)", () => {
    const alerts = buildSummaryAlerts({ standstills: [ST, SALE], now: new Date("2026-12-29T12:00:00Z") });
    expect(alerts.map((a) => a.id)).toEqual(["standstill", "standstill"]);
    const out = postprocessSummaryText(LONG_SUMMARY, { variant: "PRIVĀTS", alerts });
    expect(out).toContain("Starp dīlera ierakstiem 04.03.2024 un 15.04.2024 ir 6 nedēļas bez nobraukuma pieauguma; iemesls datos nav redzams.");
    expect(out).toContain("Starp pirmo reģistrāciju Latvijā 02.05.2025 un sludinājumu 20.06.2025 ir 7 nedēļas; iemesls datos nav redzams.");
    expect(out.split("\n\n")[0]).toBe(OPENING);
    expect(postprocessSummaryText(out, { variant: "PRIVĀTS", alerts })).toBe(out);
    // Jau pieminēta (abi datumi, savs formulējums) - neieliek otrreiz.
    const own = `${LONG_SUMMARY}\n\nNo 04.03.2024 līdz 15.04.2024 auto stāvēja servisā bez nobraukuma.`;
    const ownOut = postprocessSummaryText(own, { variant: "PRIVĀTS", alerts: alerts.slice(0, 1) });
    expect(ownOut).not.toContain("Starp dīlera ierakstiem 04.03.2024");
    // B2B - bez brīdinājumiem.
    expect(postprocessSummaryText(LONG_SUMMARY, { variant: "B2B", alerts })).not.toContain("nedēļas");
  });

  it("pirms PDF: privātā kopsavilkumā nav dīkstāves -> brīdinājums law_summary_standstill", () => {
    const base = buildLawOrderContext({ sourceBlocks: createDefaultSourceBlocks(), vin: null });
    const order = { ...base, clientKind: "private" as const, situation: { ...base.situation, standstills: [ST] } };
    const flags = (t: string) =>
      checkOrderLawLint([{ label: ADMIN_SUMMARY_SECTION_SUMMARY_HEADING, text: t }], order).filter((f) => f.id === "law_summary_standstill");
    expect(flags(LONG_SUMMARY)).toHaveLength(1);
    expect(flags(`${LONG_SUMMARY}\n\nStarp 04.03.2024 un 15.04.2024 nobraukums nepieauga.`)).toHaveLength(0);
    expect(checkOrderLawLint([{ label: ADMIN_SUMMARY_SECTION_SUMMARY_HEADING, text: LONG_SUMMARY }], { ...order, clientKind: "b2b" }).some((f) => f.id === "law_summary_standstill")).toBe(false);
  });
});

// -------------------------------------------------------------------------------------------
// 3. Odometrs: starpība līdz 1 000 km
// -------------------------------------------------------------------------------------------

describe("3) odometrs: kritums / starpība līdz 1 000 km nekad nav «iespējama korekcija»", () => {
  it("viena konstante (1 000 km) visur", () => {
    expect(SMALL_ODOMETER_DROP_MAX_KM).toBe(1000);
    expect(ENTRY_ERROR_CONFIRM_KM).toBe(SMALL_ODOMETER_DROP_MAX_KM);
  });

  it.each([
    [
      "Dīlera ierakstā 12.03.2024 fiksēti 154 200 km, bet sludinājumā 153 560 km - starpība 640 km var liecināt par iespējamu odometra korekciju.",
      "Dīlera ierakstā 12.03.2024 fiksēti 154 200 km, bet sludinājumā 153 560 km - starpība 640 km, visticamāk, dati ievadīti novēloti, noapaļoti vai ar neprecizitāti.",
    ],
    [
      "CSDD rādījums ir par 420 km mazāks nekā Vācijas ierakstā, iespējama odometra korekcija vai datu neatbilstība starp reģistriem.",
      "CSDD rādījums ir par 420 km mazāks nekā Vācijas ierakstā, visticamāk, dati ievadīti novēloti, noapaļoti vai ar neprecizitāti.",
    ],
    [
      "Rādījums ir par 1 000 km zemāks, kas norāda uz odometra manipulāciju.",
      "Rādījums ir par 1 000 km zemāks, visticamāk, dati ievadīti novēloti, noapaļoti vai ar neprecizitāti.",
    ],
  ])("pēc AI pārraksta: %s", (bad, good) => {
    expect(isSmallDifferenceCorrectionClaim(bad)).toBe(true);
    expect(rewriteSmallDifferenceCorrectionClaims(bad)).toBe(good);
    // Visos ceļos: ekspertlauki (kopsavilkums, riski, apskate) un avotu komentāri.
    expect(applyExpertFieldGuards(bad)).toBe(good);
    expect(applySourceCommentFactGuards(bad, { blockKey: "csdd", sourceBlocks: createDefaultSourceBlocks() })).toBe(good);
  });

  it("virs 1 000 km - esošā loģika (neaiztiek); noliegums un operatora teksts - neaiztiek", () => {
    const big = "Rādījums ir par 1 001 km zemāks - iespējama odometra korekcija.";
    expect(rewriteSmallDifferenceCorrectionClaims(big)).toBe(big);
    const large = "06.09.2024 rādījums ir par 151 343 km zemāks - tā var būt odometra korekcija.";
    expect(rewriteSmallDifferenceCorrectionClaims(large)).toBe(large);
    const neg = "Starpība 300 km nav korekcija.";
    expect(rewriteSmallDifferenceCorrectionClaims(neg)).toBe(neg);
    const manual = "Starpība 640 km var liecināt par iespējamu odometra korekciju.";
    expect(rewriteSmallDifferenceCorrectionClaims(manual, manual)).toBe(manual);
  });

  it("pirms PDF: ar roku rakstītu tekstu nepārraksta, bet brīdina", () => {
    const t = "Starpība 640 km var liecināt par iespējamu odometra korekciju.";
    expect(findSmallDifferenceCorrectionClaims(t)).toEqual([t]);
    const ids = checkAiCommentLint([{ label: "Nobraukuma vēsture", text: t }], { totalLossFound: false }).map((f) => f.id);
    expect(ids).toContain("law_small_difference_correction");
  });
});

// -------------------------------------------------------------------------------------------
// 7. Eļļas atrunas novietojums - etalons: Nila nosūtītie teksti (anonimizēti, 29.12 analīze)
// -------------------------------------------------------------------------------------------

const IV = [{ fromDate: "10.08.2021", toDate: "28.11.2022", genericDates: [] as string[] }];

/** [Nila teksts BEZ atrunas, Nila nosūtītais teksts]. Atruna tieši aiz teikuma ar pārsniegto intervālu. */
const NILS_ETALONS: ReadonlyArray<[string, string, string]> = [
  [
    "1) dīlera eļļas piezīme, viens pārsniegts intervāls (DFGA)",
    "Ražotāja intervāls: 30 000 km / 24 mēn. (DFGA).\n\nDīlera vēsturē fiksētas 7 dzinēja eļļas maiņas. Viens intervāls pārsniedz ražotāja noteikto nobraukuma normu: starp 10.08.2021 (107 924 km) un 28.11.2022 (166 934 km) nobraukti 59 010 km (16 mēneši). Pārējie intervāli iekļaujas normā.\n\nPēdējā fiksētā eļļas maiņa 28.11.2022 ar nobraukumu 166 934 km.",
    `Ražotāja intervāls: 30 000 km / 24 mēn. (DFGA).\n\nDīlera vēsturē fiksētas 7 dzinēja eļļas maiņas. Viens intervāls pārsniedz ražotāja noteikto nobraukuma normu: starp 10.08.2021 (107 924 km) un 28.11.2022 (166 934 km) nobraukti 59 010 km (16 mēneši). ${NOTE} Pārējie intervāli iekļaujas normā.\n\nPēdējā fiksētā eļļas maiņa 28.11.2022 ar nobraukumu 166 934 km.`,
  ],
  [
    "2) tā paša intervāla turpinājuma teikums paliek pirms atrunas (datumi ar «2019. gada»)",
    "Viens intervāls pārsniedz ražotāja noteikto normu pēc nobraukuma: no 2019. gada 28. oktobra (102 243 km) līdz 2023. gada 13. janvārim (152 470 km). Šis intervāls ir 50 227 km un 39 mēneši. Pārējie intervāli starp eļļas maiņām nepārsniedz 30 000 km robežu.",
    `Viens intervāls pārsniedz ražotāja noteikto normu pēc nobraukuma: no 2019. gada 28. oktobra (102 243 km) līdz 2023. gada 13. janvārim (152 470 km). Šis intervāls ir 50 227 km un 39 mēneši. ${NOTE} Pārējie intervāli starp eļļas maiņām nepārsniedz 30 000 km robežu.`,
  ],
  [
    "3) HTML ar apakšvirsrakstiem: atruna rindkopā par pārsniegumu, ne lauka beigās",
    "Ražotāja intervāls: 30 000 km / 24 mēn. (N57 D30 A, CBS).<br><br><strong>Eļļas maiņu regularitāte</strong><br>Dīlera vēsturē fiksētas 6 dzinēja eļļas maiņas. Vienīgais intervāls, kas pārsniedz ražotāja 30 000 km normu, ir starp 20.11.2018 (129 604 km) un 10.08.2023 (206 324 km).<br><br><strong>Pēdējā fiksētā eļļas maiņa</strong><br>10.08.2023 ar nobraukumu 206 324 km.",
    `Ražotāja intervāls: 30 000 km / 24 mēn. (N57 D30 A, CBS).<br><br><strong>Eļļas maiņu regularitāte</strong><br>Dīlera vēsturē fiksētas 6 dzinēja eļļas maiņas. Vienīgais intervāls, kas pārsniedz ražotāja 30 000 km normu, ir starp 20.11.2018 (129 604 km) un 10.08.2023 (206 324 km). ${NOTE}<br><br><strong>Pēdējā fiksētā eļļas maiņa</strong><br>10.08.2023 ar nobraukumu 206 324 km.`,
  ],
  [
    "4) laika pārsniegums periodā pēc pēdējās maiņas - atruna pirms «Kopš pēdējā dīlera ieraksta …»",
    "Pēdējā dzinēja eļļas maiņa dīlera sistēmā fiksēta 10.03.2022 ar nobraukumu 77 403 km. No šī ieraksta līdz pēdējam dīlera ierakstam 02.12.2024 (99 788 km) nobraukti 22 385 km un pagājuši 33 mēneši, kas laika ziņā pārsniedz ražotāja 24 mēnešu intervālu. Kopš pēdējā dīlera ieraksta līdz šodienai pagājuši 24 mēneši.",
    `Pēdējā dzinēja eļļas maiņa dīlera sistēmā fiksēta 10.03.2022 ar nobraukumu 77 403 km. No šī ieraksta līdz pēdējam dīlera ierakstam 02.12.2024 (99 788 km) nobraukti 22 385 km un pagājuši 33 mēneši, kas laika ziņā pārsniedz ražotāja 24 mēnešu intervālu. ${NOTE} Kopš pēdējā dīlera ieraksta līdz šodienai pagājuši 24 mēneši.`,
  ],
  [
    "5) saraksts: atruna pie attiecīgā punkta, ne saraksta beigās",
    "Intervāli starp eļļas maiņām:\n- 2016-2018: 24 100 km un 22 mēneši.\n- 2018-2021: 41 200 km un 31 mēnesis - pārsniedz ražotāja intervālu.\n- 2021-2023: 19 800 km un 20 mēneši.",
    `Intervāli starp eļļas maiņām:\n- 2016-2018: 24 100 km un 22 mēneši.\n- 2018-2021: 41 200 km un 31 mēnesis - pārsniedz ražotāja intervālu. ${NOTE}\n- 2021-2023: 19 800 km un 20 mēneši.`,
  ],
];

describe("7) eļļas atruna «Tas nenozīmē …» tieši aiz teikuma ar pārsniegto intervālu", () => {
  it.each(NILS_ETALONS)("%s", (_name, raw, nils) => {
    const out = ensureOilIntervalNotes(raw, IV, "lv");
    expect(out).toBe(nils);
    expect(out.split(NOTE)).toHaveLength(2); // vienreiz
    expect(findMisplacedOilNotSkippedNote(out)).toBeNull();
    // Idempotenti: atkārtoti (pārģenerēšana / saglabāšana) nekustas.
    expect(ensureOilIntervalNotes(out, IV, "lv")).toBe(out);
  });

  it("vecais novietojums (atsevišķa rindkopa / lauka beigas) tiek pārlikts aiz pārsnieguma teikuma", () => {
    const [, raw, nils] = NILS_ETALONS[0]!;
    const oldStyle = `${raw}\n\n${NOTE}`;
    expect(findMisplacedOilNotSkippedNote(oldStyle)).toBe(NOTE);
    expect(ensureOilIntervalNotes(oldStyle, IV, "lv")).toBe(nils);
  });

  it("citi lauki (riski, kopsavilkums): atruna aiz pārsnieguma teikuma, ne rindkopas beigās", () => {
    const risk =
      "Faktiskie intervāli starp eļļas maiņām pārsniedz ražotāja intervālu (līdz 34 000 km). Tas paātrina turbokompresora nolietojumu.\n\nĀtrumkārbas eļļa mainīta vienu reizi.";
    expect(ensureOilNotSkippedNote(risk)).toBe(
      `Faktiskie intervāli starp eļļas maiņām pārsniedz ražotāja intervālu (līdz 34 000 km). ${NOTE} Tas paātrina turbokompresora nolietojumu.\n\nĀtrumkārbas eļļa mainīta vienu reizi.`,
    );
  });

  it("pirms PDF: atruna atsevišķā rindā vai tālu no pārsnieguma - brīdinājums law_oil_note_placement", () => {
    const bad = `Viens intervāls pārsniedz ražotāja intervālu.\n\nPēdējā maiņa 10.06.2020.\n\n${NOTE}`;
    const ids = checkAiCommentLint([{ label: "Eļļas maiņas intervāli", text: bad }], { totalLossFound: false }).map((f) => f.id);
    expect(ids).toContain("law_oil_note_placement");
    const far = `Viens intervāls pārsniedz ražotāja intervālu. Pēdējā maiņa 10.06.2020. Auto apkopts 2021. gadā. ${NOTE}`;
    expect(findMisplacedOilNotSkippedNote(far)).toBe(NOTE);
    const good = NILS_ETALONS[0]![2];
    expect(checkAiCommentLint([{ label: "Eļļas maiņas intervāli", text: good }], { totalLossFound: false }).map((f) => f.id)).not.toContain(
      "law_oil_note_placement",
    );
  });
});
