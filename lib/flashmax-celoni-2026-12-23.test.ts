/**
 * Nils 23.12.2026 («visiem punktiem vajag izanalizēt cēloņus kļūdām un tās novērst»): kļūdas no trim FlashMax
 * atskaitēm. Dati izdomāti (rādījumu forma kā īstajos gadījumos, VIN / numuru / vārdu nav).
 */
import { describe, expect, it } from "vitest";
import { csddFormToPlainText, emptyCsddFields, mergeSourceBlocksWithDefaults, type WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";
import { buildCanonicalFacts } from "@/lib/canonical-facts-sheet";
import { buildOdometerRollbackBoundsBrief } from "@/lib/admin-ai-mileage-forensics";
import { buildCsddAvotuZoneHtml } from "@/lib/client-report-html";
import {
  csddEmissionsByInspection,
  ensureParticulateRiskSection,
  findSmokeDateMismatches,
  datedTopEmissions,
  missesParticulateRisk,
  stripMisdatedSmoke,
} from "@/lib/csdd-inspection-emissions";
import { findRiskSectionViolations } from "@/lib/dealer-wording-guard";
import { buildLawOrderContext } from "@/lib/law-order-context";
import { enforceListingStartKm, listingHistoryFactLines } from "@/lib/listing-history-facts";
import { classifyOdometerAnomalies } from "@/lib/odometer-anomaly-classify";
import { computeOdometerCorrection, odometerActualKmSentenceLv } from "@/lib/odometer-correction-estimate";
import { enforceIsolatedEntryTypoText, isolatedEntryTypoSentenceLv, singleDigitSlipCandidates } from "@/lib/odometer-isolated-entry-typo";
import { isCodeProtectedSentence } from "@/lib/code-protected-sentences";
import { enforceSmallOdometerDropText, smallOdometerDropSentenceLv } from "@/lib/odometer-small-drop";
import { buildPdfMileageHistoryModel } from "@/lib/pdf-mileage-history";
import { checkAiCommentLint } from "@/lib/pre-pdf-ai-lint";
import { ADMIN_SUMMARY_SECTION_RISK_HEADING, ADMIN_SUMMARY_SECTION_SUMMARY_HEADING } from "@/lib/admin-workspace-field-labels";
import { reportClosingSignalsFromFacts, resolveReportClosing } from "@/lib/report-closing-sentence";
import { applySourceCommentFactGuards } from "@/lib/source-comment-fact-guards";
import { postprocessSummaryText, riskParagraphUnfinished, RISK_CONCLUSION_SENTENCE, SUMMARY_HARD_MAX_CHARS } from "@/lib/summary-postprocess";
import { damageAmountKindsLine } from "@/lib/damage-severity";
import { analyzeUnifiedMileageAnomalies, findSmallOdometerDropsInRows, parseMileageDateForSort, type UnifiedMileageRow } from "@/lib/unified-mileage";

type Spec = [date: string, km: number, source?: string, country?: string];
const rowsOf = (specs: Spec[]): UnifiedMileageRow[] =>
  specs.map(([date, km, sourceLabel = "CSDD", country = "Latvija"], i) => ({
    date,
    odometer: String(km),
    country,
    sortableTime: parseMileageDateForSort(date),
    sourceOrder: i,
    sourceLabel,
    ...(/^\d{2}\.\d{4}$/.test(date) ? { datePrecision: "month" as const } : {}),
  }));
const classes = (specs: Spec[]) => classifyOdometerAnomalies(rowsOf(specs)).map((a) => `${a.class} ${a.fromKm}->${a.toKm}`);
const typos = (specs: Spec[]) => (analyzeUnifiedMileageAnomalies(rowsOf(specs)).isolatedEntryTypos ?? []).map((e) => e.km);

const IMPORT_DROP: Spec[] = [
  ["10.10.2017", 160_400, "OFICIĀLĀ DĪLERA DATI", "Beļģija"],
  ["20.12.2019", 270_900, "OFICIĀLĀ DĪLERA DATI", "Beļģija"],
  ["05.03.2020", 281_000, "AutoDNA", "Nīderlande"],
  ["16.07.2020", 125_400],
  ["21.07.2021", 134_100],
  ["28.07.2022", 141_700],
  ["07.08.2023", 155_900],
];
const TYPO: Spec[] = [["14.08.2024", 168_300], ["06.09.2024", 16_957], ["18.08.2025", 177_200], ["18.08.2026", 186_100]];

describe("1) izolēts rādījums: izņēmums tikai acīmredzamai ievades kļūdai", () => {
  const all = [...IMPORT_DROP, ...TYPO];

  it("izlaists cipars: ne kritums, ne korekcijas km; importa kritums paliek", () => {
    expect(typos(all)).toEqual([16_957]);
    expect(classes(all)).toEqual(["rollback 281000->125400", "typo_outlier 168300->16957"]);
    const c = computeOdometerCorrection(rowsOf(all))!;
    expect(c.provableKm).toBe(155_600);
    expect(c.multipleDrops).toBe(false);
    expect(c.estimatedActualKm).toBe(186_100 + 155_600);
  });

  it("PDF modelis: rādījums redzams kā «ievades kļūda», starpība nākamajam - no ticamā 168 300", () => {
    const m = buildPdfMileageHistoryModel(rowsOf(all));
    expect(m.drops.map((d) => d.toKm)).toEqual([125_400]);
    expect(m.entryErrorOrders.has(8)).toBe(true);
    expect(m.lineOrders.has(7)).toBe(true);
    expect(m.diffBySourceOrder.get(9)).toBe(177_200 - 168_300);
  });

  it("AI fakti: neitrāls teksts ar aprēķinu, ne «otra korekcija»", () => {
    const [e] = analyzeUnifiedMileageAnomalies(rowsOf(all)).isolatedEntryTypos!;
    const s = isolatedEntryTypoSentenceLv(e!);
    expect(s).toBe(
      "06.09.2024 ierakstā ir 16 957 km, bet 14.08.2024 bija 168 300 km un 18.08.2025 - 177 200 km. Lai šis rādījums būtu īsts, līdz nākamajam ierakstam (11 mēn.) būtu jānobrauc ap 160 000 km. Ja, ievadot rādījumu, izlaists viens cipars (piemēram, 168 957 km), secība ir vienmērīga - ap 9 000 km gadā.",
    );
    const brief = buildOdometerRollbackBoundsBrief(rowsOf(all));
    expect(brief).toContain("125 400");
    expect(brief).not.toContain("168 300 km) → 06.09.2024");
  });

  it("pēc AI: «otra korekcija» ārā, kanons vienreiz; kopsavilkumā nepiemin; ar roku rakstīto nemaina", () => {
    const list = analyzeUnifiedMileageAnomalies(rowsOf(all)).isolatedEntryTypos!;
    const ai = "Pirmais fakts.\n\n06.09.2024 rādījums (16 957 km) ir par 151 343 km zemāks. Tā var būt odometra korekcija pirms 09.2024. Ieteicams pieprasīt servisa dokumentus par periodu 08.2024-08.2025. Vēlāk rādījumi pieaug.";
    const fixed = enforceIsolatedEntryTypoText(ai, list, { insert: true });
    expect(fixed).not.toMatch(/korekcija|Ieteicams pieprasīt/);
    expect(fixed.split(isolatedEntryTypoSentenceLv(list[0]!)).length).toBe(2);
    expect(fixed).toContain("Vēlāk rādījumi pieaug.");
    expect(enforceIsolatedEntryTypoText(fixed, list, { insert: true })).toBe(fixed);
    expect(enforceIsolatedEntryTypoText(ai, list, { insert: false })).toBe("Pirmais fakts.\n\nVēlāk rādījumi pieaug.");
    expect(enforceIsolatedEntryTypoText(ai, list, { insert: true, keep: ai })).toBe(ai);
  });

  it("viena cipara labojumi: izlaists, lieks, pārvietots", () => {
    expect(singleDigitSlipCandidates(16_957)).toContain(168_957);
    expect(singleDigitSlipCandidates(1_234)).toContain(134);
    expect(singleDigitSlipCandidates(117_681)).toContain(171_681);
    expect(singleDigitSlipCandidates(90_409)).toContain(190_409);
  });

  describe("reālas manipulācijas PALIEK kritums", () => {
    const cases: Array<[string, Spec[], string]> = [
      ["Vivaro: dažādi avoti un ilgi laiki", [["20.08.2018", 148_053, "OFICIĀLĀ DĪLERA DATI", "Vācija"], ["20.03.2020", 90_409, "CSDD", "Vācija"], ["16.03.2022", 214_553, "CSDD", "Vācija"], ["10.04.2024", 254_062, "CSDD", "Vācija"]], "rollback 148053->90409"],
      ["Vivaro: pat ja viss no viena avota (62 000 km gadā)", [["20.08.2018", 148_053], ["20.03.2020", 90_409], ["16.03.2022", 214_553], ["10.04.2024", 254_062]], "rollback 148053->90409"],
      ["importa kritums", IMPORT_DROP, "rollback 281000->125400"],
      ["atgriezts, tad ātri «sasniedz» veco (99 000 km gadā)", [["01.03.2023", 168_300], ["01.04.2023", 80_000], ["01.04.2024", 179_000], ["01.04.2025", 190_000]], "rollback 168300->80000"],
      ["korekcija pirms pārdošanas - pēdējais rādījums zems", [["14.08.2023", 155_900], ["14.08.2024", 168_300], ["06.09.2024", 16_957]], "rollback 168300->16957"],
      ["zemo līmeni apstiprina cits avots", [...IMPORT_DROP, TYPO[0]!, TYPO[1]!, ["20.09.2024", 17_100, "AutoDNA"], TYPO[2]!, TYPO[3]!], "rollback 168300->16957"],
      ["pēc tam turpinās no ZEMĀ līmeņa", [["14.08.2024", 168_300], ["06.09.2024", 16_957], ["18.08.2025", 177_200], ["18.08.2026", 31_000]], "rollback 168300->16957"],
      ["valsts maiņa krituma brīdī", [["14.08.2024", 168_300, "CSDD", "Vācija"], ["06.09.2024", 16_957], ["18.08.2025", 177_200], ["18.08.2026", 186_100]], "rollback 168300->16957"],
      ["pēc krituma tikai viens rādījums - secība vēl nav apstiprināta", [["12.03.2018", 60_100], ["12.03.2019", 81_200], ["15.03.2020", 9_830], ["20.03.2021", 117_900]], "rollback 81200->9830"],
      ["ar vienu ciparu neizskaidrojams (50 000)", [["14.08.2024", 168_300], ["06.09.2024", 50_000], ["18.08.2025", 177_200], ["18.08.2026", 186_100]], "rollback 168300->50000"],
      ["temps tieši zem robežas (nākamais rādījums pēc 20 mēn.)", [["14.08.2024", 168_300], ["06.09.2024", 16_957], ["10.05.2026", 181_000], ["18.08.2026", 186_100]], "rollback 168300->16957"],
      ["nākamais rādījums zem iepriekšējā", [["07.08.2023", 155_900], ["14.08.2024", 168_300], ["06.09.2024", 16_957], ["18.08.2025", 167_000], ["18.08.2026", 176_100]], "rollback 168300->16957"],
      ["tuvākais iepriekšējais rādījums ir no cita avota", [["14.08.2023", 160_000], ["14.08.2024", 168_300, "OFICIĀLĀ DĪLERA DATI"], ["06.09.2024", 16_957], ["18.08.2025", 177_200], ["18.08.2026", 186_100]], "rollback 168300->16957"],
    ];
    for (const [name, specs, expected] of cases) {
      it(name, () => {
        expect(typos(specs)).toEqual([]);
        expect(classes(specs)).toContain(expected);
      });
    }

    it("sludinājums ar zemo km atceļ izņēmumu", () => {
      expect(typos([...IMPORT_DROP, ...TYPO, ["01.09.2026", 17_500, "ss.lv"]])).toEqual([]);
    });
    it("cita avota pārkopēts AUGSTAIS rādījums izņēmumu netraucē", () => {
      expect(typos([...IMPORT_DROP, ...TYPO, ["08.2024", 168_300, "CarVertical"], ["08.2025", 177_200, "CarVertical"], ["14.08.2024", 168_300, "AutoDNA"]])).toEqual([16_957]);
    });
  });

  it("divas īstas korekcijas: katra savā secībā, faktiskajā nobraukumā abas", () => {
    const c = computeOdometerCorrection(rowsOf([...IMPORT_DROP, ["14.08.2024", 168_300], ["20.09.2025", 98_300]]))!;
    expect(c.provableKm).toBe(155_600);
    expect(c.otherDropsKm).toBe(70_000);
    expect(c.estimatedActualKm).toBe(98_300 + 155_600 + 70_000);
  });

  it("otra kritums pēdējā rādījumā: atskaites punkts ir 168 300, ne 281 000 un ne izlaists 155 900", () => {
    const rows = rowsOf([...IMPORT_DROP, ["14.08.2024", 168_300], ["06.09.2024", 16_957]]);
    expect(analyzeUnifiedMileageAnomalies(rows).anomalyReferenceBySourceOrder?.get(8)?.km).toBe(168_300);
  });
});

const csddWith = (patch: Partial<WorkspaceSourceBlocks["csdd"]>) => ({ ...emptyCsddFields(), ...patch });
const ta = (date: string, smoke: string, particles = "", code = "") => ({
  date,
  inspectionType: "pamatpārbaude",
  ratingLabel: code ? "1 - Ar pieļaujamiem defektiem" : "0 - Teicamā tehniskā stāvoklī",
  ratingLevel: null,
  maxDefectLevel: null,
  smokeCoefficient: smoke,
  ...(particles ? { particleNumber: particles } : {}),
  notes: "",
  defects: code ? [{ code, rating: "1", description: "Cieto daļiņu koncentrācija pārsniedz pieļaujamo vērtību." }] : [],
});
const CSDD = csddWith({
  opacityCoefficient: "0.21",
  particulateMatter: "264 300",
  prevInspectionDate: "2026-08-18",
  technicalInspectionHistory: [ta("18.08.2026", ""), ta("18.08.2025", "0.21", "5000001", "8.2.2.3."), ta("14.08.2024", "0.18")],
} as Partial<WorkspaceSourceBlocks["csdd"]>);

describe("2) mērījums pieder savai apskatei", () => {
  it("bezdatuma lauks nepieraksta 2025. gada dūmainību 2026. gada apskatei", () => {
    expect(csddEmissionsByInspection(CSDD).map((e) => [e.date, e.smoke, e.particles])).toEqual([
      ["18.08.2026", "", "264 300"],
      ["18.08.2025", "0.21", "5000001"],
      ["14.08.2024", "0.18", ""],
    ]);
    expect(datedTopEmissions(CSDD)).toEqual({
      smoke: { value: "0.21", date: "18.08.2025", isLast: false },
      particles: { value: "264 300", date: "18.08.2026", isLast: true },
    });
    const plain = csddFormToPlainText(CSDD);
    expect(plain).toContain("0.21 (apskate 18.08.2025, NE pēdējā apskate)");
    expect(plain).toContain("264 300 (apskate 18.08.2026)");
  });

  it("PDF tabulā mērījumam no agrākas apskates blakus ir tās datums, pēdējās apskates mērījumam - nav", () => {
    const html = buildCsddAvotuZoneHtml(CSDD);
    expect(html).toContain("0,21 (18.08.2025)");
    expect(html).toContain("264 300");
    expect(html).not.toContain("264 300 (");
  });

  it("pēc AI: nepareizais mērījums izņemts, pareizais un ar roku rakstītais paliek", () => {
    const bad = "Pēdējā pamatpārbaudē 18.08.2026 (186 100 km) piešķirts 1. novērtējums, dūmainība 0,21 m⁻¹, cieto daļiņu koncentrācija 264 300 cm⁻³.";
    expect(findSmokeDateMismatches(bad, CSDD)[0]?.actualDates).toEqual(["18.08.2025"]);
    expect(stripMisdatedSmoke(bad, CSDD)).toBe(
      "Pēdējā pamatpārbaudē 18.08.2026 (186 100 km) piešķirts 1. novērtējums, cieto daļiņu koncentrācija 264 300 cm⁻³.",
    );
    expect(stripMisdatedSmoke(bad, CSDD, bad)).toBe(bad);
    const good = "Apskatē 18.08.2025 dūmainība bija 0,21 m⁻¹.";
    expect(stripMisdatedSmoke(good, CSDD)).toBe(good);
  });
});

const TIRGUS = {
  listedForSale: "",
  priceDrop: "",
  priceHistory: [
    { date: "20.12.2026", price: 10_300, mileage: 187_000, year: 2013, delta: -500 },
    { date: "01.10.2026", price: 10_800, mileage: 186_000, year: 2013, delta: -1_000 },
    { date: "21.08.2026", price: 11_800, mileage: 186_000, year: 2013, delta: 0 },
  ],
};

describe("3) sludinājuma sākuma nobraukums", () => {
  it("fakts AI: sākums, beigas, izmaiņu skaits", () => {
    expect(listingHistoryFactLines(TIRGUS)[0]).toContain("sākumā 21.08.2026: 11 800 €, 186 000 km; pēdējais ieraksts 20.12.2026: 10 300 €, 187 000 km; cenas izmaiņas: 2.");
  });
  it("pēc AI: jaunākais km pie sākuma datuma -> sākuma km; pašreizējo nemaina", () => {
    const s = "Sludinājums ievietots 2026. gada 21. augustā ar sākotnējo cenu 11 800 € un norādīto nobraukumu 187 000 km.";
    expect(enforceListingStartKm(s, TIRGUS)).toBe(s.replace("187 000", "186 000"));
    expect(enforceListingStartKm(s, TIRGUS, s)).toBe(s);
    const now = "Sludinājumā šobrīd norādīti 187 000 km, ievietots 21.08.2026.";
    expect(enforceListingStartKm(now, TIRGUS)).toBe(now);
  });
});

function orderBlocks(): WorkspaceSourceBlocks {
  const b = mergeSourceBlocksWithDefaults({} as WorkspaceSourceBlocks);
  return {
    ...b,
    csdd: {
      ...CSDD,
      makeModel: "BMW 530D",
      mileageHistory: [...IMPORT_DROP.slice(3), ...TYPO].map(([date, km]) => ({ date, odometer: String(km), country: "Latvija" })),
    },
    autodna: { ...b.autodna, serviceHistory: [{ date: "05.03.2020", odometer: "281000", country: "Nīderlande" }] },
    tirgus: { ...b.tirgus, ...TIRGUS, listingMileageOdometer: "187000", listingMileageDate: "20.12.2026", listingMileageCountry: "Latvija" },
  } as WorkspaceSourceBlocks;
}

describe("4) kopsavilkums", () => {
  const facts = buildCanonicalFacts({ vin: null, sourceBlocks: orderBlocks() });
  const closing = resolveReportClosing(reportClosingSignalsFromFacts(facts), "PRIVĀTS").sentence;
  const run = (body: string, manualPlain?: string) =>
    postprocessSummaryText(`${closing}\n\n${body}`, {
      variant: "PRIVĀTS",
      odometerLowReadings: facts.odometerLowReadings,
      odometerCorrection: facts.odometerCorrection,
      listingKm: facts.listingMileage?.km ?? null,
      entryTypos: facts.entryTypos,
      ...(manualPlain ? { manualPlain } : {}),
    });

  it("korekcijas aprēķins un kritiskās rindas faktu lapā ir arī tad, ja lapa saīsināta", () => {
    expect(facts.odometerCorrection?.estimatedActualKm).toBe(341_700);
    expect(facts.sheet).toContain("Aplēstais faktiskais nobraukums: vismaz 341 700 km");
    expect(facts.sheet).toContain("IEVADES KĻŪDA (NAV kritums");
    expect(facts.sheet).toContain("- 18.08.2026: cietās daļiņas 264 300 cm⁻³");
  });

  it("AI iekopētais odometra teksts -> viens skaitlis; nav «Tas ir …» bez priekšmeta; riska rindkopai ir secinājums", () => {
    const low = facts.odometerLowReadings![0]!;
    const body = `Latvijā kopš 2020. gada jūlija fiksēti 5 īpašnieki. ${low.date} rādījums (125 400 km) ir par 155 600 km zemāks nekā 05.03.2020 ierakstā (281 000 km). Tas ir nobraukuma samazinājums pēc ievešanas Latvijā - turpmākie rādījumi turpinās no zemākā līmeņa. Ieteicams pieprasīt servisa dokumentus par periodu 03.2020-07.2021 un diagnostikā salīdzināt nobraukumu vairākos vadības blokos. 06.09.2024 rādījums (16 957 km) ir par 151 343 km zemāks nekā 14.08.2024 ierakstā (168 300 km). Tā var būt odometra korekcija pirms 09.2024.\n\nN57D30O1 dzinējam sadales ķēde atrodas motora aizmugurē, pie savienojuma ar kārbu.`;
    const out = run(body);
    const paras = out.split("\n\n");
    expect(paras[0]).toContain("281 000 -> 125 400 km");
    expect(paras[1]).toBe(
      "Faktiskais nobraukums ir vismaz ap 342 000 km, nevis sludinājumā norādītie 187 000 km. Latvijā kopš 2020. gada jūlija fiksēti 5 īpašnieki.",
    );
    expect(out).not.toMatch(/Tas ir nobraukuma|16 957|Ieteicams pieprasīt/);
    expect(out.endsWith(RISK_CONCLUSION_SENTENCE)).toBe(true);
    expect(out.length).toBeLessThan(SUMMARY_HARD_MAX_CHARS);
    expect(run(out.slice(closing.length).trim())).toBe(out);
  });

  it("garš teksts: saīsinot risku rindkopā paliek teikums ar iemeslu", () => {
    const filler = Array.from({ length: 12 }, (_, i) => `Avotā minēts vispārīgs konteksta teikums numur ${"abcdefghijkl"[i]} par automašīnas lietošanu dažādos apstākļos bez skaitļiem.`).join(" ");
    const out = run(`${filler}\n\nSadales ķēde atrodas dzinēja aizmugurē. Tās nodilums ir dārgākais risks, tāpēc stāvoklis jāpārbauda. Vēl viens teikums par dzinēju.`);
    expect(out).toContain("Tās nodilums ir dārgākais risks");
    expect(riskParagraphUnfinished(out)).toBe(false);
  });

  it("ar roku rakstītu kopsavilkumu kods nepārraksta", () => {
    const manual = "Reālais nobraukums, pēc Nila vērtējuma, ir ap 345 000 km.";
    expect(run(manual, manual)).toContain(manual);
  });

  it("aprēķinātā daļa -> «aptuveni», bez sludinājuma - pret odometru", () => {
    const c = facts.odometerCorrection!;
    expect(odometerActualKmSentenceLv(c, null)).toContain("nevis odometra rādītie 186 100 km");
    expect(odometerActualKmSentenceLv({ ...c, estimate: { ...c.estimate, estimatedKm: 10_000 } }, 187_000)).toContain("ir aptuveni ");
  });
});

describe("5) pārējās ar roku labotās kļūdas", () => {
  const RISKS = "Sadales ķēde\nĶēdes izstiepšanās rada plīsuma risku.\n\nBojājumu tehniskās sekas\nAbi bojājumi ir nelieli.";

  it("daļiņu pārsniegums CSDD -> sadaļa «Daļiņu filtrs» pirms fiksētajām beigu sadaļām", () => {
    const out = ensureParticulateRiskSection(RISKS, CSDD);
    expect(out.split("\n\n")[1]).toBe(
      "Daļiņu filtrs\n18.08.2025 apskatē izplūdes cieto daļiņu koncentrācija pārsniedza mēriekārtas robežu (5 000 000 cm⁻³), bet 18.08.2026 bija 264 300 cm⁻³. Tik liela atšķirība parasti nozīmē, ka starp apskatēm izplūdes sistēmā veikti darbi, tāpēc jānoskaidro, kas tieši darīts. Šajā nobraukuma posmā filtrs var būt ievērojami nolietots.",
    );
    expect(ensureParticulateRiskSection(out, CSDD)).toBe(out);
    expect(findRiskSectionViolations(out).filter((v) => v.id === "record_absence")).toEqual([]);
    expect(missesParticulateRisk(RISKS, CSDD)).toBe(true);
    const clean = csddWith({ technicalInspectionHistory: [ta("18.08.2026", "", "264300")] } as Partial<WorkspaceSourceBlocks["csdd"]>);
    expect(ensureParticulateRiskSection(RISKS, clean)).toBe(RISKS);
  });

  const withAmounts = (ltab: string) => {
    const b = orderBlocks();
    return {
      ...b,
      carvertical: { ...b.carvertical, incidents: [{ incidentNo: "Čehija", csngDate: "08.2021", lossAmount: "1 501 - 2 000 €" }] },
      ltab: { ...b.ltab, rows: [{ incidentNo: "", csngDate: "05.2026", lossAmount: ltab }] },
    } as WorkspaceSourceBlocks;
  };

  it("carVertical remonta aplēse nav «zaudējumu atlīdzība»", () => {
    const s = "carVertical fiksē trīs zaudējumu atlīdzības ierakstus, katru 1 501-2 000 € diapazonā.";
    expect(applySourceCommentFactGuards(s, { blockKey: "carvertical", sourceBlocks: withAmounts("") })).toBe(s.replace("zaudējumu atlīdzības", "bojājumu"));
    expect(applySourceCommentFactGuards(s, { blockKey: "carvertical", sourceBlocks: withAmounts("689,21 €") })).toBe(s);
    expect(applySourceCommentFactGuards(s, { blockKey: "carvertical", sourceBlocks: withAmounts(""), keep: s })).toBe(s);
    expect(damageAmountKindsLine([{ kind: "repair", lo: 1_501, hi: 2_000 }])).toContain("NEsauc par atlīdzību");
  });

  it("«pēdējais servisa ieraksts», ja dīlera nobraukuma tabulā ir vēlāks", () => {
    const b = orderBlocks();
    const blocks = {
      ...b,
      auto_records: {
        ...b.auto_records,
        serviceWorks: [{ date: "04.12.2025", odometer: "150430", works: "Motoreļļas maiņa" }],
        serviceHistory: [{ date: "06.05.2026", odometer: "160636", country: "Čehija" }, { date: "04.12.2025", odometer: "150430", country: "Čehija" }],
      },
    } as WorkspaceSourceBlocks;
    const s = "Pēdējais servisa ieraksts fiksēts 04.12.2025 ar nobraukumu 150 430 km Čehijā.";
    expect(applySourceCommentFactGuards(s, { blockKey: "auto_records", sourceBlocks: blocks })).toBe(
      "Pēdējā apkope ar norādītiem darbiem fiksēta 04.12.2025 ar nobraukumu 150 430 km Čehijā.",
    );
    const right = "Pēdējais dīlera ieraksts veikts 06.05.2026.";
    expect(applySourceCommentFactGuards(right, { blockKey: "auto_records", sourceBlocks: blocks })).toBe(right);
  });

  it("pārbaude pirms PDF: brīdina par katru kļūdu; pareizs teksts - bez viltus brīdinājumiem", () => {
    const order = buildLawOrderContext({ sourceBlocks: orderBlocks(), vin: null });
    const ids = (fields: { label: string; text: string }[]) => checkAiCommentLint(fields, { totalLossFound: false, order }).map((f) => f.id);
    const bad = ids([
      { label: "CSDD", text: "Pārbaudē 18.08.2026 dūmainība 0,21 m⁻¹. Rādījums 16 957 km norāda uz odometra korekciju." },
      { label: ADMIN_SUMMARY_SECTION_RISK_HEADING, text: RISKS },
      { label: ADMIN_SUMMARY_SECTION_SUMMARY_HEADING, text: "Datos fiksēts kritums.\n\nReģistrēts Latvijā. Tas ir nobraukuma samazinājums pēc ievešanas.\n\nSadales ķēde atrodas dzinēja aizmugurē." },
    ]);
    for (const id of ["law_smoke_date", "law_entry_typo_as_drop", "law_particulate_risk", "law_summary_orphan", "law_summary_actual_km", "law_summary_risk_unfinished"]) {
      expect(bad).toContain(id);
    }
    const good = ids([
      { label: "CSDD", text: "Pārbaudē 18.08.2025 dūmainība 0,21 m⁻¹." },
      { label: ADMIN_SUMMARY_SECTION_RISK_HEADING, text: ensureParticulateRiskSection(RISKS, CSDD) },
      {
        label: ADMIN_SUMMARY_SECTION_SUMMARY_HEADING,
        text: "Datos fiksēta odometra manipulācija: 281 000 km (03.2020, Nīderlande) pret 125 400 km (07.2020, Latvija).\n\nFaktiskais nobraukums ir virs 340 000 km, bet sludinājumā norādīti 187 000 km.\n\nSvarīgākais risks ir sadales ķēdes nodilums, tāpēc stāvoklis jāpārbauda.",
      },
    ]);
    expect(good.filter((id) => id.startsWith("law_"))).toEqual([]);
  });
});

describe("6) sīks kritums līdz 1 000 km nav korekcija (Nils 23.12)", () => {
  const D = "OFICIĀLĀ DĪLERA DATI";
  const CZ = "Čehija";
  const CASE: Spec[] = [
    ["15.05.2019", 22_000, "AutoDNA", CZ], ["15.08.2019", 21_526, D, CZ], ["01.09.2019", 21_841, D, CZ], ["13.08.2020", 41_574, D, CZ],
    ["11.01.2023", 86_084, D, CZ], ["09.01.2025", 134_329, D, CZ], ["14.07.2026", 172_786, "AutoDNA", CZ],
  ];
  const small = (specs: Spec[]) => findSmallOdometerDropsInRows(rowsOf(specs));
  const CANON =
    "15.08.2019 fiksēti 21 526 km - par 474 km mazāk nekā 15.05.2019 (22 000 km), un pēc tam rādījumi turpina pieaugt; visticamāk, dati ievadīti novēloti, noapaļoti vai ar neprecizitāti, un nobraukuma vērtējumu tas nemaina.";

  it("viens neitrāls teikums; nav kritums, nav ievades kļūda, abi rādījumi līnijā", () => {
    expect(smallOdometerDropSentenceLv(small(CASE))).toBe(CANON);
    expect(classes(CASE)).toEqual([]);
    const m = buildPdfMileageHistoryModel(rowsOf(CASE));
    expect([m.drops.length, m.entryErrorOrders.size, m.lineOrders.size]).toEqual([0, 0, CASE.length]);
    expect(isCodeProtectedSentence(CANON)).toBe(true);
  });

  it("robeža: 1 000 km ieskaitot ir sīks, 1 001 km - kritums kā līdz šim", () => {
    const at = (km: number): Spec[] => [["01.03.2020", 50_000], ["01.03.2021", 60_000], ["01.03.2022", km], ["01.03.2023", 59_900], ["01.03.2024", 70_000]];
    expect(small(at(59_000)).map((d) => d.dropKm)).toEqual([1_000]);
    expect(classes(at(59_000))).toEqual([]);
    expect(small(at(58_999))).toEqual([]);
    expect(classes(at(58_999))).toEqual(["rollback 60000->58999"]);
  });

  it("vairāki sīki, kas kopā pārsniedz 1 000 km, un slīdoša secība - izņēmuma nav", () => {
    expect(small([["01.03.2020", 50_000], ["01.06.2020", 49_400], ["01.03.2021", 60_000], ["01.06.2021", 59_400], ["01.03.2022", 70_000]])).toEqual([]);
    expect(small([["01.03.2020", 60_000], ["01.03.2021", 59_500], ["01.03.2022", 59_000], ["01.03.2023", 58_400]])).toEqual([]);
    expect(small([["01.03.2020", 50_000], ["01.06.2020", 49_700], ["01.03.2021", 60_000], ["01.06.2021", 59_800], ["01.03.2022", 70_000]])).toHaveLength(2);
  });

  it("īsts kritums blakus sīkam paliek", () => {
    const both: Spec[] = [...IMPORT_DROP, ["01.12.2023", 155_500], ["14.08.2024", 168_300]];
    expect(classes(both)).toEqual(["rollback 281000->125400"]);
    expect(small(both).map((d) => d.dropKm)).toEqual([400]);
  });

  it("pēdējais rādījums: bez apgalvojuma, ka vēlāk pieaug", () => {
    const s = smallOdometerDropSentenceLv(small([["01.03.2020", 50_000], ["01.03.2021", 60_000], ["01.03.2022", 59_700]]));
    expect(s).toContain("par 300 km mazāk nekā 01.03.2021 (60 000 km); visticamāk");
    expect(s).not.toContain("pieaug");
  });

  const AI =
    "Nobraukuma vēsture ir izsekojama.\n\nNesakritība 2019. gadā\nIeraksts 15.05.2019 rāda 22 000 km, bet vēlāk dīlera servisā 15.08.2019 fiksēti 21 526 km un 01.09.2019 fiksēti 21 841 km, tātad vēlākais rādījums ir aptuveni par 470 km mazāks. Starpība ir neliela, tāpēc iespējamas dažādas interpretācijas: aptuvens rādījums vai odometra korekcija. Precīzu skaidrojumu dati nesniedz. Pārējā vēsturē rādījumi pieaug secīgi.";

  it("pēc AI: «iespējama korekcija» -> neitrāls teikums vienreiz; kopsavilkumā nepiemin; ar roku rakstīto nemaina", () => {
    const drops = small(CASE);
    const out = enforceSmallOdometerDropText(AI, drops, { insert: true });
    expect(out).toBe(`Nobraukuma vēsture ir izsekojama.\n\nNeliela starpība ierakstos\n${CANON} Pārējā vēsturē rādījumi pieaug secīgi.`);
    expect(enforceSmallOdometerDropText(out, drops, { insert: true })).toBe(out);
    expect(enforceSmallOdometerDropText("Vēsture izsekojama.", drops, { insert: true })).toBe(`Vēsture izsekojama.\n\n${CANON}`);
    expect(enforceSmallOdometerDropText(AI, drops, { insert: true, keep: AI })).toBe(AI);
    const summary = "Datos būtiski trūkumi netika konstatēti.\n\nViens īpašnieks. Vienīgā neatbilstība ir 474 km starpība 2019. gadā, kas neliecina par manipulācijām.";
    expect(postprocessSummaryText(summary, { variant: "PRIVĀTS", smallOdometerDrops: drops })).toBe("Datos būtiski trūkumi netika konstatēti.\n\nViens īpašnieks.");
  });

  it("faktu lapa, secinājums un brīdinājums pirms PDF", () => {
    const b = mergeSourceBlocksWithDefaults({} as WorkspaceSourceBlocks);
    const toRow = ([date, km, , country]: Spec) => ({ date, odometer: String(km), country: country ?? "" });
    const sourceBlocks = {
      ...b,
      auto_records: { ...b.auto_records, serviceHistory: CASE.filter((s) => s[2] === D).map(toRow) },
      autodna: { ...b.autodna, serviceHistory: CASE.filter((s) => s[2] !== D).map(toRow) },
    } as WorkspaceSourceBlocks;
    const facts = buildCanonicalFacts({ vin: "WBAZZZ00000000001", sourceBlocks });
    expect(facts.sheet).toContain(`SĪKS KRITUMS (NAV korekcija, NAV neatbilstība; tikai nobraukuma laukā, burtiski, citur nepiemin): ${CANON}`);
    expect([facts.rollbacks.length, facts.suspectedEntryErrors.length, facts.odometerAnomaly]).toEqual([0, 0, false]);
    expect(resolveReportClosing(reportClosingSignalsFromFacts(facts), "PRIVĀTS").scenario).toBe("clear");
    const order = buildLawOrderContext({ sourceBlocks, vin: null });
    const ids = (label: string, text: string) => checkAiCommentLint([{ label, text }], { totalLossFound: false, order }).map((f) => f.id);
    expect(ids("CSDD", AI)).toContain("law_small_odometer_drop");
    expect(ids("CSDD", CANON)).not.toContain("law_small_odometer_drop");
    expect(ids(ADMIN_SUMMARY_SECTION_SUMMARY_HEADING, `Secinājums.\n\n${CANON}`)).toContain("law_small_odometer_drop");
    expect(applySourceCommentFactGuards(AI, { blockKey: "autodna", sourceBlocks })).not.toContain("korekcija");
  });
});
