/**
 * Nila satura likumi kā formulas - 2. daļa (22.12.2026): likumi, kam vajag PASŪTĪJUMA DATUS, ne tikai tekstu.
 * (1. daļa - lib/law-text-guards.ts - skatās tikai tekstu.)
 *
 * Princips: aprēķins PIRMS AI (faktu lapa, situācijas karte, tirgus aprēķins) + pārbaude PĒC AI (critic, pēcfiltri)
 * + pārbaude pirms PDF. Detektori ir šeit vienā vietā, lai visi trīs soļi saka to pašu.
 *
 * Tīrs fails (klients + serveris).
 */
import { extractKmLikeNumbers, isDerivedKmDifference } from "@/lib/comment-contradiction-check";
import type { CanonicalFacts } from "@/lib/canonical-facts-sheet";
import { isHypotheticalNegationSentence } from "@/lib/fact-check-context";
import { lawSentencesOf } from "@/lib/law-text-guards";
import { splitIntoSentences } from "@/lib/lv-sentences";
import { odometerCorrectionKms, odometerCorrectionProvisional } from "@/lib/odometer-correction-estimate";
import { OIL_NOT_SKIPPED_NOTE, findLooseNotSkippedSentence, oilNotSkippedNotePresent, oilTextClaimsExceeded } from "@/lib/oil-interval-dealer-notes";
import { trimOemJudgementClauses } from "@/lib/oil-unproven-oem";
import { SAFETY_GATE_TAG } from "@/lib/vin-scan-evidence";
import { checkSummaryShape, summaryParagraphs } from "@/lib/summary-shape";
import { splitRiskSections, wordPrefixSet, prefixes } from "@/lib/tech-risk-text-postprocess";

/** Izmet teikumus, kas atbilst nosacījumam; rindkopu, kurā palika tikai virsraksts, izmet kopā ar to. */
export function dropSentences(text: string, bad: (sentence: string) => boolean): string {
  if (!text) return text;
  return text
    .split(/\n\n+/)
    .map((para) => {
      const lines = para.split("\n");
      const kept = lines.map((line) =>
        splitIntoSentences(line)
          .filter((s) => !bad(s.trim()))
          .join("")
          .trim(),
      );
      if (kept.every((l, i) => l === lines[i]!.trim())) return para;
      if (lines.length > 1 && kept[0] && !kept.slice(1).some(Boolean)) return "";
      return kept.filter(Boolean).join("\n");
    })
    .filter(Boolean)
    .join("\n\n");
}

// -------------------------------------------------------------------------------------------
// 1. Eļļas intervāls: «nav droši zināms» -> nekāda OEM skaitļa; pārsniegts -> vienmēr piebilde
// -------------------------------------------------------------------------------------------

const OIL_UNKNOWN_FACT_RE = /Ražotāja\s+intervāls:\s*nav\s+droši\s+zināms/iu;

/** Eļļas faktu lapa saka «nav droši zināms» (tā pati rinda, ko redz AI). Bez dīlera datiem rindas nav - tad nespriežam. */
export function oilOemUnknownFromFacts(facts: Pick<CanonicalFacts, "dealerRowsLv" | "oilFactsLines">): boolean {
  return Boolean(facts.dealerRowsLv.trim()) && (facts.oilFactsLines ?? []).some((l) => OIL_UNKNOWN_FACT_RE.test(l));
}

const OIL_OR_SERVICE_RE = /eļļ\p{L}*|apkop\p{L}*|servisa\s+interv\p{L}*/iu;
/** Cits mezgls - tā intervāls nav dzinēja eļļas intervāls. */
const OTHER_COMPONENT_RE =
  /(?<!\p{L})(?:kārb|pārnesumkārb|ātrumkārb|dsg|haldex|sadales|reduktor|diferenciāļ|bremž|dzesē|siksn|zobsiksn|ķēd|svec|akumulator|adblue|hidrotransform)\p{L}*|(?<!\p{L})(?:ZF|Aisin|Getrag|Jatco|ATF)(?!\p{L})/iu;
const MANUFACTURER_RE = /(?<!\p{L})(?:ražotāj\p{L}*|rūpnīc\p{L}*|OEM|long\s?life)(?!\p{L})/iu;
const INTERVAL_RE = /interv\p{L}*|(?<!\p{L})ik\s+(?:pēc|pa|\d)|(?<!\p{L})reizi\s+/iu;
const FIGURE = String.raw`(?:\d{1,3}(?:[ \u00a0\u202f.]\d{3})+|\d{4,6}|\d+\s*tūkst\.?)\s*km|\d+\s*(?:mēn|gad)\p{L}*\.?|(?:gad[au]|diviem\s+gadiem|vien[au]\s+gad[au])`;
/** Skaitlis pieder tieši intervālam («intervāls ir 30 000 km», «30 000 km intervāls», «ik pēc 15 000 km»). */
const INTERVAL_FIGURE_RE = new RegExp(
  String.raw`interv\p{L}*[^.!?,;]{0,40}?(?:${FIGURE})|(?:${FIGURE})\s+(?:\p{L}+\s+)?interv|(?<!\p{L})(?:ik|reizi)\s+(?:pēc\s+|pa\s+)?(?:\d+\s*-\s*)?(?:${FIGURE})`,
  "iu",
);
/** «Biežāk par ražotāja intervālu - ik pēc 10 000 km» ir PROVIN ieteikums, ne ražotāja norma. */
const STRICTER_ADVICE_RE = /(?<!\p{L})(?:biežāk|īsāk\p{L}*|ātrāk)(?!\p{L})/iu;

function isOemOilIntervalClaim(s: string): boolean {
  if (!MANUFACTURER_RE.test(s) || !INTERVAL_RE.test(s) || !OIL_OR_SERVICE_RE.test(s) || OTHER_COMPONENT_RE.test(s)) return false;
  // «Ražotāja intervāls nav droši zināms; starp maiņām nobraukti līdz 32 000 km» - godīgs teikums.
  if (/nav\s+(?:droši\s+)?zinām/iu.test(s)) return false;
  if (STRICTER_ADVICE_RE.test(s)) return false;
  return INTERVAL_FIGURE_RE.test(s) || oilTextClaimsExceeded(s);
}

/** Teikumi ar ražotāja eļļas intervālu vai tā pārsniegumu (nepareizi tikai tad, ja intervāls «nav droši zināms»). */
export function findOemOilIntervalClaims(text: string): string[] {
  return lawSentencesOf(text).filter(isOemOilIntervalClaim);
}

/** `keep` - ar roku rakstīts teksts: tā teikumus kods nemaina (par tiem brīdina pārbaude pirms PDF). */
export function stripOemOilIntervalClaims(text: string, keep = ""): string {
  // Teikumā ar gadskaitli ir vēl cits fakts (kad mainīta eļļa) - to neizmet, tikai nogriež vērtējumu «…, kas pārsniedz ražotāja …».
  const claims = findOemOilIntervalClaims(text).filter((c) => !keep.includes(c));
  const trimmed = claims.reduce((t, c) => t.replace(c, () => trimOemJudgementClauses(c)), text);
  return dropSentences(trimmed, (s) => isOemOilIntervalClaim(s) && !/(?:19|20)\d{2}/.test(s) && !keep.includes(s));
}

/** Pārsniegums tieši eļļas / apkopes intervālam («nobraukums pārsniedz 300 000 km» nav šis likums). */
function isOilExceededClaim(s: string): boolean {
  return OIL_OR_SERVICE_RE.test(s) && !OTHER_COMPONENT_RE.test(s) && INTERVAL_RE.test(s) && oilTextClaimsExceeded(s);
}

export function findOilExceededClaims(text: string): string[] {
  return lawSentencesOf(text).filter(isOilExceededClaim);
}

/** Piebilde jau pateikta - kanoniskā vai īsā forma («…, bet tas nenozīmē, ka maiņa nav veikta»). */
export function oilNotSkippedSaid(text: string): boolean {
  return (
    oilNotSkippedNotePresent(text) ||
    findLooseNotSkippedSentence(text) != null ||
    /nenozīmē,?\s+ka\s+(?:\p{L}+\s+){0,3}?(?:maiņa|apkope)\s+(?:nav|netika)\s+veikt/iu.test(text)
  );
}

/** Pēc AI: aiz pēdējā pārsnieguma teikuma kanoniskā piebilde, ja tās tekstā nav (vienreiz). */
export function ensureOilNotSkippedNote(text: string, keep = ""): string {
  if (!text || oilNotSkippedSaid(text)) return text;
  const claims = findOilExceededClaims(text);
  const last = claims[claims.length - 1];
  if (!last || keep.includes(last)) return text;
  const at = text.lastIndexOf(last) + last.length;
  return `${text.slice(0, at)} ${OIL_NOT_SKIPPED_NOTE.lv}${text.slice(at)}`;
}

// -------------------------------------------------------------------------------------------
// 3. Odometra korekcijas km tekstā = faktu lapas km
// -------------------------------------------------------------------------------------------

export type OdometerLawFacts = Pick<
  CanonicalFacts,
  "odometerCorrection" | "rollbacks" | "odometerLowReadings" | "mileageKms" | "mileageReadings" | "latestKm" | "listingMileage" | "entryTypos" | "smallOdometerDrops"
>;

/** «korekcija», «attīts», «manipulācija», «faktiskais nobraukums». Datņu / datu korekcija (bez km) netraucē - vajag km skaitli. */
const CORRECTION_TOPIC_RE = /korekcij\p{L}*|manipulācij\p{L}*|(?<!\p{L})attīt\p{L}*|faktisk\p{L}*\s+nobraukum\p{L}*|nobraukum\p{L}*\s+faktisk\p{L}*/iu;
const KM_VALUE_RE = /(?<![\d.,])(\d{1,3}(?:[ \u00a0\u202f.]\d{3})+|\d{4,7})\s*km(?!\s*(?:gadā|mēnesī|\/))/giu;
/** Koda teksti noapaļo līdz 1 000 km («~14 000 km»). */
const CORRECTION_TOLERANCE_KM = 500;
/** «ap / aptuveni / ~ / gandrīz / vairāk nekā 210 000 km» - rupjāka pielaide. */
const APPROX_BEFORE_RE = /(?:~|≈|(?<!\p{L})(?:ap|aptuveni|apmēram|gandrīz|virs|vismaz|līdz|vairāk\s+(?:nekā|par)))\s*$/iu;
const APPROX_SHARE = 0.05;
const RANGE_BEFORE_RE = /(\d{1,3}(?:[ \u00a0\u202f.]\d{3})+|\d{4,7})\s*(?:km\s*)?(?:-|līdz)\s*$/u;

export type OdometerCorrectionMismatch = { sentence: string; km: number };

export function findOdometerCorrectionMismatches(text: string, facts: OdometerLawFacts): OdometerCorrectionMismatch[] {
  const readings = facts.mileageReadings ?? [];
  const provisional = odometerCorrectionProvisional(facts.odometerCorrection);
  const allowed = [
    ...odometerCorrectionKms(facts.odometerCorrection),
    ...(provisional ? [provisional.totalKm] : []),
    ...facts.rollbacks.flatMap((r) => [r.fromKm, r.toKm, r.minDropKm]),
    ...(facts.odometerLowReadings ?? []).flatMap((l) => [l.km, l.prevKm, Math.abs(l.prevKm - l.km)]),
    ...(facts.mileageKms ?? []),
    ...readings.map((r) => r.km),
    ...(facts.latestKm != null ? [facts.latestKm] : []),
    ...(facts.listingMileage ? [facts.listingMileage.km] : []),
  ];
  // Bez neviena rādījuma nav ar ko salīdzināt.
  if (allowed.length === 0) return [];
  const out: OdometerCorrectionMismatch[] = [];
  for (const sentence of lawSentencesOf(text)) {
    if (!CORRECTION_TOPIC_RE.test(sentence)) continue;
    for (const m of sentence.matchAll(KM_VALUE_RE)) {
      const km = extractKmLikeNumbers(m[1]!)[0];
      if (km == null) continue;
      const before = sentence.slice(0, m.index);
      const tolerance = APPROX_BEFORE_RE.test(before) ? Math.max(CORRECTION_TOLERANCE_KM, km * APPROX_SHARE) : CORRECTION_TOLERANCE_KM;
      if (allowed.some((a) => Math.abs(a - km) <= tolerance)) continue;
      // Diapazons ir pareizs, ja faktu lapas skaitlis ir tajā iekšā.
      const low = extractKmLikeNumbers(RANGE_BEFORE_RE.exec(before)?.[1] ?? "")[0];
      if (low != null && allowed.some((a) => a >= low && a <= km)) continue;
      // Posms starp diviem rādījumiem («pēc korekcijas nobraukti 21 000 km») ir aprēķins no tiem pašiem faktiem.
      if (isDerivedKmDifference(km, sentence, readings, facts.latestKm)) continue;
      out.push({ sentence, km });
      break;
    }
  }
  return out;
}

/** 23.12 (Nils A): kods redz izlaistu ciparu, bet teksts to sauc par korekciju / manipulāciju. */
export function findEntryTypoCalledDrop(text: string, facts: Pick<OdometerLawFacts, "entryTypos">): string[] {
  const typos = facts.entryTypos ?? [];
  if (typos.length === 0) return [];
  return lawSentencesOf(text).filter(
    (s) =>
      /korekcij|manipulāc|samazinājum|attīt/iu.test(s) &&
      !/(?<!\p{L})(?:nav|nenorāda|neliecina)(?!\p{L})/iu.test(s) &&
      extractKmLikeNumbers(s).some((n) => typos.some((e) => e.km === n)),
  );
}

/** Kopsavilkumā: korekcija pierādīta, bet faktiskā nobraukuma skaitļa nav (pielaide 5 %). */
export function summaryMissesActualKm(summary: string, facts: Pick<OdometerLawFacts, "odometerCorrection">): boolean {
  const actual = facts.odometerCorrection?.estimatedActualKm;
  if (!actual || !summary.trim()) return false;
  return !extractKmLikeNumbers(summary).some((n) => Math.abs(n - actual) <= actual * APPROX_SHARE);
}

const ORPHAN_DROP_RE = /^(?:Tas|Tā)\s+(?:ir|var\s+būt)\s[^.!?]*(?:samazinājum|korekcij)/iu;

/** «Tas ir nobraukuma samazinājums …» aiz teikuma, kurā nav neviena rādījuma - nav skaidrs, kas ir «tas». */
export function findOrphanOdometerSentence(text: string): string | null {
  for (const para of text.split(/\n\s*\n/)) {
    const ss = lawSentencesOf(para);
    for (let i = 0; i < ss.length; i++) {
      if (ORPHAN_DROP_RE.test(ss[i]!) && !/\d\s*km|rādījum|nobraukum/iu.test(ss[i - 1] ?? "")) return ss[i]!;
    }
  }
  return null;
}

export function odometerCorrectionHint(facts: Pick<OdometerLawFacts, "odometerCorrection" | "rollbacks">): string {
  const n = (x: number) => String(Math.round(x)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  const c = facts.odometerCorrection;
  if (c) {
    const est = c.estimate.estimatedKm > 0 ? `, aprēķinātā ~${n(c.estimate.estimatedKm)} km` : "";
    return `faktu lapā: pierādāmā ${n(c.provableKm)} km${est}, aplēstais faktiskais ${n(c.estimatedActualKm)} km`;
  }
  if (facts.rollbacks.length) return `faktu lapā: kritums ${facts.rollbacks.map((r) => `${n(r.minDropKm)} km`).join(", ")}, korekcijas aprēķina nav`;
  return "faktu lapā odometra korekcijas nav";
}

// -------------------------------------------------------------------------------------------
// 5. «Nav zādzības / norakstīšanas / atsaukumu» bez pārbaudes datiem
// -------------------------------------------------------------------------------------------

export type NegativeCheckTopic = { id: string; label: string; claim: RegExp; evidence: RegExp };

export const NEGATIVE_CHECK_TOPICS: readonly NegativeCheckTopic[] = [
  {
    id: "theft",
    label: "zādzība",
    claim: /zādzīb\p{L}*|(?<!\p{L})(?:zagt|nozagt)\p{L}*/iu,
    evidence: /zādzīb|(?<!\p{L})(?:zagt|nozagt)|theft|stolen|gestohlen|varastet|vargus|meklēšan|stulet|stöld|(?<!\p{L})wok(?!\p{L})/iu,
  },
  {
    id: "write_off",
    label: "norakstīšana",
    claim: /norakstīt\p{L}*|norakstīšan\p{L}*|bojāej\p{L}*|total\s*loss|pilnīg\p{L}*\s+zaudējum\p{L}*/iu,
    evidence: /norakst|total\s*loss|salvage|write.?off|junk|totalschaden|bojāej|pilnīg\p{L}*\s+zaudējum/iu,
  },
  {
    id: "recall",
    label: "atsaukumi",
    claim: /atsaukum\p{L}*/iu,
    evidence: /atsaukum|recall|rückruf|campagne|kampaņ|kampagne|terugroep|safety\s*gate|rapex/iu,
  },
];
/** «atsaukumi netika konstatēti», «nav reģistrēta zādzība», «bez norakstīšanas». */
const NEGATION_RE = /(?<!\p{L})(?:nav|netika|netiek|neuzrāda|neuzrādīj\p{L}*|bez|neviens|neviena|nekād\p{L}*)(?!\p{L})/iu;
/** Teikums godīgi pasaka, ka PĀRBAUDES / DATU nav, vai iesaka pārbaudīt - tas nav apgalvojums, ka notikuma nav. */
const NOT_CHECKED_RE =
  /nav\s+(?:\p{L}+\s+){0,2}?(?:pārbaudīt\p{L}*|pieejam\p{L}*|zinām\p{L}*|dat[ui]|informācij\p{L}*)|(?:dat[ui]|informācij\p{L}*|pārbaud\p{L}*)\s+(?:\p{L}+\s+){0,4}?nav(?!\p{L})|jāpārbauda|(?:ieteicams|iesakām|vērts)\s+(?:\p{L}+\s+){0,3}?pārbaudīt|nevar\p{L}*/iu;

export type UncheckedNegativeClaim = { topic: NegativeCheckTopic; sentence: string };

/** `evidence` - avotu dati + VIN SCAN (bez AI komentāriem). `null` - avotu teksts nav zināms, nespriežam. */
export function findUncheckedNegativeClaims(text: string, evidence: string | null | undefined): UncheckedNegativeClaim[] {
  if (!text || evidence == null) return [];
  // Faktu lapas rinda «… kodi datos: nav fiksētu kodu» pati satur «Atsaukumi» - tā nav pārbaude.
  const ev = evidence
    .split("\n")
    .filter((line) => !/Atsaukumi \/ kampaņu kodi datos: nav fiksētu kodu/u.test(line) && !line.includes(SAFETY_GATE_TAG))
    .join("\n");
  const out: UncheckedNegativeClaim[] = [];
  for (const sentence of lawSentencesOf(text)) {
    if (!NEGATION_RE.test(sentence) || NOT_CHECKED_RE.test(sentence) || isHypotheticalNegationSentence(sentence)) continue;
    for (const topic of NEGATIVE_CHECK_TOPICS) {
      if (!topic.claim.test(sentence) || topic.evidence.test(ev)) continue;
      // «Šim modelim brīdinājumu / atsaukumu nav» - modeļa līmeņa apgalvojums, ne par šo VIN.
      if (topic.id === "recall" && /model[iļ]\p{L}*/iu.test(sentence)) continue;
      // Noliegumam jābūt tajā pašā teikuma daļā, kur tēma («Norakstīts 2019. gadā, bet ķīlas nav» - nē).
      const clause = sentence.split(/[;:]|,\s+(?:bet|taču|tomēr|savukārt|kas|kurš|kura)\s/iu).find((c) => topic.claim.test(c)) ?? "";
      if (NEGATION_RE.test(clause)) out.push({ topic, sentence });
    }
  }
  return out;
}

// -------------------------------------------------------------------------------------------
// 6. Privātam kopsavilkumā nav risku rindkopas, kaut risku lauks ir aizpildīts
// -------------------------------------------------------------------------------------------

const RISK_WORD_RE =
  /(?<!\p{L})(?:risk|kait|nolietoj|nodil|tipisk|raksturīg|vājā|noplūd|izstiep)\p{L}*|nomaiņ\p{L}*\s+(?:ir\s+)?ieteicam|(?:dzinēj|kārb|turb|siksn|ķēd|piekar|DPF|EGR|akumulator|baterij)\p{L}*[^.!?\n]{0,80}?(?:jāpārbaud|pārbaudīt|uzmanīb|apkop)/iu;

/**
 * Trauksme tikai, ja kopsavilkumā (pēc secinājuma teikuma) nav NE riska vārda, NE neviena risku sadaļas virsraksta
 * tēmas. Citādi formulēta riska rindkopa nav kļūda.
 */
export function summaryMissesRiskParagraph(summary: string, riskPlain: string): boolean {
  if (riskPlain.trim().length < 60) return false;
  if (!checkSummaryShape(summary, { variant: "PRIVĀTS", expectRiskParagraph: true }).includes("private_missing_risk_paragraph")) return false;
  const body = summaryParagraphs(summary).slice(1).join("\n");
  if (RISK_WORD_RE.test(body)) return false;
  const words = wordPrefixSet(body);
  return !splitRiskSections(riskPlain).some((s) => s.heading && prefixes(s.heading).some((p) => words.has(p)));
}
