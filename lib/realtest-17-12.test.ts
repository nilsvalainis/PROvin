/**
 * Reālais FlashMax tests 17.12.2026 (prod main 1b6a50b5): Golf VI CGGA (privāts), BMW 530d N57 (B2B), Opel Vivaro M9R.
 * Teksti - no prod ✨ maršrutu izvades (bez personas datiem). Katram atrastajam trūkumam - deterministisks labojums.
 */
import { describe, expect, it } from "vitest";
import { findRiskKmRangePhrases, rewriteRiskKmRanges } from "@/lib/risk-km-range-guard";
import { criticFieldFindings } from "@/lib/ai-critic";
import type {
  TechnicalRiskCodeKnownIssue,
  TechnicalRiskRecall,
} from "@/lib/admin-ai-technical-risk-map-types";
import {
  fixVinGrammar,
  orderSectionsByKnownIssues,
  postprocessTechnicalRiskText,
  RECALL_UNCONFIRMED_SENTENCE,
  reconcileRecallSection,
  splitRiskSections,
  stripDamageMoneyAmounts,
  stripRejectedKnownIssueSections,
  stripStrengthsSections,
} from "@/lib/tech-risk-text-postprocess";
import { orderKnownIssuesByCodePriority } from "@/lib/unit-facts/known-issue-priority";
import { formatApplicableUnitFactsForPrompt } from "@/lib/unit-facts/check";
import { UNIT_FACTS } from "@/lib/unit-facts/facts";
import {
  applyReportOpeningSentence,
  REPORT_CLOSING_TEXT,
  REPORT_CLOSING_TEXT_B2B,
  reportClosingSentence,
  reportClosingSignalsFromFacts,
  resolveReportClosing,
  EMPTY_REPORT_CLOSING_SIGNALS,
  type ReportClosingFactsLike,
} from "@/lib/report-closing-sentence";
import {
  dedupeRepeatedQuantities,
  enforceSingleNextStep,
  ensureMileageRateSentence,
  postprocessSummaryText,
  softenCategoricalMaintenance,
  stripPurchaseFraming,
  trimSummaryToLength,
} from "@/lib/summary-postprocess";
import {
  COUNTRY_NEXT_STEP_TABLE,
  LV_UNREGISTERED_NEXT_STEP,
  resolveReportNextStep,
} from "@/lib/report-next-step-by-country";
import {
  buildMileageRateSegments,
  formatCountryRatesSentenceLv,
  formatMileageRateBlock,
} from "@/lib/mileage-rate-segments";

// ---------------------------------------------------------------------------------------------
// 17.12 teksti
// ---------------------------------------------------------------------------------------------

const GOLF_RISK = `Zobsiksna
CGGA dzinēja sadales mehānisma piedziņā tiek izmantotas divas zobsiksnas (galvenā un starpvārpstas). Lai gan automašīnas nobraukums ir 45 304 km un tipiskais maiņas intervāls ir no 90 000 līdz 120 000 km, siksnu materiāls un spriegotājrullīši noveco laika gaitā (ieteicamais ekspluatācijas limits ir 5-6 gadi). Pēc aptuveni 14 gadu ekspluatācijas pastāv paaugstināts zobsiksnas pārtrūkšanas vai pārlēkšanas risks, kas var radīt vārstu un dzinēja iekšējos bojājumus.

Manuālā pārnesumkārba
Piecu pakāpju manuālās pārnesumkārbas mezglu tipiskais nodiluma intervāls ir no 100 000 līdz 180 000 km. Šim kārbas tipam raksturīgs primārās un sekundārās vārpstas dubultā gultņa priekšlaicīgs nodilums, kas var izraisīt pastiprinātu transmisijas troksni un gultņu defektu.

Droseles mezgls
Droseļvārsta aizsērēšana ar eļļas un kvēpu nosēdumiem šim dzinējam bieži novērojama ar nobraukumu no 60 000 līdz 120 000 km. Netīrumu uzkrāšanās dēļ iespējama aizvara ķeršanās, kas apgrūtina auksto iedarbināšanu un rada nevienmērīgu dzinēja darbību tukšgaitā.

Aizdedzes spoles un svečvadi
Aizdedzes sistēmas elementu caursite mitrumā vai sveču uzgaļu novecošanās parasti kļūst aktuāla ar nobraukumu no 80 000 līdz 140 000 km. Bojājumi šajos mezglos var radīt aizdedzes izlaidumus un dzinēja raustīšanos slodzes brīžos.

Kartera ventilācija
Eļļas atdalītāja un kartera ventilācijas kanālu aizsērēšana ar eļļas un kondensāta emulsiju raksturīga ekspluatācijā ar īsiem braucieniem, ar nobraukumu no 50 000 līdz 100 000 km. Ziemas apstākļos aizsalis vai bloķēts separators var radīt spiediena pieaugumu karterī un izraisīt eļļas izspiešanu caur blīvslēgiem.

Termostata korpuss un dzesēšanas šķidruma sūknis
Plastmasas flanču plaisāšana un blīvju elastības zudums vecuma ietekmē šim agregātam parasti izpaužas ar nobraukumu no 90 000 līdz 150 000 km. Mezglu novecošanās rezultātā pastāv dzesēšanas šķidruma noplūdes un dzinēja pārkaršanas risks.

Bojājumu tehniskās sekas
Automašīnai fiksēti 3 negadījumu ieraksti Beļģijā. 2013. gada februāra bojājums priekšpusē skāra priekšējo bamperi, dzesēšanas un kondicioniera radiatorus, siju un lukturu stiprinājumus, kas atbilst ārējo elementu atjaunošanai bez lonžeronu deformācijas.

Ražotāja atsaukumi
KBA un ES Safety Gate datubāzēs šim VIN atsaukuma kampaņa nav atrasta. Izpildi var noskaidrot pie autorizētā pārstāvja pēc VIN.

Stiprās puses
Vienkāršas konstrukcijas atmosfēriskais 1.4 16V MPI benzīna dzinējs bez turbokompresora un bez tiešās iesmidzināšanas. Mazs un vienmērīgs nobraukums viena īpašnieka ekspluatācijā Beļģijā, kā arī piecu pakāpju manuālā pārnesumkārba ar vienkāršu apkopi.`;

const ki = (component_lv: string, verification: TechnicalRiskCodeKnownIssue["verification"], code = "CGGA"): TechnicalRiskCodeKnownIssue => ({
  code,
  component_lv,
  issue: component_lv,
  typical_km_range: null,
  confidence: "high",
  sources: [],
  verification,
});

const GOLF_KI: TechnicalRiskCodeKnownIssue[] = [
  ki("zobsiksna (sadales mehānisma siksnu pāris)", "confirmed"),
  ki("kartera ventilācijas eļļas atdalītājs", "rejected"),
  ki("droseļvārsta mezgls", "rejected"),
  ki("ātrumkārbas primārās/sekundārās vārpstas gultnis", "rejected"),
];
const GOLF_RECALLS: TechnicalRiskRecall[] = [{ id_or_title: "nav atrasts", source: "KBA/EU Safety Gate", status_known: false }];

const BMW_RISK = `Klaņu un kloķvārpstas gultņu ieliktņi
N57D30O1 dzinējam raksturīgs gultņu ieliktņu pastiprināts nodilums un pagriešanās eļļas degradācijas un slodzes ietekmē, parasti diapazonā no 200 000 līdz 300 000 km. Ar nobraukumu 283 685 km šī automašīna atrodas šajā diapazonā.

Sadales ķēde
N57D30O1 dzinējam sadales ķēde atrodas dzinēja aizmugurē, kārbas pusē. Tipiskais ķēdes izstiepšanās un hidrauliskā spriegotāja nodiluma intervāls ir no 180 000 līdz 260 000 km, un šī automašīna to jau ir pārsniegusi.

EGR dzesētājs un ieplūdes kolektors
N57 dzinējiem raksturīga EGR dzesētāja iekšēja plaisāšana un dzesēšanas šķidruma (glikola) noplūde kvēpos. Pēc dīlera datiem 25.06.2020 ar nobraukumu 194 181 km automašīnai jau ir veikta EGR dzesētāja un ieplūdes kolektora nomaiņa.

Turbokompresors
Ar nobraukumu virs 200 000 km N57 dzinēja turbokompresoram pieaug mainīgās ģeometrijas mehānisma iestrēgšanas varbūtība.

Bojājumu tehniskās sekas
Vēsturē fiksēti vairāki apdrošināšanas gadījumi. Būtiskākais zaudējumu ieraksts reģistrēts 2023. gada janvārī Vācijā ar aprēķinātajiem zaudējumiem 20 000-22 500 apmērā, un tas skāra nesošos virsbūves elementus, drošības sistēmu un piekari.

Ražotāja atsaukumi
Oficiālā dīlera datos EGR dzesētāja un ieplūdes kolektora kampaņa atzīmēta kā izpildīta 25.06.2020 ar nobraukumu 194 181 km. EU Safety Gate meklēšanā kampaņa nav atrasta. Izpildi var noskaidrot pie autorizētā pārstāvja pēc VIN.

Stiprās puses
N57D30O1 dzinējam jau ir veikta EGR dzesētāja un ieplūdes kolektora nomaiņa ar nobraukumu 194 181 km, savukārt ZF 8HP automātiskā kārba konstrukcijas ziņā izceļas ar augstu griezes momenta izturību.`;

const BMW_KI: TechnicalRiskCodeKnownIssue[] = [
  ki("klaņu un pamatnes šāles", "confirmed", "N57D30O1"),
  ki("sadales ķēde", "confirmed", "N57D30O1"),
  ki("EGR dzesētājs", "confirmed", "N57D30O1"),
  ki("eļļas filtra korpuss", "rejected", "N57D30O1"),
];
const BMW_RECALLS: TechnicalRiskRecall[] = [
  { id_or_title: "EGR dzesētāja tehniskā kampaņa (glikola noplūde / aizdegšanās risks)", source: "Dīleris D46 / KBA", status_known: true },
  { id_or_title: "nav atrasts", source: "EU Safety Gate", status_known: false },
];

const VIVARO_RECALL = `Ražotāja atsaukumi
KBA un EU Safety Gate datubāzēs šim VIN kods kampaņa nav atrasta. Izpildi var noskaidrot pie autorizētā pārstāvja pēc VIN koda.

Stiprās puses
M9R 2.0 CDTI dzinējam ir izturīgs čuguna bloks un uzticama Bosch Common Rail degvielas sistēma bez hroniska degvielas sūkņa skaidu veidošanās riska.`;

const GOLF_SUMMARY_17_12 = `Izvērtējot pieejamos datus, konstatēti punkti, kas pirms lēmuma par automašīnas iegādi jāpārbauda klātienē vai servisā.

Automašīnai Beļģijā reģistrēts 1 īpašnieks, un tās ekspluatācijas dati liecina par ļoti mazu nobraukuma intensitāti, vidēji ap 3 000 km gadā. Laika posmā no 2014. gada janvāra līdz 2026. gada martam odometra rādījums pieaudzis par 36 143 km, kas atbilst aptuveni 3 000 km gadā un saglabā tādu pašu lietošanas ritmu kā pirmajos gados. Šāds temps ir raksturīgs maz izmantotam pilsētas auto ar vienkāršu atmosfērisko dzinēju, un odometra pieauguma līknē kritumu nav.

Lai iegūtu pilnu pārskatu par Beļģijas perioda nobraukuma dinamiku un oficiāli fiksētu pašreizējo rādījumu, no pārdevēja jāpieprasa Car-Pass izraksts, kā arī kopā ar pārdevēju jāveic agregātu numuru salīdzināšana CSDD, jo citos veidos šie dati nav iegūstami.

Vēsturē fiksēti 3 negadījumu ieraksti 2013. un 2014. gadā
Pēc rakstura tie ir nelieli, lokāli priekšdaļas un bampera bojājumi bez ietekmes uz virsbūves nesošo konstrukciju.

Galvenā tehniskā uzmanība jāpievērš dzinēja divu zobsiksnu piedziņai, kurai, neraugoties uz zemo nobraukumu (45 304 km), gumijas materiāla un spriegotāju vecuma dēļ ir beidzies pieļaujamais ekspluatācijas laiks. Ja nav dokumentu par nesenu maiņu, siksnu komplekts pirms tālākas ekspluatācijas ir jānomaina.`;

const BMW_SUMMARY_17_12 = `Datos fiksēts nobraukuma samazinājums, tāpēc pirms lēmuma par automašīnas iegādi visi apstākļi rūpīgi jāizvērtē.

Automašīna no 2015. līdz 2023. gadam ekspluatēta Vācijā, bet kopš 2023. gada augusta ir reģistrēta Latvijā, kur tai bijuši 3 īpašnieki. Nobraukuma vēsturē ievešanas posmā redzama odometra rādījuma neatbilstība: 2023. gada maijā Vācijā fiksēti 230 000 km, bet tā paša gada augustā Latvijā reģistrēti 215 078 km. Tas ir vismaz 14 922 km samazinājums, tāpēc patieso nobraukumu, ņemot vērā jaunāko 283 685 km atzīmi, ir grūtāk novērtēt.

Vēsturē fiksēti 7 negadījumu ieraksti, tostarp apjomīgs zaudējumu gadījums 2023. gada sākumā Vācijā, kā arī vairāki lokāli un kosmētiski remonti. Tādēļ klātienē jāpārbauda virsbūves ģeometrija, nesošie mezgli un veiktā remonta kvalitāte.`;

// ---------------------------------------------------------------------------------------------
// 1) Stiprās puses
// ---------------------------------------------------------------------------------------------

describe("1) «Stiprās puses» / «Plusi» kodā ārā (v1 un v2)", () => {
  it("Golf, BMW, Vivaro: sadaļa un saturs ārā, pārējais paliek", () => {
    for (const t of [GOLF_RISK, BMW_RISK, VIVARO_RECALL]) {
      const out = stripStrengthsSections(t);
      expect(out).not.toMatch(/Stiprās puses/);
      expect(out).not.toMatch(/čuguna bloks|augstu griezes momenta|Vienkāršas konstrukcijas atmosfēriskais/);
      expect(out).toMatch(/Ražotāja atsaukumi/);
    }
  });
  it("arī «Plusi» un rindkopa «Stiprās puses: …»; bez kartes (v1)", () => {
    const t = `Sadales ķēde\nĶēde aizmugurē.\n\nPlusi\nIzturīgs bloks.\n\nStiprās puses: laba kārba.\n\nTurbo\nRisks.`;
    const out = postprocessTechnicalRiskText(t);
    expect(out).toBe("Sadales ķēde\nĶēde aizmugurē.\n\nTurbo\nRisks.");
  });
});

// ---------------------------------------------------------------------------------------------
// 2) EUR / apdrošināšanas summas
// ---------------------------------------------------------------------------------------------

describe("2) apdrošināšanas / zaudējumu summas risku tekstā ārā", () => {
  it("BMW: «ar aprēķinātajiem zaudējumiem 20 000-22 500 apmērā» ārā, teikums paliek", () => {
    const out = stripDamageMoneyAmounts(BMW_RISK);
    expect(out).not.toMatch(/20 000|22 500|apmērā/);
    expect(out).toContain("Būtiskākais zaudējumu ieraksts reģistrēts 2023. gada janvārī Vācijā, un tas skāra nesošos virsbūves elementus");
    // km skaitļi netiek aiztikti
    expect(out).toContain("283 685 km");
    expect(out).toContain("194 181 km");
  });
  it("arī ar valūtu un «atlīdzības summa līdz 2 000 €»", () => {
    expect(stripDamageMoneyAmounts("Ieraksts ar zaudējumu summu līdz 2 000 € fiksēts 2014. gadā.")).toBe("Ieraksts fiksēts 2014. gadā.");
    expect(stripDamageMoneyAmounts("Remonts par 1 500 EUR veikts 2016. gadā.")).toBe("Remonts veikts 2016. gadā.");
  });
});

// ---------------------------------------------------------------------------------------------
// 3) Neapstiprinātās koda kaites
// ---------------------------------------------------------------------------------------------

describe("3) kaites, ko otrs modelis NEapstiprināja, tekstā nepaliek", () => {
  it("Golf: kartera ventilācija, droseles mezgls, kārbas vārpstas gultnis («Manuālā pārnesumkārba») ārā", () => {
    const out = stripRejectedKnownIssueSections(GOLF_RISK, GOLF_KI);
    const headings = splitRiskSections(out).map((s) => s.heading);
    expect(headings).not.toContain("Kartera ventilācija");
    expect(headings).not.toContain("Droseles mezgls");
    expect(headings).not.toContain("Manuālā pārnesumkārba");
    expect(headings).toEqual(expect.arrayContaining(["Zobsiksna", "Aizdedzes spoles un svečvadi", "Bojājumu tehniskās sekas", "Ražotāja atsaukumi"]));
  });
  it("apstiprinātās kaites sadaļa paliek, arī ja tās tekstā ir noraidītās kaites vārdi", () => {
    const t = `Sadales ķēde\nĶēde aizmugurē; eļļas filtra korpuss nav šīs sadaļas tēma.\n\nEļļas filtra korpuss\nNoplūdes.`;
    const out = stripRejectedKnownIssueSections(t, BMW_KI);
    expect(out).toBe("Sadales ķēde\nĶēde aizmugurē; eļļas filtra korpuss nav šīs sadaļas tēma.");
  });
});

// ---------------------------------------------------------------------------------------------
// 4) Pirmā sadaļa = augstākās prioritātes koda kaite
// ---------------------------------------------------------------------------------------------

describe("4) sadaļu secība pēc koda kaišu prioritātes", () => {
  it("N57: kaišu secībā sadales ķēde pirms klaņu gultņiem (tabula), pārējās kartes secībā", () => {
    expect(orderKnownIssuesByCodePriority(BMW_KI, "N57D30O1").map((i) => i.component_lv)).toEqual([
      "sadales ķēde",
      "klaņu un pamatnes šāles",
      "EGR dzesētājs",
      "eļļas filtra korpuss",
    ]);
  });
  it("BMW teksts: 1. sadaļa «Sadales ķēde», 2. gultņi; bojājumi un atsaukumi paliek beigās", () => {
    const out = orderSectionsByKnownIssues(BMW_RISK, BMW_KI, "N57D30O1");
    const h = splitRiskSections(out).map((s) => s.heading);
    expect(h[0]).toBe("Sadales ķēde");
    expect(h[1]).toBe("Klaņu un kloķvārpstas gultņu ieliktņi");
    expect(h[2]).toBe("EGR dzesētājs un ieplūdes kolektors");
    expect(h.slice(-3)).toEqual(["Bojājumu tehniskās sekas", "Ražotāja atsaukumi", "Stiprās puses"]);
  });
  it("N57 kloķvārpstas skriemelis (vibrāciju slāpētājs) - ja karte to nosauc, tas ir 2. (pirms gultņiem)", () => {
    const issues = [...BMW_KI, ki("kloķvārpstas skriemelis (vibrāciju slāpētājs)", "confirmed", "N57D30O1")];
    expect(orderKnownIssuesByCodePriority(issues, "N57D30O1").slice(0, 3).map((i) => i.component_lv)).toEqual([
      "sadales ķēde",
      "kloķvārpstas skriemelis (vibrāciju slāpētājs)",
      "klaņu un pamatnes šāles",
    ]);
  });
  it("kods bez tabulas (CGGA) - kartes secība; Golf 1. sadaļa paliek «Zobsiksna»", () => {
    const out = postprocessTechnicalRiskText(GOLF_RISK, { codeKnownIssues: GOLF_KI, recalls: GOLF_RECALLS, engineCode: "CGGA" });
    expect(splitRiskSections(out)[0]!.heading).toBe("Zobsiksna");
  });
  it("N57 skriemelis (demferis) faktu blokā promptam: piesardzīgi, tikai N57 (Nils 23.12)", () => {
    const facts = (engine: string) => formatApplicableUnitFactsForPrompt({ contextText: `Dzinēja kods: ${engine}`, vehicleLabel: "BMW 530d", year: 2012 });
    expect(facts("N57D30")).toMatch(/skriemelis \(demferis\)[^\n]*var atslāņoties[^\n]*nevis konstatēts bojājums/);
    expect(facts("N47D20")).not.toMatch(/skriemel/);
    expect(facts("B57D30")).not.toMatch(/skriemel/);
    expect(UNIT_FACTS.find((x) => x.id === "bmw_n57_crank_pulley_damper")?.status).toBe("verified");
  });
});

// ---------------------------------------------------------------------------------------------
// 5) Ražotāja atsaukumi
// ---------------------------------------------------------------------------------------------

describe("5) atsaukumi: «nav atrasta» nav, ja kartē ir kampaņa; gramatika", () => {
  it("BMW: kartē EGR kampaņa -> teikums «… nav atrasta» ārā, dīlera izpilde paliek", () => {
    const out = reconcileRecallSection(BMW_RISK, BMW_RECALLS);
    const s = splitRiskSections(out).find((x) => x.heading === "Ražotāja atsaukumi")!;
    expect(s.body).not.toMatch(/nav atrasta/);
    expect(s.body).toContain("atzīmēta kā izpildīta 25.06.2020");
  });
  it("kartē kampaņa ar nezināmu statusu, teksts tikai «nav atrasta» -> kanonisks teikums", () => {
    const recalls: TechnicalRiskRecall[] = [{ id_or_title: "Takata (Golf VI)", source: "web", status_known: false }];
    const out = reconcileRecallSection(GOLF_RISK, recalls);
    const s = splitRiskSections(out).find((x) => x.heading === "Ražotāja atsaukumi")!;
    expect(s.body).toBe(RECALL_UNCONFIRMED_SENTENCE);
  });
  it("kartē tikai «nav atrasts» -> «nav atrasta» paliek (nav pretrunas)", () => {
    expect(reconcileRecallSection(GOLF_RISK, GOLF_RECALLS)).toContain("atsaukuma kampaņa nav atrasta");
  });
  it("Vivaro gramatika: «šim VIN kods kampaņa» -> «šim VIN kampaņa»", () => {
    expect(fixVinGrammar(VIVARO_RECALL)).toContain("datubāzēs šim VIN kampaņa nav atrasta");
    expect(fixVinGrammar(VIVARO_RECALL)).not.toMatch(/šim VIN kods/);
  });
});

// ---------------------------------------------------------------------------------------------
// 6) Golf slēguma scenārijs
// ---------------------------------------------------------------------------------------------

/** Golf faktu lapa 17.12 (bojājumu rindas no 3 avotiem; CARFAX aplēse 1 000 - 2 000 €; 1 automātisks brīdinājums). */
const GOLF_FACTS: ReportClosingFactsLike = {
  rollbacks: [],
  odometerAnomaly: false,
  carverticalMileageWarning: false,
  listingBelowRecorded: [],
  registryStatusLines: [],
  totalLoss: false,
  reportIncidentCount: 3,
  damageEvidence: {
    total: 7,
    hasDealerBodyOrGlassWork: false,
    rows: [
      { date: "01.2014", descriptionLv: "Bojājuma / negadījuma ieraksts", amount: "800 - 900 €" },
      { date: "02.2013", descriptionLv: "Bojājuma / negadījuma ieraksts", amount: "1 300 - 1 400 €" },
      { date: "02.2013", descriptionLv: "Bojājuma / negadījuma ieraksts", amount: "900 - 1 000 €" },
      { date: "02.2013", descriptionLv: "Bojājuma / negadījuma ieraksts", amount: "1 001 - 1 500 €" },
      { date: "01.2014", descriptionLv: "Bojājuma / negadījuma ieraksts", amount: "751 - 1 000 €" },
      { date: "02.2013", descriptionLv: "Bojājuma / negadījuma ieraksts", amount: "1 000 - 2 000 €" },
      { date: "01.2014", descriptionLv: "Bojājuma / negadījuma ieraksts", amount: "750 - 1 000 €" },
    ],
  },
  suspectedEntryErrors: [],
  alertBannerTexts: [
    "Brīdinājums: Transportlīdzeklim reģistrēti ceļu satiksmes negadījumi vai fiksēti būtiski zaudējumu atlīdzības prasījumi.",
  ],
};
const NOW = new Date(Date.UTC(2026, 11, 17));

describe("6) Golf: veci kosmētiski bojājumi -> clear (ne check_in_person)", () => {
  it("cēlonis 1 (1b6a50b5): CARFAX «1 000 - 2 000 €» > 1 500 € slieksnis; tagad augšējā robeža ≤ 2 500 €", () => {
    const s = reportClosingSignalsFromFacts(GOLF_FACTS, NOW);
    expect(s.oldCosmeticDamageOnly).toBe(true);
  });
  it("cēlonis 2: bojājumu automātiskais brīdinājums vairs nav atsevišķs punkts -> clear", () => {
    const s = reportClosingSignalsFromFacts(GOLF_FACTS, NOW);
    expect(s.alertCount).toBe(0);
    expect(resolveReportClosing(s).scenario).toBe("clear");
    expect(resolveReportClosing(s, "B2B").sentence).toBe("Datos būtiski trūkumi netika konstatēti.");
  });
  it("nesošās daļas / summa > 2 500 € / svaigs bojājums -> joprojām check_in_person", () => {
    const rows = GOLF_FACTS.damageEvidence.rows!;
    const heavy = { ...GOLF_FACTS, damageEvidence: { ...GOLF_FACTS.damageEvidence, rows: [...rows, { date: "02.2013", amount: "2 500 - 5 000 €" }] } };
    expect(resolveReportClosing(reportClosingSignalsFromFacts(heavy, NOW)).scenario).toBe("check_in_person");
    const structural = { ...GOLF_FACTS, damageEvidence: { ...GOLF_FACTS.damageEvidence, rows: [...rows, { date: "02.2013", descriptionLv: "lonžerona deformācija" }] } };
    expect(resolveReportClosing(reportClosingSignalsFromFacts(structural, NOW)).scenario).toBe("check_in_person");
    const fresh = { ...GOLF_FACTS, damageEvidence: { ...GOLF_FACTS.damageEvidence, rows: [{ date: "03.2025", amount: "800 - 900 €" }, { date: "04.2025", amount: "800 - 900 €" }] } };
    expect(resolveReportClosing(reportClosingSignalsFromFacts(fresh, NOW)).scenario).toBe("check_in_person");
  });
});

// ---------------------------------------------------------------------------------------------
// 7) Kopsavilkuma ievads, secinājums, garums, nākamais solis, kategorisks termiņš
// ---------------------------------------------------------------------------------------------

describe("7) kopsavilkums: bez pirkuma ievada, kanonisks secinājums, ≤ 1 000 / 900, viens nākamais solis", () => {
  it("secinājuma teksti bez «pirms lēmuma par … iegādi»; B2B bez pirkuma ietvara", () => {
    const all = [
      ...Object.values(REPORT_CLOSING_TEXT),
      ...Object.values(REPORT_CLOSING_TEXT_B2B),
      reportClosingSentence("serious", { ...EMPTY_REPORT_CLOSING_SIGNALS, rollbackCount: 1 }),
    ];
    for (const s of all) expect(s).not.toMatch(/pirms lēmuma/);
    for (const s of Object.values(REPORT_CLOSING_TEXT_B2B)) expect(s).not.toMatch(/iegād|pirk/);
    expect(reportClosingSentence("serious", { ...EMPTY_REPORT_CLOSING_SIGNALS, rollbackCount: 1 }, "B2B")).toBe(
      "Datos fiksēts nobraukuma samazinājums, citu būtisku trūkumu datos nav.",
    );
  });

  it("frāze modeļa tekstā ārā (arī B2B «pirms iegādes»)", () => {
    expect(stripPurchaseFraming("Odometrs, pirms lēmuma par automašīnas iegādi, jāsalīdzina.", "PRIVĀTS")).toBe("Odometrs jāsalīdzina.");
    expect(stripPurchaseFraming("Pirms iegādes jāizvērtē remonts.", "B2B")).toBe("Jāizvērtē remonts.");
  });

  it("kategorisks termiņš -> nosacīts ieteikums (Golf riska rindkopa)", () => {
    const out = softenCategoricalMaintenance(GOLF_SUMMARY_17_12);
    expect(out).not.toMatch(/ir beidzies|ir jānomaina/);
    expect(out).toContain("var būt sasniegts ieteicamais nomaiņas laiks");
    expect(out).toContain("Ja nav dokumentu par nesenu maiņu, nomaiņa ir ieteicama.");
  });

  it("nākamais solis: tikai viens (BE Car-Pass), sajaukts teikums ar CSDD -> kanonisks", () => {
    expect(resolveReportNextStep({ gapCountryIso: "BE", longestGapMonths: 146, lvStatus: "unregistered" }).steps).toEqual([
      COUNTRY_NEXT_STEP_TABLE.BE,
    ]);
    const out = enforceSingleNextStep(GOLF_SUMMARY_17_12, COUNTRY_NEXT_STEP_TABLE.BE);
    expect(out).toContain(COUNTRY_NEXT_STEP_TABLE.BE!.sentenceLv);
    expect(out).not.toMatch(/numuru salīdzināšana|kopā ar pārdevēju/);
    // bez ārvalsts soļa - LV numuru salīdzināšana
    expect(resolveReportNextStep({ longestGapMonths: 0, lvStatus: "unregistered" }).steps).toEqual([LV_UNREGISTERED_NEXT_STEP]);
  });

  it("katrs skaitlis vienreiz: «vidēji ap 3 000 km gadā» un «aptuveni 3 000 km gadā» -> viens; «(45 304 km)» paliek, ja vienīgais", () => {
    const out = dedupeRepeatedQuantities(GOLF_SUMMARY_17_12);
    expect(out.match(/3 000 km gadā/g)).toHaveLength(1);
    expect(out).toContain("36 143 km");
    expect(out).toContain("(45 304 km)");
    const twice = dedupeRepeatedQuantities("Nobraukums ir 45 304 km.\n\nZobsiksna, neraugoties uz zemo nobraukumu (45 304 km), ir veca.");
    expect(twice.match(/45 304/g)).toHaveLength(1);
  });

  it("Golf 17.12 teksts pēc visas pēcapstrādes: secinājums clear pirmais, ≤ 1 000 zīmes, nav aizliegto formu", () => {
    const opened = applyReportOpeningSentence(GOLF_SUMMARY_17_12, REPORT_CLOSING_TEXT.clear);
    const out = postprocessSummaryText(opened, { variant: "PRIVĀTS", nextStep: COUNTRY_NEXT_STEP_TABLE.BE });
    expect(out.split("\n\n")[0]).toBe(REPORT_CLOSING_TEXT.clear);
    expect(out).not.toMatch(/pirms lēmuma|konstatēti punkti|ir beidzies|ir jānomaina|numuru salīdzināšana/);
    expect(out).toContain("Car-Pass");
    expect(out.match(/3 000 km gadā/g)).toHaveLength(1);
    expect(out).toContain("2014. gadā. Pēc rakstura");
    // 17.12 (4. kārta): agrāk ≤ 1 000 sanāca tikai tāpēc, ka DE soļa regex /T[ÜU]V/i ķēra «apTUVeni» un izmeta
    // teikumu ar 36 143 km. Tagad teikums paliek; garumu tālāk ierobežo pārģenerēšana (G2 > 1 300).
    expect(out).toContain("36 143 km");
    expect(out.length).toBeLessThanOrEqual(1300);
    // idempotents
    expect(postprocessSummaryText(out, { variant: "PRIVĀTS", nextStep: COUNTRY_NEXT_STEP_TABLE.BE })).toBe(out);
  });

  it("garuma griesti: teikumi, kuru visi skaitļi jau minēti, ārā no beigām; nākamais solis aizsargāts", () => {
    const t = `A.\n\nNobraukums 230 000 km un 215 078 km. Teikums bez skaitļiem par vēsturi, kas ir ilgs un paskaidrojošs.\n\nAtkārtoti: 230 000 km pret 215 078 km.`;
    const out = trimSummaryToLength(t, 100);
    expect(out).not.toContain("Atkārtoti");
    expect(out).toContain("Teikums bez skaitļiem");
  });
});

// ---------------------------------------------------------------------------------------------
// 8) B2B: tempi un DE dokumentu solis
// ---------------------------------------------------------------------------------------------

/** BMW 530d rādījumi (CSDD, dīleris, vēstures atskaites; ar dīlera ievades troksni un DE -> LV kritumu). */
const BMW_READINGS = [
  { date: "26.10.2015", km: 7298 }, { date: "05.11.2015", km: 5286 }, { date: "13.11.2015", km: 7298 },
  { date: "12.02.2016", km: 23044 }, { date: "16.08.2016", km: 48575 }, { date: "15.12.2016", km: 65899 },
  { date: "19.04.2017", km: 88327 }, { date: "13.09.2017", km: 113960 }, { date: "27.09.2017", km: 111011 },
  { date: "28.10.2017", km: 113974 }, { date: "26.01.2018", km: 128666 }, { date: "13.04.2018", km: 128660 },
  { date: "17.05.2018", km: 150450 }, { date: "04.10.2018", km: 170008 }, { date: "13.08.2019", km: 180220 },
  { date: "21.01.2020", km: 189489 }, { date: "25.06.2020", km: 194181 }, { date: "02.06.2022", km: 204063 },
  { date: "01.01.2023", km: 223500 }, { date: "01.05.2023", km: 230000 }, { date: "22.08.2023", km: 215078 },
  { date: "06.09.2024", km: 244636 }, { date: "15.10.2025", km: 272574 }, { date: "12.10.2026", km: 283685 },
];

describe("8) B2B: nobraukuma tempi pa valstīm un DE dokumentu solis", () => {
  const crossCountryDrop = (fromKm: number, toKm: number) =>
    fromKm === 230000 && toKm === 215078 ? { fromCountry: "Vācija", toCountry: "Latvija" } : null;
  const rates = buildMileageRateSegments(BMW_READINGS, { firstRegDate: "10.2015", crossCountryDrop });

  it("kritums pie ievešanas DE -> LV: tempi katrā valstī (agrāk «netiek rēķināti»); dīlera troksnis ≤ 3 000 km ignorēts", () => {
    expect(rates.hasDrop).toBe(false);
    expect(rates.crossCountryDrops).toEqual([
      expect.objectContaining({ fromKm: 230000, toKm: 215078, fromCountry: "Vācija", toCountry: "Latvija" }),
    ]);
    expect(rates.overallRatePerYear).toBeNull();
    const sentence = formatCountryRatesSentenceLv(rates);
    expect(sentence).toMatch(/^Vidējais temps: Vācijā ap 30 000 km gadā, Latvijā ap 22 000 km gadā\.$/);
    expect(formatMileageRateBlock(rates)).toContain("Kritums pie valsts maiņas");
    expect(formatMileageRateBlock(rates)).not.toContain("kritumu starp apstiprinātajiem rādījumiem nav");
  });

  it("kritums tajā pašā valstī (nav zināma ievešana) - tempi joprojām netiek rēķināti", () => {
    expect(buildMileageRateSegments(BMW_READINGS, { firstRegDate: "10.2015" }).hasDrop).toBe(true);
  });

  it("nākamais solis: kritums pēc Vācijas -> DE TÜV / servisa grāmatiņa", () => {
    expect(resolveReportNextStep({ dropCountryIso: "DE", longestGapMonths: 0, lvStatus: "registered" }).steps).toEqual([
      COUNTRY_NEXT_STEP_TABLE.DE,
    ]);
  });

  it("BMW B2B 17.12 teksts -> tempi + DE solis ielikti, bez pirkuma ietvara, ≤ 900 zīmes", () => {
    const opening = "Datos fiksēts nobraukuma samazinājums pēc ievešanas Latvijā (230 000 -> 215 078 km); ir arī 7 bojājumu ieraksti.";
    const opened = applyReportOpeningSentence(BMW_SUMMARY_17_12, opening);
    const out = postprocessSummaryText(opened, {
      variant: "B2B",
      nextStep: COUNTRY_NEXT_STEP_TABLE.DE,
      rateSentence: formatCountryRatesSentenceLv(rates),
    });
    expect(out.split("\n\n")[0]).toBe(opening);
    expect(out).toMatch(/ap 30 000 km gadā/);
    expect(out).toContain("TÜV");
    expect(out).not.toMatch(/iegād|pirms lēmuma/);
    expect(out.length).toBeLessThanOrEqual(900);
  });

  it("ja modelis tempus uzrakstīja pats - teikums netiek dublēts", () => {
    const t = "A.\n\nVācijā ap 30 000 km gadā.";
    expect(ensureMileageRateSentence(t, "Vidējais nobraukuma temps: X ap 1 km gadā.")).toBe(t);
  });
});

// ---------------------------------------------------------------------------------------------
// 9) Nils 17.12 papildu prasība: kaišu skaidrojumos bez km diapazoniem
// ---------------------------------------------------------------------------------------------


describe("9) kaišu skaidrojumos nav tipiskā nobraukuma diapazonu - «šajā nobraukuma posmā»", () => {
  const SOURCE = "CSDD 12.10.2026 283 685 km; dīleris 25.06.2020 194 181 km; 01.05.2023 230 000 km";

  it("apstākļa formas pārraksta; faktiskais nobraukums un dīlera km paliek", () => {
    const t = [
      "N57D30O1 dzinējam raksturīgs gultņu ieliktņu nodilums, parasti diapazonā no 200 000 līdz 300 000 km. Ar nobraukumu 283 685 km šī automašīna atrodas šajā posmā.",
      "Ar nobraukumu virs 200 000 km N57 dzinēja turbokompresoram pieaug mainīgās ģeometrijas mehānisma iestrēgšanas varbūtība.",
      "Priekšējo šķērssviru gumijas bukšu plaisāšana ir tipisks nolietojums 40 000-80 000 km intervālā.",
      "Pēc dīlera datiem 25.06.2020 ar nobraukumu 194 181 km jau veikta EGR dzesētāja nomaiņa.",
      "Droseļvārsta aizsērēšana šim dzinējam bieži novērojama ar nobraukumu no 60 000 līdz 120 000 km.",
      "Bukses parasti nolietojas ap 120 tūkst. km.",
    ].join("\n\n");
    const out = rewriteRiskKmRanges(t, SOURCE);
    expect(out).not.toMatch(/200 000|300 000|40 000|80 000|60 000|120 000|120 tūkst/);
    expect(out).toContain("nodilums, šajā nobraukuma posmā.");
    expect(out).toContain("Šajā nobraukuma posmā N57 dzinēja turbokompresoram pieaug");
    expect(out).toContain("bieži novērojama šajā nobraukuma posmā.");
    expect(out).toContain("Ar nobraukumu 283 685 km");
    expect(out).toContain("ar nobraukumu 194 181 km");
    expect(rewriteRiskKmRanges(out, SOURCE)).toBe(out);
  });

  it("predikāta formu nepārraksta mehāniski - critic ieteikums «bija / būs»", () => {
    const sentence =
      "Tipiskais ķēdes izstiepšanās intervāls ir no 180 000 līdz 260 000 km, un šī automašīna to jau ir pārsniegusi.";
    expect(rewriteRiskKmRanges(sentence, SOURCE)).toBe(sentence);
    expect(findRiskKmRangePhrases(sentence, SOURCE)).toEqual([expect.objectContaining({ rewritable: false })]);
    const findings = criticFieldFindings(
      { id: "technical_risks", label: "Riski", text: `Sadales ķēde\n${sentence}` },
      { evidenceText: SOURCE, intermediary: false },
    );
    const f = findings.find((x) => x.kind === "likums" && x.find === sentence);
    expect(f?.replace).toContain("šajā nobraukuma posmā");
    expect(f?.replace).not.toMatch(/180 000|260 000/);
  });

  it("apaļš skaitlis, kas ir avotu datos (230 000 km), netiek uzskatīts par tipisko joslu", () => {
    expect(findRiskKmRangePhrases("Pie 230 000 km Vācijā auto pārdots.", SOURCE)).toEqual([]);
  });
});

describe("9b) formulējums bez paskaidrojošām iekavām (Nils 17.12)", () => {
  it("kanons, prompts un sarga teksts: «šajā nobraukuma posmā var parādīties», bez «(kurā auto …)» / «(var arī neparādīties)»", async () => {
    const { AI_RISK_NO_KM_RANGE_RULES } = await import("@/lib/provin-style-canon");
    const { KM_RANGE_REPLACEMENT } = await import("@/lib/risk-km-range-guard");
    expect(AI_RISK_NO_KM_RANGE_RULES).toContain("„šajā nobraukuma posmā var parādīties …”");
    expect(AI_RISK_NO_KM_RANGE_RULES).not.toMatch(/kurā auto ir tagad|var arī neparādīties/);
    expect(KM_RANGE_REPLACEMENT).toBe("šajā nobraukuma posmā");
    const out = rewriteRiskKmRanges("Bukses parasti nolietojas ap 120 tūkst. km.");
    expect(out).toBe("Bukses parasti nolietojas šajā nobraukuma posmā.");
    expect(out).not.toMatch(/\(/);
  });
});
