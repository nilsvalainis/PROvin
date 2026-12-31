/**
 * Kopsavilkuma deterministiskā pēcapstrāde (reālais tests 17.12.2026, main 1b6a50b5; Golf etalons).
 *
 * Prompts to prasa, bet modelis neklausa - tāpēc kodā pēc ģenerēšanas (1. rindkopa = kanonisks secinājums):
 * - bez «pirms lēmuma par (automašīnas) iegādi …»; B2B arī bez «pirms iegādes / pirkuma»;
 * - riska rindkopa nav kategoriska bez datiem («ir beidzies … laiks», «ir jānomaina» -> nosacīti, ieteicami);
 * - NĀKAMAIS SOLIS tikai viens no valstu tabulas: sajaukts teikums -> kanonisks; cita soļa teikums ārā; trūkst - ielikts;
 * - nobraukuma tempi (km gadā) - ja modelis tos izlaida, kods ieliek teikumu no faktu lapas (B2B BMW);
 * - katrs skaitlis vienreiz: atkārtots daudzums palīgteikumā / iekavās ar «ap / aptuveni / vidēji» ārā;
 * - garums (Nils 29.12): privātajam (audits) NAV cieto griestu - mērķis ~1 500-2 000 zīmes, brīdinājums adminam tikai
 *   virs ~2 500 (pirms PDF); izmet tikai burtiski dublētus teikumus. B2B ≤ 900 (cietie 1 200) - ja garāks, ārā teikumi,
 *   kuru visi skaitļi jau minēti.
 *
 * Tīrs fails (bez servera importiem).
 */
import {
  ALL_NEXT_STEP_ENTRIES,
  type CountryNextStepEntry,
} from "@/lib/report-next-step-by-country";
import type { SummaryVariant } from "@/lib/summary-shape";
import { LENGTH_RULES_V2_SUMMARY } from "@/lib/ai-length-rules-v2";
import { insertSummaryAlerts, withoutSummaryAlerts, type SummaryAlert } from "@/lib/summary-alerts";
import { isBackReference, isUnfinishedSentence } from "@/lib/broken-sentences";
import { isCodeProtectedSentence } from "@/lib/code-protected-sentences";
import { enforceOdometerLowReadingText, sentenceMentionsLowReading, type OdometerLowReading } from "@/lib/odometer-isolated-low";
import { odometerActualKmSentenceLv, type OdometerCorrection } from "@/lib/odometer-correction-estimate";
import { enforceSmallOdometerDropText, type SmallOdometerDrop } from "@/lib/odometer-small-drop";
import { enforceIsolatedEntryTypoText, type IsolatedEntryTypo } from "@/lib/odometer-isolated-entry-typo";
import { extractManualKeyFacts } from "@/lib/ai-field-origin";
import { enforceMileageRateAnomalyText, type MileageRateAnomaly } from "@/lib/mileage-rate-anomalies";

/**
 * 29.12 (Nils): audita (privātā) kopsavilkumu kods vairs negriež - «bez mākslīgiem griestiem». Mērķis promptā
 * ~1 500-2 000 zīmes; virs `SUMMARY_WARN_CHARS_PRIVATE` tikai brīdinājums adminam pirms PDF.
 */
export const SUMMARY_TARGET_CHARS_PRIVATE = { min: 1500, max: 2000 } as const;
export const SUMMARY_WARN_CHARS_PRIVATE = LENGTH_RULES_V2_SUMMARY.lintMax;
export const SUMMARY_MAX_CHARS_B2B = 900;
/**
 * 17.12 (5. kārta): B2B cietie griesti (teikumi no beigām). Privātajam (29.12) cieto griestu nav.
 */
export const SUMMARY_HARD_MAX_CHARS = 1200;

/** Maigās saīsināšanas mērķis; `null` - nesaīsina (privātais, 29.12). */
export function summaryMaxChars(variant: SummaryVariant): number | null {
  return variant === "B2B" ? SUMMARY_MAX_CHARS_B2B : null;
}

function paragraphs(text: string): string[] {
  return (text ?? "")
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}

/** Teikumi (punkts + atstarpe + lielais burts / cipars / pēdiņas); «2013. gadā» nesadala. */
export function splitSummarySentences(p: string): string[] {
  return p
    .split(/(?<=[.!?…])\s+(?=[\p{Lu}„"«(])/u)
    .map((x) => x.trim())
    .filter(Boolean);
}

function tidy(s: string): string {
  return s
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\s+([,.;:!?])/g, "$1")
    .replace(/,\s*,/g, ",")
    .replace(/,\s*\./g, ".")
    .replace(/\(\s*\)/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function capitalizeFirst(s: string): string {
  return s.replace(/^(\s*)(\p{Ll})/u, (_, a: string, b: string) => a + b.toUpperCase());
}

/**
 * Rindkopa, kurā rinda beidzas bez punkta un nākamā sākas ar lielo burtu, ir divi teikumi
 * (Golf: «… 2013. un 2014. gadā\nPēc rakstura …») -> «…gadā. Pēc rakstura …».
 */
export function joinBrokenLines(text: string): string {
  return paragraphs(text)
    .map((p) =>
      p
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean)
        .reduce((acc, line) => {
          if (!acc) return line;
          const sep = /[.!?:;…]$/.test(acc) ? " " : /^\p{Lu}/u.test(line) ? ". " : " ";
          return `${acc}${sep}${line}`;
        }, ""),
    )
    .join("\n\n");
}

// -------------------------------------------------------------------------------------------
// Pirkuma ietvars
// -------------------------------------------------------------------------------------------

const PURCHASE_DECISION_RE =
  /,?\s*pirms\s+(?:galīgā\s+)?lēmuma\s+(?:par\s+(?:šīs\s+|šā\s+|šo\s+)?(?:automašīnas\s+|auto\s+|transportlīdzekļa\s+)?(?:iegādi|pirkumu)|pirkt|iegādāties)\s*,?/giu;
const B2B_PURCHASE_RE = /,?\s*pirms\s+(?:šīs\s+|šā\s+)?(?:automašīnas\s+|auto\s+|transportlīdzekļa\s+)?(?:iegādes|pirkuma|pirkšanas)\s*,?/giu;

/** 17.12: «pirms lēmuma par (automašīnas) iegādi» ārā visur; B2B arī «pirms iegādes / pirkuma». */
export function stripPurchaseFraming(text: string, variant: SummaryVariant): string {
  return paragraphs(text)
    .map((p) => {
      let t = p.replace(PURCHASE_DECISION_RE, " ");
      if (variant === "B2B") t = t.replace(B2B_PURCHASE_RE, " ");
      return capitalizeFirst(tidy(t));
    })
    .filter(Boolean)
    .join("\n\n");
}

// -------------------------------------------------------------------------------------------
// Kategorisks apkopes termiņš bez datiem
// -------------------------------------------------------------------------------------------

const EXPIRED_RE =
  /\bir\s+(?:jau\s+)?beidzies\s+(?:(?:tās|tā|tam|tai|tiem|to)\s+)?(?:pieļaujam\p{L}*\s+|ieteicam\p{L}*\s+|ražotāja\s+)?(?:ekspluatācijas\s+|kalpošanas\s+|maiņas\s+|nomaiņas\s+|darba\s+)?(?:laiks|termiņš|intervāls|resurss|mūžs)/giu;
const MUST_REPLACE_RE = /\b(?:ir\s+)?jā(?:no)?main\p{L}*/iu;
/** «ieteicama X nomaiņa» / «ieteicams veikt X nomaiņu» (direktīva pirms nomaiņas vārda). */
const DIRECTIVE_REPLACE_RE = /\bieteicam\p{L}*\s+(?:veikt\s+)?((?:\p{L}+\s+){0,6}?nomaiņ(?:a|u))\b[^.!?]*[.!?]?$/iu;
const CONDITION_PREFIX_RE = /^(Ja\s+nav\s+dokument\p{L}*[^,]*,)/iu;
export const SOFT_REPLACE_SENTENCE = "Ja nav dokumentu par maiņu, nomaiņa ir ieteicama.";

/**
 * 17.12 (Golf): «… ir beidzies pieļaujamais ekspluatācijas laiks» -> «… var būt sasniegts ieteicamais nomaiņas laiks»;
 * teikums ar «ir jānomaina» -> «Ja nav dokumentu par maiņu, nomaiņa ir ieteicama.» (saglabā modeļa nosacījumu).
 */
export function softenCategoricalMaintenance(text: string): string {
  return paragraphs(text)
    .map((p, idx) => {
      if (idx === 0) return p;
      const t = p.replace(EXPIRED_RE, "var būt sasniegts ieteicamais nomaiņas laiks");
      return splitSummarySentences(t)
        .map((s) => {
          const cond = s.match(CONDITION_PREFIX_RE)?.[1];
          // 17.12 (2. kārta, Golf): «ieteicama abu siksnu un rullīšu komplekta nomaiņa» -> «… nomaiņa ir ieteicama».
          const directive = s.match(DIRECTIVE_REPLACE_RE);
          if (directive) {
            const what = directive[1]!.trim().replace(/nomaiņu$/u, "nomaiņa");
            return `${cond ?? "Ja nav dokumentu par maiņu,"} ${what} ir ieteicama.`;
          }
          if (!MUST_REPLACE_RE.test(s)) return s;
          return cond ? `${cond} nomaiņa ir ieteicama.` : SOFT_REPLACE_SENTENCE;
        })
        .filter((s, i, arr) => arr.indexOf(s) === i)
        .join(" ");
    })
    .join("\n\n");
}

// -------------------------------------------------------------------------------------------
// Nākamais solis
// -------------------------------------------------------------------------------------------

/**
 * 17.12 (Golf): tikai viens solis no valstu tabulas. Teikums ar izvēlēto UN citu soli -> kanonisks; teikums tikai
 * ar citu soli -> ārā; izvēlētā soļa tekstā nav -> kanonisks teikums aiz vēstures rindkopas.
 * Bez izvēlētā soļa teksts netiek mainīts (nav ko salīdzināt).
 */
function sameStepOpening(s: string, canon: string): boolean {
  const head = (x: string) => x.toLowerCase().split(/\s+/).slice(0, 5).join(" ");
  const flat = (x: string) => x.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
  // Kanona sākums, sadalīts vairākos teikumos (Golf: «… Car-Pass dokuments. To var saņemt …») - atstāj.
  if (flat(canon).startsWith(flat(s))) return false;
  return s.trim() !== canon.trim() && head(s) === head(canon);
}

export function enforceSingleNextStep(text: string, step: CountryNextStepEntry | null | undefined): string {
  if (!step) return text;
  const others = ALL_NEXT_STEP_ENTRIES.filter((e) => e.iso !== step.iso);
  let found = false;
  const paras = paragraphs(text).map((p, idx) => {
    if (idx === 0) return p;
    return splitSummarySentences(p)
      .map((s) => {
        const mine = step.keyRe.test(s);
        const other = others.some((o) => o.keyRe.test(s));
        if (mine && other) {
          found = true;
          return step.sentenceLv;
        }
        if (other) return "";
        if (mine) {
          found = true;
          // 17.12 (Nila etalons): tā paša soļa vecā / garākā forma («… - centrāla reģistra Vācijā nav …») -> kanonisks.
          if (sameStepOpening(s, step.sentenceLv)) return step.sentenceLv;
        }
        return s;
      })
      .filter(Boolean)
      .join(" ");
  });
  const kept = paras.filter(Boolean);
  if (!found) kept.splice(Math.min(2, kept.length), 0, step.sentenceLv);
  return kept.join("\n\n");
}

// -------------------------------------------------------------------------------------------
// Nobraukuma tempi
// -------------------------------------------------------------------------------------------

const RATE_IN_TEXT_RE = /km\s+(?:gadā|\/\s*g(?:ad)?\.?)/iu;
const RATE_NUM = String.raw`\d{1,3}(?:[   ]\d{3})*`;
/** Tempa frāze kā palīgdaļa: «, saglabājoties ap 3 000-4 000 km gadā», « ar vidējo tempu ap 3 000 km gadā». */
const RATE_PHRASE_RE = new RegExp(
  String.raw`(?:,\s*|\s+)(?:saglabājoties|ar\s+(?:vidējo\s+)?(?:tempu|intensitāti)|vidēji|jeb|t\.\s*i\.)\s+(?:ap\s+|aptuveni\s+|vidēji\s+)?${RATE_NUM}(?:\s*[-–]\s*${RATE_NUM})?\s*km\s+gadā`,
  "giu",
);
const RATE_SENTENCE_SUBJECT_RE = /gada\s+nobraukum|\btemps\b|\bintensitāt/iu;

/**
 * 17.12 (2. kārta): tempi TIKAI no faktu lapas. Modeļa tempu frāzes («ap 3 000-4 000 km gadā», «ar vidējo tempu ap
 * 3 000 km gadā») un tempu teikumi ārā; kanonisks teikums (`formatRateSummarySentenceLv`) tās rindkopas beigās,
 * kur tie bija (citādi 2. rindkopā). Bez kanoniskā teikuma teksts netiek mainīts.
 */
export function enforceCanonicalRateSentence(text: string, rateSentence: string): string {
  if (!rateSentence.trim()) return text;
  const paras = paragraphs(text);
  let target = -1;
  const out = paras.map((p, idx) => {
    if (idx === 0) return p;
    const kept = splitSummarySentences(p)
      .map((s) => {
        if (s === rateSentence || isCodeProtectedSentence(s)) return s;
        const rateHits = (s.match(/km\s+gadā/giu) ?? []).length;
        if (rateHits === 0) return s;
        if (target < 0) target = idx;
        if (rateHits >= 2 || (RATE_SENTENCE_SUBJECT_RE.test(s) && !/\d{1,3}(?:[  ]\d{3})+\s*km(?!\s+gadā)/u.test(s))) return "";
        const stripped = s.replace(RATE_PHRASE_RE, "").replace(/\s+([,.])/g, "$1");
        if (RATE_IN_TEXT_RE.test(stripped)) return "";
        // «Vēlāk tas samazinājās līdz vidēji 27 000 km gadā» -> bez frāzes paliktu «… samazinājās līdz.».
        if (isUnfinishedSentence(stripped)) return quantities(stripped).length > 0 ? s : "";
        return stripped;
      })
      .filter(Boolean);
    return kept.join(" ");
  });
  if (out.some((p) => p.includes(rateSentence))) return out.filter(Boolean).join("\n\n");
  const at = target >= 1 ? target : Math.min(1, out.length - 1);
  if (at < 1) return [...out, rateSentence].filter(Boolean).join("\n\n");
  out[at] = `${out[at]} ${rateSentence}`.trim();
  return out.filter(Boolean).join("\n\n");
}

/** 17.12 (BMW B2B): ja tekstā nav «km gadā», kods ieliek tempu teikumu no faktu lapas 2. rindkopas beigās. */
export function ensureMileageRateSentence(text: string, rateSentence: string): string {
  if (!rateSentence.trim() || RATE_IN_TEXT_RE.test(text)) return text;
  const paras = paragraphs(text);
  if (paras.length < 2) return [...paras, rateSentence].join("\n\n");
  paras[1] = `${paras[1]} ${rateSentence}`.trim();
  return paras.join("\n\n");
}

// -------------------------------------------------------------------------------------------
// Tukšas frāzes
// -------------------------------------------------------------------------------------------

const EMPTY_EVAL_CLAUSE_RE = /,?\s*(?:tāpēc|tādēļ|līdz\s+ar\s+to)\s+(?:visi\s+apstākļi\s+)?(?:ir\s+)?rūpīgi\s+jāizvērtē[^.!?]*/giu;
const EMPTY_EVAL_SENTENCE_RE = /visi\s+apstākļi|rūpīgi\s+jāizvērtē/iu;

/** 17.12 (2. kārta): «tāpēc visi apstākļi rūpīgi jāizvērtē» ārā - secinājums pasaka, KO dati rāda. */
export function stripEmptyEvaluationPhrases(text: string): string {
  return paragraphs(text)
    .map((p) =>
      splitSummarySentences(p.replace(EMPTY_EVAL_CLAUSE_RE, ""))
        .filter((s) => !EMPTY_EVAL_SENTENCE_RE.test(s))
        .join(" ")
        .replace(/\s+([,.])/g, "$1"),
    )
    .filter(Boolean)
    .join("\n\n");
}

// -------------------------------------------------------------------------------------------
// Katrs skaitlis vienreiz
// -------------------------------------------------------------------------------------------

/** Daudzumi (≥ 1 000 ar tūkstošu atstarpi vai ≥ 5 cipari). Gadi (2014) un datumi nav daudzumi. */
const QTY_RE = /\b\d{1,3}(?:[   ]\d{3})+\b|\b\d{5,}\b/gu;

function quantities(s: string): string[] {
  return [...s.matchAll(QTY_RE)].map((m) => m[0].replace(/[\s  ]/g, ""));
}

const APPROX_CLAUSE_RE = /^(?:ap|aptuveni|vidēji|t\.\s*i\.|kas\s+(?:ir|atbilst|nozīmē|veido))\b/iu;

/**
 * 17.12 (Golf: «vidēji ap 3 000 km gadā» un «aptuveni 3 000 km gadā»): ja daudzums atkārtojas, palīgteikums
 * (ne teikuma pirmais) vai iekavas, kurās ir TIKAI jau minēti daudzumi, tiek izmests - priekšroka īsākajam /
 * «ap / aptuveni / vidēji» formai. Teikuma galvenā doma paliek.
 */
export function dedupeRepeatedQuantities(text: string): string {
  const paras = paragraphs(text).map((p) => splitSummarySentences(p));
  const all = paras.flat();
  const count = new Map<string, number>();
  for (const s of all) for (const q of quantities(s)) count.set(q, (count.get(q) ?? 0) + 1);
  const repeated = new Set([...count].filter(([, n]) => n > 1).map(([q]) => q));
  if (repeated.size === 0) return text;

  // 1) Iekavas «(45 304 km)», ja tas pats daudzums ir arī citur.
  const removedOnce = new Set<string>();
  // 1. rindkopa (kanonisks secinājums) netiek aiztikta - atkārtojums tiek izmests vēlāk tekstā.
  const out = paras.map((sentences, pi) =>
    sentences.map((s) =>
      pi === 0 ? s : s.replace(/\s*\(([^()]*)\)/gu, (m, inner: string) => {
        const qs = quantities(inner);
        if (qs.length === 0 || !qs.every((q) => repeated.has(q) && !removedOnce.has(q))) return m;
        qs.forEach((q) => removedOnce.add(q));
        return "";
      }),
    ),
  );
  for (const q of removedOnce) repeated.delete(q);

  // 2) Palīgteikumi: kandidāti katram atkārtotajam daudzumam.
  for (const q of repeated) {
    const candidates: Array<{ pi: number; si: number; clause: string; score: number }> = [];
    out.forEach((sentences, pi) =>
      sentences.forEach((s, si) => {
        // Kanoniskā (koda) teikuma daļu nedrīkst izgriezt - no trim tempu periodiem paliktu divi.
        if (pi === 0 || isCodeProtectedSentence(s)) return;
        const clauses = s.split(/,\s+/u);
        clauses.forEach((c, ci) => {
          if (ci === 0) return;
          const qs = quantities(c);
          if (!qs.includes(q) || !qs.every((x) => count.get(x)! > 1)) return;
          if (c.length > 120) return;
          const score = (APPROX_CLAUSE_RE.test(c.trim()) ? 0 : 1000) + c.length;
          candidates.push({ pi, si, clause: c, score });
        });
      }),
    );
    const occurrences = out.flat().filter((s) => quantities(s).includes(q)).length;
    if (occurrences < 2 || candidates.length === 0) continue;
    candidates.sort((a, b) => a.score - b.score);
    const c = candidates[0]!;
    const s = out[c.pi]![c.si]!;
    const next = tidy(s.replace(`, ${c.clause}`, "").replace(/,\s*([.!?])$/u, "$1"));
    out[c.pi]![c.si] = /[.!?…]$/.test(next) ? next : `${next}.`;
    for (const x of quantities(c.clause)) count.set(x, (count.get(x) ?? 1) - 1);
  }
  return out.map((ss) => ss.join(" ")).join("\n\n");
}

// -------------------------------------------------------------------------------------------
// Faktiskais nobraukums (23.12, BMW 530d)
// -------------------------------------------------------------------------------------------

const ODOMETER_DROP_WORD_RE = /zemāk|mazāk|samazin|kritum|korekcij|manipul|attīt/iu;
const ACTUAL_KM_RE = /faktisk\p{L}*\s+nobraukum|reāl\p{L}*\s+nobraukum|nobraukum\p{L}*\s+faktisk/iu;
const ODOMETER_ORPHAN_RE =
  /^(?:Tas|Tā|Šis|Šāds|Šī|Vienlaikus|Iespējama)\s[^.!?]*(?:samazinājum|korekcij|manipulācij|kritum|ievades\s+kļūd)|^Lai\s+(?:šis\s+)?rādījums\s+būtu\s+īsts|^Ja,\s+ievadot\s+rādījumu|^Diagnostikā\s+ieteicams\s+salīdzināt\s+nobraukumu/iu;
const ODOMETER_DOCS_RE = /^Ieteicams\s+pieprasīt\s+(?:servisa|apkop)[^.!?]*(?:periodu|vadības\s+blok)/iu;

/**
 * Pierādītai korekcijai kopsavilkumā pietiek ar secinājumu (abi rādījumi 1. rindkopā) un VIENU skaitli - faktisko
 * nobraukumu. Pilnais odometra teksts ar versijām un dokumentu ieteikumu ir nobraukuma laukā; agrāk tas tika iekopēts
 * arī šeit, garuma griesti nogrieza tā sākumu, un palika «Tas ir nobraukuma samazinājums …» bez priekšmeta.
 */
export function enforceActualKmSummary(
  text: string,
  lows: readonly OdometerLowReading[],
  correction: OdometerCorrection,
  listingKm: number | null | undefined,
): string {
  const canon = odometerActualKmSentenceLv(correction, listingKm);
  const paras = paragraphs(text).map((p, idx) =>
    idx === 0
      ? p
      : splitSummarySentences(p)
          // Kanona teikums sākas ar datumu - parastais dalītājs to atstāj kopā ar iepriekšējo (īpašnieku) teikumu.
          .flatMap((s) => s.split(/(?<=[.!?])\s+(?=\d{2}\.\d{2}\.\d{4}\s+(?:rādījum|fiksēt))/u))
          .filter(
            (s) =>
              s !== canon &&
              !ACTUAL_KM_RE.test(s) &&
              !ODOMETER_ORPHAN_RE.test(s) &&
              !ODOMETER_DOCS_RE.test(s) &&
              !(ODOMETER_DROP_WORD_RE.test(s) && lows.some((l) => sentenceMentionsLowReading(s, l))),
          )
          .join(" "),
  );
  if (paras.length < 2) return [...paras, canon].join("\n\n");
  paras[1] = `${canon} ${paras[1]}`.trim();
  return paras.filter(Boolean).join("\n\n");
}

/** Vai korekcija apraksta tieši šo kritumu (tas pats rādījums pēc krituma). */
function correctionCovers(c: OdometerCorrection, l: OdometerLowReading): boolean {
  return l.kind === "real_drop" && l.km === c.firstAfter.km && Math.abs(l.prevKm - c.high.km) < 1_000;
}

// -------------------------------------------------------------------------------------------
// Riska rindkopa bez secinājuma
// -------------------------------------------------------------------------------------------

const MECHANICAL_RE =
  /(?<!\p{L})(?:dzinēj|motor|ķēd|siksn|turb|kārb|gultņ|ieliktņ|filtr|sprausl|iesmidzinātāj|piekar|mehatronik|EGR|DPF)\p{L}*/iu;
const RISK_CONCLUSION_RE =
  /jāpārbaud|pārbaud|jānoskaidro|jāvērtē|ieteicam|risk|(?<!\p{L})var(?!\p{L})|svarīg|nolietoj|nodil|izstiep|noplūd|bojā|kaite|problēm|remont|nomaiņ|uzmanīb|resurs|tuvu\s+beig/iu;
export const RISK_CONCLUSION_SENTENCE = "Šajā nobraukuma posmā šī mezgla stāvoklis jāpārbauda pirmām kārtām.";

/** Pēdējā rindkopa nosauc mezglu, bet nepasaka, kāpēc tas svarīgi («sadales ķēde atrodas motora aizmugurē»). */
export function riskParagraphUnfinished(text: string): boolean {
  const paras = paragraphs(text);
  const last = paras.length >= 2 ? paras[paras.length - 1]! : "";
  return MECHANICAL_RE.test(last) && !RISK_CONCLUSION_RE.test(last);
}

const GENERIC_ADVICE_RE = /(?:klātienē|servisā|apskatē|pārbaudes\s+laikā)\s+(?:\p{L}+\s+)?(?:jāpārbauda|jāvērtē|ieteicams|vērts)|(?:jāpārbauda|jāvērtē)\s+(?:\p{L}+\s+){0,2}(?:klātienē|servisā)/iu;

function normSentence(s: string): string {
  return s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

/**
 * Garuma griesti: vispirms dublēti teikumi, tad (no beigām) teikumi, kuru VISI daudzumi jau minēti iepriekš.
 * Pirmā rindkopa (secinājums) un teikumi ar `protect` netiek aiztikti.
 */
/** Aizsargāts teikums saīsināšanā: regex (nākamais solis) vai funkcija (arī manuālie fakti). */
export type SummaryProtect = RegExp | ((sentence: string) => boolean);

function protects(protect: SummaryProtect | undefined, s: string): boolean {
  // 23.12: kanona teikumi iet kopā - bez pirmā («… ir par 155 697 km zemāks») nākamais «Tas ir …» paliek bez priekšmeta.
  if (isCodeProtectedSentence(s) && !/km gadā/u.test(s)) return true;
  if (!protect) return false;
  return typeof protect === "function" ? protect(s) : protect.test(s);
}

export function trimSummaryToLength(text: string, maxChars: number, protect?: SummaryProtect): string {
  const paras = paragraphs(text).map((p) => splitSummarySentences(p));
  const seen = new Set<string>();
  for (let pi = 1; pi < paras.length; pi++) {
    paras[pi] = paras[pi]!.filter((s) => {
      const k = normSentence(s);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }
  const join = () => paras.map((ss) => ss.join(" ")).filter(Boolean).join("\n\n");
  if (join().length <= maxChars) return join();
  // 0) 17.12 (2. kārta): pamatojuma palīgteikumi «…, jo …» (no beigām) - doma paliek, skaidrojums ir citās sadaļās.
  for (let pi = paras.length - 1; pi >= 1 && join().length > maxChars; pi--) {
    for (let si = paras[pi]!.length - 1; si >= 0 && join().length > maxChars; si--) {
      const s = paras[pi]![si]!;
      if (protects(protect, s)) continue;
      const cut = s.replace(/,\s+jo\s+[^,.!?]+(?=[.!?]$)/u, "");
      if (cut !== s) paras[pi]![si] = cut;
    }
  }
  // 1) vispārīgi klātienes padomi (tie ir apskates sadaļā) - teikumi bez skaitļiem ar «klātienē / servisā jāpārbauda».
  for (let pi = paras.length - 1; pi >= 1 && join().length > maxChars; pi--) {
    paras[pi] = paras[pi]!.filter(
      (s, si, arr) => arr.length < 2 || protects(protect, s) || quantities(s).length > 0 || !GENERIC_ADVICE_RE.test(s),
    );
  }
  // 2) teikumi, kuru visi daudzumi jau minēti.
  for (let pi = paras.length - 1; pi >= 1 && join().length > maxChars; pi--) {
    for (let si = paras[pi]!.length - 1; si >= 0 && join().length > maxChars; si--) {
      const s = paras[pi]![si]!;
      if (protects(protect, s)) continue;
      const qs = quantities(s);
      if (qs.length === 0) continue;
      const before = paras
        .flatMap((ss, i) => (i < pi ? ss : i === pi ? ss.slice(0, si) : []))
        .flatMap((x) => quantities(x));
      if (qs.every((q) => before.includes(q))) paras[pi]!.splice(si, 1);
    }
  }
  return join();
}

/**
 * Cietie griesti (17.12, 5. kārta): ja pēc maigās saīsināšanas teksts joprojām > `hardMax` - (1) no vidējām
 * rindkopām (ne 1. secinājums, ne pēdējā - privātajā tā ir risku rindkopa) no beigām izmet teikumus, katrā paliek
 * vismaz pirmais; (2) tad pēdējā rindkopa līdz pirmajam teikumam; (3) tad veselas vidējās rindkopas no beigām.
 * Kanoniskie (koda) teikumi un `protect` netiek aiztikti.
 */
export function hardTrimSummary(text: string, hardMax: number, protect?: SummaryProtect): string {
  if ((text ?? "").length <= hardMax) return text;
  const paras = paragraphs(text).map((p) => splitSummarySentences(p));
  const join = () => paras.map((ss) => ss.join(" ")).filter(Boolean).join("\n\n");
  const keep = (s: string) => isCodeProtectedSentence(s) || protects(protect, s);
  const last = paras.length - 1;
  const order = [...Array.from({ length: Math.max(0, last - 1) }, (_, i) => last - 1 - i), ...(last >= 1 ? [last] : [])];
  for (const pi of order) {
    // 23.12: pēdējā (risku) rindkopā paliek teikums ar iemeslu, ne tikai «ķēde atrodas dzinēja aizmugurē».
    const first = paras[pi]![0] ?? "";
    const reason =
      pi === last && MECHANICAL_RE.test(first) && !RISK_CONCLUSION_RE.test(first)
        ? paras[pi]!.find((s) => RISK_CONCLUSION_RE.test(s))
        : undefined;
    for (let si = paras[pi]!.length - 1; si >= 1 && join().length > hardMax; si--) {
      if (paras[pi]![si] !== reason && !keep(paras[pi]![si]!)) paras[pi]!.splice(si, 1);
    }
    if (join().length <= hardMax) return join();
  }
  for (let pi = last - 1; pi >= 1 && join().length > hardMax; pi--) {
    if (!paras[pi]!.some(keep)) paras[pi] = [];
  }
  return join();
}

// -------------------------------------------------------------------------------------------
// Sabojāti teikumi pēc griezumiem
// -------------------------------------------------------------------------------------------

/**
 * Pēdējais sargs: izņem teikumus bez beigām un «Tas …» teikumus, kuru iepriekšējo (uz ko tie atsaucas) kods ir izņēmis.
 * `original` - teksts pirms griezumiem. Kanona un operatora (`keep`) teikumi paliek.
 */
export function dropBrokenSentences(original: string, text: string, keep = ""): string {
  const flat = (s: string) => s.replace(/\s+/g, " ").trim();
  const now = flat(text);
  const manual = flat(keep);
  const orphaned = new Set<string>();
  for (const p of paragraphs(original)) {
    const ss = splitSummarySentences(p).map(flat);
    ss.forEach((s, i) => {
      if (i === 0 || !isBackReference(s)) return;
      const prev = ss[i - 1]!;
      if (orphaned.has(prev) || !now.includes(prev.slice(0, 40))) orphaned.add(s);
    });
  }
  return paragraphs(text)
    .map((p) =>
      splitSummarySentences(p)
        .filter((s) => {
          const f = flat(s);
          if (isCodeProtectedSentence(s) || (manual && manual.includes(f))) return true;
          return !isUnfinishedSentence(s) && !orphaned.has(f);
        })
        .join(" "),
    )
    .filter(Boolean)
    .join("\n\n");
}

// -------------------------------------------------------------------------------------------
// Kopā
// -------------------------------------------------------------------------------------------

export type SummaryPostprocessContext = {
  variant: SummaryVariant;
  nextStep?: CountryNextStepEntry | null;
  /** `formatRateSummarySentenceLv(facts.mileageRates)` - kanonisks tempu teikums. */
  rateSentence?: string;
  /** 17.12 (Vivaro): odometra anomālijas - kanonisks teksts, «manipulāciju pazīmju nav» aizliegts. */
  odometerLowReadings?: readonly OdometerLowReading[];
  /** 23.12 (BMW 530d): pierādītā korekcija - kopsavilkumā viens skaitlis, ne viss odometra teksts. */
  odometerCorrection?: OdometerCorrection | null;
  listingKm?: number | null;
  /** 23.12: acīmredzamas ievades kļūdas - kopsavilkumā nepiemin. */
  entryTypos?: readonly IsolatedEntryTypo[];
  /** 23.12 (Nils): kritumi līdz 1 000 km - kopsavilkumā nepiemin. */
  smallOdometerDrops?: readonly SmallOdometerDrop[];
  /**
   * 18.12 (BMW 530d): tempa anomālijas - ja nav pieminētas vai nosauktas par «mierīgu», kods ieliek kanonu.
   * Papildināšanas režīmā (`manualPlain`) netiek ieliktas - tikai brīdinājums faktu pārbaudē pirms PDF.
   */
  rateAnomalies?: readonly MileageRateAnomaly[];
  /**
   * 17.12 (6. kārta): papildināšanas režīms («manuāli labots») - operatora teksts. B2B saīsinot vispirms izmet teikumus
   * bez operatora faktiem; ja ar to nepietiek, cietie griesti (1 200) tik un tā tiek ievēroti. Privātajam griestu nav.
   */
  manualPlain?: string;
  /** 27.12 (Multivan): apskate, cenas kritums, rūsa - trūkstošos ieliek kods; operatora tekstā neieliek. */
  alerts?: readonly SummaryAlert[];
  /** Bez garuma saīsināšanas (manuālo faktu pārbaudei pirms saīsināšanas). */
  skipLengthTrim?: boolean;
};

/** Teikums satur kādu operatora (manuālā teksta) faktu. */
export function manualFactSentenceProtect(manualPlain: string): ((s: string) => boolean) | null {
  const facts = new Set(extractManualKeyFacts(manualPlain).map((f) => `${f.kind}:${f.key}`));
  if (facts.size === 0) return null;
  return (s: string) => extractManualKeyFacts(s).some((f) => facts.has(`${f.kind}:${f.key}`));
}

/** Teksts jau sākas ar kanonisko secinājumu (applyReportOpeningSentence). Idempotents. */
export function postprocessSummaryText(text: string, ctx: SummaryPostprocessContext): string {
  if (!text?.trim()) return text;
  // Iepriekš ieliktos brīdinājumus izņem un beigās ieliek no jauna (garuma griestos tie neskaitās).
  if (ctx.alerts?.length && !ctx.manualPlain?.trim()) text = withoutSummaryAlerts(text) || text;
  let t = joinBrokenLines(text);
  t = stripPurchaseFraming(t, ctx.variant);
  t = softenCategoricalMaintenance(t);
  t = enforceSingleNextStep(t, ctx.nextStep);
  t = stripEmptyEvaluationPhrases(t);
  t = enforceCanonicalRateSentence(t, ctx.rateSentence ?? "");
  t = enforceIsolatedEntryTypoText(t, ctx.entryTypos ?? [], { insert: false, keep: ctx.manualPlain ?? "" });
  t = enforceSmallOdometerDropText(t, ctx.smallOdometerDrops ?? [], { insert: false, keep: ctx.manualPlain ?? "" });
  const lows = ctx.odometerLowReadings ?? [];
  const correction = ctx.odometerCorrection;
  const covered = correction && !ctx.manualPlain?.trim() ? lows.filter((l) => correctionCovers(correction, l)) : [];
  t = enforceOdometerLowReadingText(t, lows.filter((l) => !covered.includes(l)), { insertParagraph: 1 });
  if (correction && covered.length > 0) t = enforceActualKmSummary(t, covered, correction, ctx.listingKm);
  t = dedupeRepeatedQuantities(t);
  if (!ctx.manualPlain?.trim()) t = enforceMileageRateAnomalyText(t, ctx.rateAnomalies ?? [], { insertParagraph: 1 });
  if (!ctx.skipLengthTrim) {
    const stepRe = ctx.nextStep?.keyRe;
    const manual = ctx.manualPlain?.trim() ? manualFactSentenceProtect(ctx.manualPlain) : null;
    const protect: SummaryProtect | undefined = manual
      ? (s: string) => Boolean(stepRe?.test(s)) || manual(s)
      : stepRe;
    const max = summaryMaxChars(ctx.variant);
    if (max == null) {
      // 29.12 (Nils): privātajam bez griestiem - tikai burtiski dublēti teikumi ārā.
      t = trimSummaryToLength(t, Number.POSITIVE_INFINITY, protect);
    } else {
      t = trimSummaryToLength(t, max, protect);
      t = hardTrimSummary(t, SUMMARY_HARD_MAX_CHARS, protect);
      // Papildināšanas režīmā operatora teikumi var neietilpt - cietie griesti ir svarīgāki (B2B > 1 200).
      if (manual && t.length > SUMMARY_HARD_MAX_CHARS) t = hardTrimSummary(t, SUMMARY_HARD_MAX_CHARS, stepRe);
    }
  }
  t = dropBrokenSentences(joinBrokenLines(text), t, ctx.manualPlain);
  if (!ctx.manualPlain?.trim() && ctx.variant !== "B2B" && riskParagraphUnfinished(t)) t = `${t.trim()} ${RISK_CONCLUSION_SENTENCE}`;
  if (!ctx.manualPlain?.trim() && ctx.variant !== "B2B") {
    const paras = paragraphs(t);
    t = insertSummaryAlerts(t, ctx.alerts ?? [], MECHANICAL_RE.test(paras[paras.length - 1] ?? ""));
  }
  return t.trim() ? t : text;
}
