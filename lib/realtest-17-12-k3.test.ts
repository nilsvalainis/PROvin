/**
 * Reālā FlashMax testa 2. kārta 17.12.2026 (prod 22ad4d1c): atlikušie trūkumi -> deterministiski labojumi.
 * Teksti no prod ✨ izvades (bez personas datiem).
 */
import { describe, expect, it } from "vitest";
import type {
  TechnicalRiskCodeKnownIssue,
  TechnicalRiskMapItem,
} from "@/lib/admin-ai-technical-risk-map-types";
import {
  ensureDealerEvidenceMentioned,
  isStrongKnownIssue,
  stripUngroundedRiskSections,
} from "@/lib/tech-risk-grounding";
import { splitRiskSections } from "@/lib/tech-risk-text-postprocess";
import { detectDealerComponents } from "@/lib/admin-ai-dealer-facts";
import {
  EMPTY_REPORT_CLOSING_SIGNALS,
  reportClosingSentence,
  reportClosingSignalsFromFacts,
} from "@/lib/report-closing-sentence";
import {
  enforceCanonicalRateSentence,
  postprocessSummaryText,
  softenCategoricalMaintenance,
  stripEmptyEvaluationPhrases,
} from "@/lib/summary-postprocess";
import { buildMileageRateSegments, formatRateSummarySentenceLv } from "@/lib/mileage-rate-segments";
import { COUNTRY_NEXT_STEP_TABLE } from "@/lib/report-next-step-by-country";
import { normalizeMileageStagePhrase, rewriteRiskKmRanges } from "@/lib/risk-km-range-guard";
import {
  canonicalizeTimingDriveSentences,
  lookupTimingDrive,
  timingDriveCanonicalSentence,
} from "@/lib/unit-facts/timing-drive";

const ki = (
  component_lv: string,
  verification: TechnicalRiskCodeKnownIssue["verification"],
  confidence: TechnicalRiskCodeKnownIssue["confidence"],
  type: "kb" | "specialist" | "forum" | "recall",
): TechnicalRiskCodeKnownIssue => ({
  code: "X",
  component_lv,
  issue: component_lv,
  typical_km_range: null,
  confidence,
  sources: [{ type, ref: "r", accessed: "2026-12-17" }],
  verification,
});

const risk = (component: string, already_done_evidence: string | null = null): TechnicalRiskMapItem => ({
  component,
  failure_mode: "",
  typical_km_range: null,
  this_car_position: "nezināms",
  already_done_evidence,
  probability: "medium",
  impact: "medium",
  priority: 1,
  applies_to_this_car: true,
  confidence: "medium",
  sources: [],
  cost_band_eur: null,
  inspection_hint: "",
});

// 2. kārtas kartes (kods: CGGA / N57D30O1 / M9R630)
const GOLF_KI = [
  ki("sadales zobsiksna", "confirmed", "high", "specialist"),
  ki("droseļvārsta mezgls", "confirmed", "high", "forum"),
  ki("aizdedzes spoles", "confirmed", "high", "specialist"),
  ki("hidrauliskie vārstu bīdītāji", "confirmed", "medium", "specialist"),
  ki("kārbas ieejas vārpstas gultnis", "rejected", "medium", "specialist"),
];
const BMW_KI = [
  ki("klaņu/kloķvārpstas šāles", "confirmed", "high", "kb"),
  ki("sadales ķēde", "confirmed", "high", "kb"),
  ki("EGR dzesētājs un ieplūdes kolektors", "confirmed", "high", "recall"),
  ki("eļļas filtra korpuss un siltummainis", "rejected", "high", "kb"),
];
const BMW_RISKS = [
  risk("sadales ķēde"),
  risk("EGR dzesētājs (atsaukuma kampaņa)", "D46 25.06.2020 194 181 km: EGR dzesētājs"),
  risk("turbokompresors", "D29 26.01.2018, 128 666 km: Turbokompresora maiņa"),
  risk("panorāmas lūkas drenāža"),
];
const VIV_KI = [
  ki("degvielas sprauslas", "confirmed", "high", "specialist"),
  ki("sadales ķēde", "confirmed", "high", "specialist"),
  ki("ātrumkārbas gultņi", "rejected", "high", "specialist"),
  ki("EGR vārsts un dzesētājs", "confirmed", "high", "specialist"),
];
const VIV_RISKS = [risk("pārnesumu pārslēgšanas troses", "D9 07.02.2018 135 315 km: Pārnesumu pārslēgšanas trošu maiņa"), risk("divmasu spararats un sajūgs")];

const GOLF_RISK_K2 = `Sadales zobsiksna
CGGA dzinējam ir divas zobsiksnas (galvenā un starpvārpstu). Automašīnas vecuma dēļ gumijas materiāls un spriegotājrullīši ir pakļauti dabiskai novecošanai.

Droseļvārsts un EGR sistēma
Šim dzinējam kartera ventilācijas tvaiki un nosēdumi laika gaitā var izraisīt droseļvārsta mezgla un EGR kanālu aizsērēšanu.

Aizdedzes sistēma un vārstu mehānisms
Individuālo aizdedzes spoļu korpusi un tinumi laika gaitā noveco, un mitrākos apstākļos tas var radīt aizdedzes caursiti. Tāpat šim dzinēja modelim ilgstošas stāvēšanas un retu eļļas maiņu gadījumā aukstā starta laikā iespējama hidraulisko vārstu bīdītāju klaudzēšana.

Dzesēšanas sistēma
Dzesēšanas šķidruma sūkņa blīvējums un plastmasas termostata korpuss var zaudēt hermētiskumu.

Bojājumu tehniskās sekas
Vēsturiskie negadījumi ar bojājumiem priekšējā bampera zonā var būt atstājuši slēptus fiksatoru defektus.

Ražotāja atsaukumi
KBA, NHTSA un EU Safety Gate datubāzēs kampaņas nav atrastas.`;

const BMW_RISK_K2 = `Sadales ķēde
N57D30O1 sadales ķēde atrodas dzinēja aizmugurē, kārbas pusē.

Klaņu un kloķvārpstas šāles
N57D30O1 dzinējam raksturīga kaite ir paātrināts klaņa gultņu nodilums.

EGR dzesētājs un ieplūdes kolektors
Pēc dīlera datiem EGR dzesētājs nomainīts 2020. gada 25. jūnijā ar nobraukumu 194 181 km.

Turbokompresors
Ar pašreizējo nobraukumu pastāv turbokompresora rotora ass brīvkustības risks.

Panorāmas lūkas drenāža
F11 virsbūvei raksturīga panorāmas lūkas drenāžas kanālu aizsērēšana ar netīrumiem.

Ražotāja atsaukumi
Oficiālā dīlera datos kampaņa atzīmēta kā izpildīta.`;

const VIV_RISK_K2 = `Degvielas sprauslas
M9R dzinējam raksturīga problēma ir ūdens notece uz dzinēja galvu, kas izraisa sprauslu koroziju.

Sadales ķēde
Saskaņā ar tehniskajiem datiem dzinējam ir sadales ķēde. Šajā nobraukumā iespējama ķēdes izstiepšanās un hidrauliskā spriegotāja nolietojums.

Kvēpu filtrs un EGR vārsts
Izplūdes gāzu recirkulācijas (EGR) vārsta aizsērēšana ar kvēpiem šim dzinējam ir bieži sastopama.

Pārnesumu pārslēgšanas troses
Pēc dīlera datiem pārnesumu pārslēgšanas trošu maiņa jau ir veikta 07.02.2018 ar nobraukumu 135 315 km.

Turbokompresors
Šajā nobraukuma posmā iespējams turbīnas vārpstas gultņu nodilums.

Divmasu spararats un sajūgs
Šajā nobraukumā iespējams amortizējošo atsperu nolietojums un sajūga diska nodilums.

Ražotāja atsaukumi
KBA, NHTSA un EU Safety Gate datubāzēs atsaukumu kampaņas nav atrastas.`;

const headings = (t: string) => splitRiskSections(t).map((s) => s.heading);

describe("1) katrai riska sadaļai pamatojums: spēcīga koda kaite / sadales tabula / dīlera ieraksts", () => {
  it("spēcīga kaite = apstiprināta, high, ne tikai forums", () => {
    expect(isStrongKnownIssue(GOLF_KI[0]!, true)).toBe(true);
    expect(isStrongKnownIssue(GOLF_KI[1]!, true)).toBe(false); // droseļvārsts - tikai forums
    expect(isStrongKnownIssue(GOLF_KI[3]!, true)).toBe(false); // bīdītāji - medium
  });

  it("Golf: «Droseļvārsts un EGR sistēma» un «Dzesēšanas sistēma» ārā; bīdītāju teikums un virsraksta daļa ārā", () => {
    const out = stripUngroundedRiskSections(GOLF_RISK_K2, { codeKnownIssues: GOLF_KI, timingDrive: "belt" });
    expect(headings(out)).toEqual(["Sadales zobsiksna", "Aizdedzes sistēma", "Bojājumu tehniskās sekas", "Ražotāja atsaukumi"]);
    expect(out).not.toMatch(/EGR|bīdītāj|Dzesēšanas/);
    expect(out).toContain("aizdedzes caursiti");
  });

  it("BMW: «Panorāmas lūkas drenāža» ārā; turbo paliek tikai ar dīlera ierakstu", () => {
    const out = stripUngroundedRiskSections(BMW_RISK_K2, { codeKnownIssues: BMW_KI, risks: BMW_RISKS, timingDrive: "chain" });
    expect(headings(out)).not.toContain("Panorāmas lūkas drenāža");
    expect(headings(out)).toContain("Turbokompresors");
    const noDealer = stripUngroundedRiskSections(BMW_RISK_K2, {
      codeKnownIssues: BMW_KI,
      risks: BMW_RISKS.map((r) => ({ ...r, already_done_evidence: r.component === "turbokompresors" ? null : r.already_done_evidence })),
      timingDrive: "chain",
    });
    expect(headings(noDealer)).not.toContain("Turbokompresors");
  });

  it("Vivaro: «Divmasu spararats un sajūgs» (ģenērisks) ārā; troses (dīlera ieraksts) un EGR (kaite) paliek", () => {
    const out = stripUngroundedRiskSections(VIV_RISK_K2, { codeKnownIssues: VIV_KI, risks: VIV_RISKS, timingDrive: "chain" });
    const h = headings(out);
    expect(h).not.toContain("Divmasu spararats un sajūgs");
    expect(h).toEqual(expect.arrayContaining(["Degvielas sprauslas", "Sadales ķēde", "Kvēpu filtrs un EGR vārsts", "Pārnesumu pārslēgšanas troses"]));
  });

  it("dīlera datos fiksēts mezgls arī ir pamatojums (spararats mainīts dīlerī -> paliek)", () => {
    const out = stripUngroundedRiskSections(VIV_RISK_K2, {
      codeKnownIssues: VIV_KI,
      risks: VIV_RISKS,
      timingDrive: "chain",
      dealerComponents: new Set(["dual_mass_flywheel"]),
    });
    expect(headings(out)).toContain("Divmasu spararats un sajūgs");
  });

  it("bez kartes datiem teksts netiek mainīts", () => {
    expect(stripUngroundedRiskSections(GOLF_RISK_K2, {})).toBe(GOLF_RISK_K2);
  });
});

describe("2) BMW B2B secinājums pasaka, KO dati rāda; «visi apstākļi rūpīgi jāizvērtē» aizliegts", () => {
  const base = {
    odometerAnomaly: false,
    carverticalMileageWarning: false,
    listingBelowRecorded: [],
    registryStatusLines: [],
    totalLoss: false,
    suspectedEntryErrors: [],
    alertBannerTexts: [],
  };
  it("kritums ievešanā ar abiem rādījumiem; citu būtisku trūkumu nav", () => {
    const s = reportClosingSignalsFromFacts({
      ...base,
      rollbacks: [{ fromKm: 230000, toKm: 215078, fromCountry: "Vācija", toCountry: "Latvija" }],
      reportIncidentCount: 0,
      damageEvidence: { total: 0, hasDealerBodyOrGlassWork: false, rows: [] },
    });
    expect(reportClosingSentence("serious", s, "B2B")).toBe(
      "Datos fiksēts nobraukuma samazinājums pēc ievešanas Latvijā (230 000 -> 215 078 km), citu būtisku trūkumu datos nav.",
    );
  });
  it("BMW ar 7 bojājumu ierakstiem - tie nosaukti, nevis «citu nav»", () => {
    const s = reportClosingSignalsFromFacts({
      ...base,
      rollbacks: [{ fromKm: 230000, toKm: 215078, fromCountry: "Vācija", toCountry: "Latvija" }],
      reportIncidentCount: 7,
      damageEvidence: { total: 9, hasDealerBodyOrGlassWork: false, rows: [{ date: "01.2023", amount: "20 000 - 22 500 €" }] },
    });
    const t = reportClosingSentence("serious", s, "B2B");
    expect(t).toBe("Datos fiksēts nobraukuma samazinājums pēc ievešanas Latvijā (230 000 -> 215 078 km); ir arī 7 bojājumu ieraksti.");
    expect(t).not.toMatch(/rūpīgi|visi apstākļi/);
  });
  it("visi «serious» teikumi bez tukšās frāzes; modeļa frāze izmesta", () => {
    expect(reportClosingSentence("serious", { ...EMPTY_REPORT_CLOSING_SIGNALS, totalLoss: true })).toBe(
      "Datos fiksēts pilnīgs zaudējums, citu būtisku trūkumu datos nav.",
    );
    expect(stripEmptyEvaluationPhrases("A.\n\nKritums ir būtisks, tāpēc visi apstākļi rūpīgi jāizvērtē. Cits teikums.")).toBe(
      "A.\n\nKritums ir būtisks. Cits teikums.",
    );
  });
});

const GOLF_READINGS = [
  { date: "01.02.2013", km: 3500 },
  { date: "01.01.2014", km: 7000 },
  { date: "17.03.2026", km: 43143 },
  { date: "27.11.2026", km: 45304 },
];
const GOLF_SUMMARY_K2 = `Izvērtējot pieejamos datus, būtiski šķēršļi automašīnas iegādei netika konstatēti.

Automašīna kopš reģistrācijas 2012. gadā ekspluatēta Beļģijā pie viena īpašnieka. Nobraukuma pieaugums visā periodā ir vienmērīgs un bez odometra kritumiem, saglabājoties ap 3 000-4 000 km gadā. No 2014. līdz 2026. gadam nobraukti 36 143 km ar vidējo tempu ap 3 000 km gadā, kas atbilst mazlietotas pilsētas automašīnas profilam.

Beļģijas perioda nobraukuma rādījumus apliecina Car-Pass dokuments. To var saņemt tikai no iepriekšējā īpašnieka vai pārdevēja, citos veidos šie dati nav iegūstami.

Atskaitē fiksēti trīs negadījumi Beļģijā 2013. un 2014. gadā. Pēc rakstura tie bija nelieli, lokāli priekšpuses un labā stūra bojājumi bez ietekmes uz virsbūves nesošo konstrukciju.

Automašīnas vecuma dēļ galvenā uzmanība jāpievērš dzinēja sadales piedziņai ar divām zobsiksnām un spriegotājiem, jo gumijas detaļas laika gaitā dabiski noveco. Ja nav dokumentu par nesenu maiņu, ieteicama abu siksnu un rullīšu komplekta nomaiņa.`;

describe("3) Golf tempi tikai no faktu lapas, katrs skaitlis vienreiz, «intensitāte visā periodā līdzīga»", () => {
  const rates = buildMileageRateSegments(GOLF_READINGS, { firstRegDate: "20.03.2012" });
  const sentence = formatRateSummarySentenceLv(rates);

  it("kanonisks teikums no buildMileageRateSegments (starpība < 25 % -> līdzīga)", () => {
    expect(sentence).toBe("Līdz 2014. gadam ap 4 000 km gadā, pēc tam ap 3 000 km gadā - intensitāte visā periodā līdzīga.");
  });

  it("modeļa «ap 3 000-4 000 km gadā» un «ar vidējo tempu ap 3 000 km gadā» ārā, kanonisks teikums tajā pašā rindkopā", () => {
    const out = enforceCanonicalRateSentence(GOLF_SUMMARY_K2, sentence);
    const p2 = out.split("\n\n")[1]!;
    expect(p2).toContain("bez odometra kritumiem.");
    expect(p2).toContain("nobraukti 36 143 km, kas atbilst mazlietotas pilsētas automašīnas profilam.");
    expect(p2.endsWith(sentence)).toBe(true);
    expect(out.match(/3 000/g)).toHaveLength(1);
    expect(out).not.toMatch(/3 000-4 000/);
  });

  it("visa pēcapstrāde (29.12: bez griestiem, ≤ 2 500): nosacīta nomaiņa", () => {
    const out = postprocessSummaryText(GOLF_SUMMARY_K2, { variant: "PRIVĀTS", nextStep: COUNTRY_NEXT_STEP_TABLE.BE, rateSentence: sentence });
    expect(out.length).toBeLessThanOrEqual(2500);
    expect(out).toContain("Ja nav dokumentu par nesenu maiņu, abu siksnu un rullīšu komplekta nomaiņa ir ieteicama.");
    expect(postprocessSummaryText(out, { variant: "PRIVĀTS", nextStep: COUNTRY_NEXT_STEP_TABLE.BE, rateSentence: sentence })).toBe(out);
  });

  it("BMW B2B: tempu virkne pa periodiem -> viens teikums pa valstīm", () => {
    const t =
      "A.\n\nAuto bijis Vācijā. Vācijā gada nobraukums sākotnēji bija ap 55 000 km, vēlāk samazinājās līdz ap 27 000 km, bet pirms izvešanas sasniedza ap 29 000 km gadā. Latvijā temps bijis vienmērīgs, ap 21 000 km gadā. Kritums 230 000 -> 215 078 km.";
    const out = enforceCanonicalRateSentence(t, "Vidējais temps: Vācijā ap 30 000 km gadā, Latvijā ap 22 000 km gadā.");
    expect(out).toBe("A.\n\nAuto bijis Vācijā. Kritums 230 000 -> 215 078 km. Vidējais temps: Vācijā ap 30 000 km gadā, Latvijā ap 22 000 km gadā.");
  });
});

describe("4) direktīva «ieteicama … nomaiņa» -> nosacījuma forma", () => {
  it("Golf 2. kārta", () => {
    expect(softenCategoricalMaintenance("A.\n\nJa nav dokumentu par nesenu maiņu, ieteicama abu siksnu un rullīšu komplekta nomaiņa.")).toBe(
      "A.\n\nJa nav dokumentu par nesenu maiņu, abu siksnu un rullīšu komplekta nomaiņa ir ieteicama.",
    );
    expect(softenCategoricalMaintenance("A.\n\nIeteicams veikt zobsiksnas nomaiņu.")).toBe(
      "A.\n\nJa nav dokumentu par maiņu, zobsiksnas nomaiņa ir ieteicama.",
    );
  });
});

describe("5) dīlera ieraksts riska sadaļā kā datu atradums; «TURBO 0W30» eļļa nav turbo darbs", () => {
  it("BMW D29: eļļas nosaukums «TURBO 0W30» nav turbokompresora darbs", () => {
    expect(detectDealerComponents("BMW motoreļļa 1L TURBO 0W30 (99991000000) Eļļas filtrs")).not.toContain("turbo");
    expect(detectDealerComponents("Turbokompresora maiņa")).toContain("turbo");
  });
  it("kartes riskam ir dīlera ieraksts, tekstā nav -> teikums bez D-ID", () => {
    const out = ensureDealerEvidenceMentioned(BMW_RISK_K2, { risks: BMW_RISKS });
    const turbo = splitRiskSections(out).find((s) => s.heading === "Turbokompresors")!;
    expect(turbo.body).toContain("Pēc dīlera datiem 26.01.2018 ar nobraukumu 128 666 km pie šī mezgla jau veikts darbs.");
    expect(out).not.toMatch(/\bD29\b/);
    // EGR jau min dīlera datus - netiek dublēts
    expect(out.match(/194 181/g)).toHaveLength(1);
  });
});

describe("6) viena frāze: «šajā nobraukumā iespējams» -> «šajā nobraukuma posmā var parādīties»", () => {
  it("Vivaro", () => {
    expect(normalizeMileageStagePhrase("Šajā nobraukumā iespējama ķēdes izstiepšanās.")).toBe(
      "Šajā nobraukuma posmā var parādīties ķēdes izstiepšanās.",
    );
    expect(normalizeMileageStagePhrase("Turbo šajā nobraukumā var nolietoties.")).toBe("Turbo šajā nobraukuma posmā var nolietoties.");
    const out = rewriteRiskKmRanges(VIV_RISK_K2);
    expect(out).not.toMatch(/nobraukumā\b/u);
    expect(rewriteRiskKmRanges(out)).toBe(out);
  });
});

describe("7) pārbaudīta sadales piedziņa - tieši «M9R dzinējam ir sadales ķēde»", () => {
  it("Vivaro M9R630", () => {
    const fact = lookupTimingDrive("M9R630");
    expect(timingDriveCanonicalSentence(fact, "M9R630")).toBe("M9R dzinējam ir sadales ķēde.");
    const out = canonicalizeTimingDriveSentences(VIV_RISK_K2, fact, "M9R630");
    expect(out).toContain("Sadales ķēde\nM9R dzinējam ir sadales ķēde. Šajā nobraukumā");
    expect(out).not.toMatch(/Saskaņā ar tehniskajiem datiem/);
  });
  it("CGGA - divas zobsiksnas; N57 - ķēde aizmugurē; nepārbaudītam kodam netiek mainīts", () => {
    expect(timingDriveCanonicalSentence(lookupTimingDrive("CGGA"), "CGGA")).toBe("CGGA dzinējam ir divas zobsiksnas.");
    expect(timingDriveCanonicalSentence(lookupTimingDrive("N57D30O1"), "N57D30O1")).toMatch(/dzinējam ir sadales ķēde dzinēja aizmugurē \(kārbas pusē\)\.$/);
    const t = "Saskaņā ar tehniskajiem datiem dzinējam ir sadales ķēde.";
    expect(canonicalizeTimingDriveSentences(t, null, "XYZ1")).toBe(t);
  });
});
