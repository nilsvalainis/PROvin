/**
 * Dīlera datu formulējumi un risku sadaļas tīrība (Nils 16.12.2026, abi varianti A).
 *
 * 1) Dīlera formulējumi (juridiski drošāk). Mēs redzam tikai to, ko atdod mums pieejamās sistēmas;
 *    dīlera iekšējā sistēmā ierakstu var būt vairāk. Tāpēc kategorisko «dīlera datos nav fiksēts /
 *    nav veikts / servisa vēsturē nav atrodams» pārrakstām uz «mums pieejamajos dīlera ierakstos
 *    … nav redzams / nav apstiprināts». Standarta piebilde ir `DEALER_DATA_SOURCE_NOTE`.
 *
 * 2) «1. Tehnisko risku analīze» = tikai riski. Teikumi, ka servisa vēsturē / dīlera datos kaut kā NAV,
 *    un klātienes pārbaudes soļi («jāvērtē», «jāpārbauda», «klātienē», «testa braucienā») tur nepieder -
 *    tie ir «2. Ieteikumi klātienes apskatei». Pēcfiltrs tos izgriež; ja teikuma pirmā daļa ir tīrs risks
 *    («…, tāpēc klātienē jāklausās …»), paliek pirmā daļa.
 *
 * Deterministisks, bez maksas modeļa. Eļļas piebilde («Tas nenozīmē, ka eļļas maiņa nav veikta …»)
 * netiek aiztikta.
 */
import { sentenceMentionsDealerData } from "@/lib/dealer-data-absent-guard";
import { splitIntoSentences } from "@/lib/lv-sentences";

const P = String.raw`\p{L}`;

/** «nav fiksēts / nav reģistrēta / netika fiksēti / nav atrodama …» (līdz 2 vārdiem starpā). */
const ABSENCE_PARTICIPLE_RE = new RegExp(
  String.raw`(?<!${P})(?:nav|netika|nebija)\s+(?:${P}+\s+){0,2}?(?:atrodam|fiksēt|redzam|reģistrēt|norādīt|minēt|dokumentēt|veikt|apstiprināt|pierādīt|uzrādīt|atzīmēt)${P}*`,
  "iu",
);

/** Citi kategoriski trūkuma formulējumi par ierakstiem. */
const ABSENCE_OTHER_RE = new RegExp(
  [
    String.raw`(?<!${P})neuzrāda`,
    String.raw`(?<!${P})nav\s+(?:neviena\s+)?ierakst`,
    String.raw`(?<!${P})ierakst${P}*\s+(?:par\s+${P}+\s+)?nav(?!${P})`,
    String.raw`(?<!${P})trūkst\s+(?:${P}+\s+)?ierakst`,
    String.raw`(?<!${P})(?:datos|vēsturē|ierakstos)\s+(?:(?:šī|šāda|tā)\s+(?:darba\s+)?)?nav(?!${P})(?!\s+(?:aktuāl|risk|pamat|jāmaina))`,
  ].join("|"),
  "iu",
);

/** Teikums runā par ierakstiem / servisa vēsturi / dīlera datiem / dokumentiem. */
const RECORDS_REF_RE = new RegExp(
  String.raw`servisa\s+vēstur|dīler|(?<!${P})datos(?!${P})|ierakst|dokument|(?<!${P})vēsturē(?!${P})`,
  "iu",
);

/** Atruna, kas jau ir pareiza un paliek («Tas nenozīmē, ka … nav veikta»). */
const DISCLAIMER_RE = /nenozīmē|nepierāda|neliecina|nav\s+pierādījums/iu;

/** Klātienes pārbaudes / ieteikuma darbības vārdi (risku sadaļā aizliegti). */
const INSPECTION_RE = new RegExp(
  [
    String.raw`(?<!${P})jā(?:pārbauda|vērtē|novērtē|pārliecinās|klausās|skatās|pievērš|lūdz|pieprasa|noskaidro|apskata|diagnosticē)(?!${P})`,
    String.raw`(?<!${P})ieteicam[sa](?!${P})`,
    String.raw`(?<!${P})iesakām(?!${P})`,
    String.raw`vērts\s+(?:pārbaudīt|noskaidrot|pievērst|lūgt)`,
    String.raw`(?<!${P})klātien${P}*`,
    String.raw`testa\s+brauc${P}*`,
    String.raw`(?:pārbaudes|apskates|izmēģinājuma)\s+laikā`,
  ].join("|"),
  "iu",
);

/** Ieteikums noskaidrot pie dīlera pēc VIN (atsaukumi) nav klātienes apskate - paliek. */
const VIN_CHECK_RE = /pēc\s+VIN/u;

/** «…, tāpēc …» / «…; …» - otrā daļa ir secinājums (bieži klātienes solis). */
const CLAUSE_SPLIT_RE = /^([\s\S]*?)(?:,\s*(?:tāpēc|tādēļ|līdz\s+ar\s+to|tādējādi|kas\s+nozīmē,?\s+ka|un\s+(?=jā))\s+|;\s+)([\s\S]+)$/u;

const HEAD_RE = /^\s*<strong>[^<]*<\/strong>(?:<br\s*\/?>)?\s*/iu;
const HEADING_ONLY_RE = /^\s*<strong>[^<]*<\/strong>(?:<br\s*\/?>)?\s*$/iu;

function hasRecordAbsence(s: string): boolean {
  if (DISCLAIMER_RE.test(s)) return false;
  if (!RECORDS_REF_RE.test(s)) return false;
  return ABSENCE_PARTICIPLE_RE.test(s) || ABSENCE_OTHER_RE.test(s);
}

function hasInspectionStep(s: string): boolean {
  if (VIN_CHECK_RE.test(s)) return false;
  return INSPECTION_RE.test(s);
}

/** Risku sadaļā aizliegts teikums (vai teikuma daļa). */
export function riskSentenceViolation(s: string): "record_absence" | "inspection" | null {
  if (hasRecordAbsence(s)) return "record_absence";
  if (hasInspectionStep(s)) return "inspection";
  return null;
}

export type RiskSectionHit = { sentence: string; id: "record_absence" | "inspection" };

/** Lint: risku sadaļas teikumi ar «nav servisa vēsturē» vai klātienes soli. */
export function findRiskSectionViolations(text: string): RiskSectionHit[] {
  if (!text) return [];
  const out: RiskSectionHit[] = [];
  for (const line of text.split("\n")) {
    for (const raw of splitIntoSentences(line)) {
      const body = raw.replace(HEAD_RE, "").trim();
      if (!body) continue;
      const id = riskSentenceViolation(body);
      if (id) out.push({ sentence: body, id });
    }
  }
  return out;
}

function closeSentence(s: string): string {
  const t = s.trim().replace(/[,;:\s]+$/u, "");
  return /[.!?]$/u.test(t) ? t : `${t}.`;
}

/** Teikuma aizvietojums risku sadaļā: tīrā pirmā daļa vai tukšs. Virsraksts paliek. */
function riskSentenceReplacement(sentence: string): string {
  const head = sentence.match(HEAD_RE)?.[0] ?? "";
  const trailing = sentence.match(/\s*$/u)?.[0] ?? "";
  const body = sentence.slice(head.length).trimEnd();
  if (!body || !riskSentenceViolation(body)) return sentence;
  const m = body.match(CLAUSE_SPLIT_RE);
  if (m && m[1]!.trim() && !riskSentenceViolation(m[1]!)) {
    return `${head}${closeSentence(m[1]!)}${trailing}`;
  }
  return head;
}

/**
 * Izgriež no «1. Tehnisko risku analīze» teikumus, ka servisa vēsturē / dīlera datos kaut kā nav,
 * un klātienes pārbaudes soļus. Virsrakstu bez satura izmet kopā ar rindkopu.
 */
export function stripRiskSectionAbsenceAndInspection(text: string): string {
  if (!text) return text;
  return text
    .split(/\n\n+/)
    .map((para) => {
      const lines = para.split("\n");
      const kept = lines.map((line) =>
        splitIntoSentences(line)
          .map((s) => riskSentenceReplacement(s))
          .join("")
          .trim(),
      );
      if (lines.length > 1 && kept[0] && !kept.slice(1).some(Boolean)) return "";
      const joined = kept.filter(Boolean).join("\n");
      return HEADING_ONLY_RE.test(joined) ? "" : joined;
    })
    .filter(Boolean)
    .join("\n\n");
}

/* ------------------------------------------------------------------------------------------------ */
/* 1) Dīlera formulējumu mīkstināšana                                                                 */
/* ------------------------------------------------------------------------------------------------ */

/** «Oficiālā dīlera datos», «dīlera servisa vēsturē», «autorizētā dīlera datubāzē» u.tml. */
const DEALER_LOCATIVE_RE = new RegExp(
  String.raw`(?<!${P})(?:(oficiāl${P}*|autorizēt${P}*)\s+)?dīler${P}*\s+(?:servisa\s+)?(?:datos|datubāzē|ierakstos|sistēmā|vēsturē|uzskaitē)(?!${P})`,
  "iu",
);

/** «Servisa vēsturē» (bez dīlera vārda). */
const SERVICE_HISTORY_LOCATIVE_RE = new RegExp(String.raw`(?<!${P})servisa\s+vēsturē(?!${P})`, "iu");

/** Divdabji, ko pārrakstām: fiksēts/reģistrēts/dokumentēts/atzīmēts/atrodams -> redzams; veikts -> apstiprināts. */
const PARTICIPLE_SWAP_RE = new RegExp(
  String.raw`(?<!${P})(nav|netika|nebija)(\s+(?:${P}+\s+){0,2}?)(fiksēt|reģistrēt|dokumentēt|atzīmēt|atrodam|veikt)(s|a|i|as)(?!${P})`,
  "giu",
);

function keepCase(original: string, replacement: string): string {
  const first = original.charAt(0);
  if (first && first === first.toLocaleUpperCase("lv-LV") && first !== first.toLocaleLowerCase("lv-LV")) {
    return replacement.charAt(0).toLocaleUpperCase("lv-LV") + replacement.slice(1);
  }
  return replacement;
}

/** Vai teikumā ir kategorisks «nav» par dīlera / servisa ierakstiem (lint). */
export function sentenceHasCategoricalDealerAbsence(s: string, opts: { dealerContext?: boolean } = {}): boolean {
  if (DISCLAIMER_RE.test(s)) return false;
  const dealerRef =
    opts.dealerContext || sentenceMentionsDealerData(s) || DEALER_LOCATIVE_RE.test(s) || SERVICE_HISTORY_LOCATIVE_RE.test(s);
  if (!dealerRef) return false;
  PARTICIPLE_SWAP_RE.lastIndex = 0;
  const swap = PARTICIPLE_SWAP_RE.test(s);
  PARTICIPLE_SWAP_RE.lastIndex = 0;
  if (swap) return true;
  // Jau mīkstināts («mums pieejamajos ierakstos … nav redzams») - paliek.
  if (/pieejam/iu.test(s)) return false;
  return (DEALER_LOCATIVE_RE.test(s) || SERVICE_HISTORY_LOCATIVE_RE.test(s)) && /(?<!\p{L})nav(?!\p{L})/iu.test(s);
}

function softenSentence(sentence: string, dealerContext: boolean): string {
  if (!sentenceHasCategoricalDealerAbsence(sentence, { dealerContext })) return sentence;
  let out = sentence;
  if (!/pieejam/iu.test(out)) {
    const dm = out.match(DEALER_LOCATIVE_RE);
    if (dm) {
      const official = dm[1] ? "oficiālā " : "";
      out = out.replace(DEALER_LOCATIVE_RE, (m) => keepCase(m, `mums pieejamajos ${official}dīlera ierakstos`));
    } else {
      out = out.replace(SERVICE_HISTORY_LOCATIVE_RE, (m) => keepCase(m, "mums pieejamajā servisa vēsturē"));
    }
  }
  out = out.replace(PARTICIPLE_SWAP_RE, (_m, neg: string, gap: string, stem: string, end: string) => {
    const newStem = /^veikt$/iu.test(stem) ? "apstiprināt" : "redzam";
    return `${neg.toLocaleLowerCase("lv-LV") === "nav" ? neg : "nav"}${gap}${newStem}${end.toLocaleLowerCase("lv-LV")}`;
  });
  return out;
}

export type SoftenDealerOptions = {
  /** Teksts ir dīlera bloka komentārs: katrs «nav fiksēts» attiecas uz dīlera ierakstiem. */
  dealerContext?: boolean;
};

/**
 * Pārraksta kategoriskos «dīlera datos nav fiksēts / nav veikts / servisa vēsturē nav atrodams»
 * uz «mums pieejamajos dīlera ierakstos … nav redzams / nav apstiprināts». Pārējais teksts paliek.
 */
export function softenDealerAbsenceWording(text: string, opts: SoftenDealerOptions = {}): string {
  if (!text) return text;
  const dealerContext = opts.dealerContext === true;
  return text
    .split("\n")
    .map((line) =>
      splitIntoSentences(line)
        .map((s) => softenSentence(s, dealerContext))
        .join(""),
    )
    .join("\n");
}

/** Lint: teikumi ar kategorisku dīlera «nav». */
export function findCategoricalDealerAbsence(text: string, opts: SoftenDealerOptions = {}): string[] {
  if (!text) return [];
  const out: string[] = [];
  for (const line of text.split("\n")) {
    for (const raw of splitIntoSentences(line)) {
      const s = raw.replace(HEAD_RE, "").trim();
      if (s && sentenceHasCategoricalDealerAbsence(s, { dealerContext: opts.dealerContext })) out.push(s);
    }
  }
  return out;
}
