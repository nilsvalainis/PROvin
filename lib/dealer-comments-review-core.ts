/**
 * Dīlera automātisko komentāru tīrās funkcijas (bez server-only): Opus ieteikumu piemērošana,
 * lielo mezglu izcelšana un īsās defises likums. Kopīgas serverim un testiem.
 */
import {
  applyFlashMaxReviewFinding,
  normalizeFlashMaxReviewDashes,
  type FlashMaxReviewFinding,
} from "@/lib/flash-max-final-review";
import { splitIntoSentences } from "@/lib/lv-sentences";

export type DealerReviewField = { id: string; label: string; text: string };

/** Automātiskā labojuma robežas (operators to neredz, tāpēc labojumam jābūt mazam un pamatotam). */
export const DEALER_REVIEW_FIND_MAX_CHARS = 300;
/** „atkartojums” drīkst izdzēst visu rindkopu, bet ne garāku par šo. */
export const DEALER_REVIEW_DELETE_MAX_CHARS = 1500;
/** Viena lauka kopējais mainītais apjoms pret sākotnējo garumu. */
export const DEALER_REVIEW_FIELD_CHANGE_MAX_RATIO = 0.6;

const LINK_LIKE_RE = /https?:\/\/|www\.|\b[\w.-]+\.(?:lv|com|net|org|eu|de|ru|io|info|biz)\b|@[\w-]+\.|\+\d[\d\s-]{6,}\d|\b[26]\d{7}\b/iu;

function numberTokens(s: string): string[] {
  return (s.replace(/(\d)[\s\u00a0](?=\d{3}\b)/g, "$1").match(/\d+(?:[.,]\d+)*/g) ?? []).filter((t) => t.length >= 2);
}

/**
 * Vai Opus ieteikumu drīkst piemērot bez operatora: īss fragments, aizvietojums nav daudz garāks,
 * nav jaunu saišu / kontaktu / skaitļu, kuru nav ne fragmentā, ne avota datos.
 */
export function isDealerReviewFindingWithinLimits(
  finding: Pick<FlashMaxReviewFinding, "kind" | "find" | "replace">,
  factsText = "",
): boolean {
  const find = finding.find ?? "";
  const replace = finding.replace ?? "";
  if (!find) return false;
  if (/Ražotāja intervāls:/i.test(find) && !/Ražotāja intervāls:/i.test(replace)) return false;
  const isDelete = finding.kind === "atkartojums" && !replace.trim();
  if (isDelete) return find.length <= DEALER_REVIEW_DELETE_MAX_CHARS;
  if (finding.kind === "atkartojums") {
    if (find.length > DEALER_REVIEW_DELETE_MAX_CHARS || replace.length > find.length) return false;
  } else {
    if (find.length > DEALER_REVIEW_FIND_MAX_CHARS) return false;
    if (replace.length > Math.max(Math.ceil(find.length * 1.5), find.length + 30)) return false;
  }
  if (LINK_LIKE_RE.test(replace) && !LINK_LIKE_RE.test(find)) return false;
  const known = new Set([...numberTokens(find), ...numberTokens(factsText)]);
  if (numberTokens(replace).some((t) => !known.has(t))) return false;
  return true;
}

/**
 * Piemēro Opus ieteikumus automātiski. „risks” (pievienot tekstu beigās) izlaižam: dīlera produkts
 * ir izolēts, un pievienots teksts var ienest ko jaunu. Fragmentu labojumi („pretruna”, „fakts”,
 * „nepamatots”, „valoda”) tiek piemēroti, ja fragments laukā joprojām ir un labojums ir robežās
 * (`isDealerReviewFindingWithinLimits`); vienā laukā kopā nedrīkst mainīt vairāk par 60% teksta.
 */
export function applyDealerCommentReviewFindings(
  fields: readonly DealerReviewField[],
  findings: readonly FlashMaxReviewFinding[],
  factsText = "",
): { texts: Record<string, string>; applied: number; skipped: number } {
  const texts: Record<string, string> = Object.fromEntries(fields.map((f) => [f.id, f.text]));
  const budget: Record<string, number> = Object.fromEntries(
    fields.map((f) => [f.id, Math.floor(f.text.length * DEALER_REVIEW_FIELD_CHANGE_MAX_RATIO)]),
  );
  let applied = 0;
  let skipped = 0;
  for (const finding of findings) {
    if (finding.kind === "risks" || !finding.find) continue;
    const cur = texts[finding.fieldId];
    if (cur == null) continue;
    if (!isDealerReviewFindingWithinLimits(finding, factsText)) {
      skipped++;
      continue;
    }
    const cost = Math.max(finding.find.length, finding.replace.length);
    if (cost > (budget[finding.fieldId] ?? 0)) {
      skipped++;
      continue;
    }
    const next = applyFlashMaxReviewFinding(cur, finding);
    if (next == null || next === cur) continue;
    texts[finding.fieldId] = next;
    budget[finding.fieldId] = (budget[finding.fieldId] ?? 0) - cost;
    applied++;
  }
  return { texts, applied, skipped };
}

/**
 * Opus pārbaudes papildu likumi dīlera produktam (Nils 22.11.2026: „komentāru ģenerēšana dubulto
 * tekstu par apkopēm”). Abi lauki nedrīkst atkārtot viens otru vai PDF tabulas.
 */
export const DEALER_REVIEW_DEDUP_RULES = `DEALER PRODUCT - DUPLICATION CHECK (extra finding kind "atkartojums"):
- Field "oilChangeIntervalNotes" owns engine-oil / service-interval analysis. Field "comments" owns everything else (non-routine repairs and major assemblies, recalls / campaigns / warranty, km inconsistencies, what to check).
- The client PDF already prints a vehicle-info table (model, year, VIN, engine, gearbox, colour, interior), a list of EVERY service visit (date, km, works) and a table of EVERY oil change with steps vs OEM.
- Report kind "atkartojums" for: (a) any sentence in "comments" about oil changes or service intervals; (b) an identification sentence/paragraph in "comments" that only repeats the vehicle-info table; (c) a visit-by-visit or routine-maintenance enumeration in either field; (d) the same fact stated in both fields (keep it in its owner field); (e) a paragraph in "oilChangeIntervalNotes" about major assemblies, gearbox oil or repairs.
- NO RECOMMENDATIONS (Nils 22.11.2026): both dealer fields state facts only; advice belongs to the full audit report. Report kind "atkartojums" with "replace": "" for every recommendation / advice sentence („jāpārbauda”, „ieteicams”, „iesakām”, „pārdevējam jālūdz”, „jāprasa dokumenti / rēķini”, „pārbaudīt apskatē”, city-driving oil advice) and for evaluative stories or guesses about reasons. Also report kind "fakts" when a position-only row is described as an action („pārbaudīts / nomainīts”), replacing it with „ierakstā ir pozīcija: … (darbība nav norādīta)”.
- DRIVETRAIN (Nils 23.11.2026): if the dealer data / vehicle-info table says the drive is 4x2 / RWD / FWD / rear-wheel / front-wheel (one driven axle), any „4MATIC”, „xDrive”, „quattro”, „4Motion”, „AWD”, „4x4” or „pilnpiedziņa” in either field is a factual error. Report kind "fakts" with "find" = that exact phrase or sentence and "replace" = the same text without the all-wheel-drive claim (if nothing else would remain, use kind "atkartojums" with "replace": ""). The same for a model name or engine that contradicts the vehicle-info table.
- For "atkartojums": "find" is the exact duplicated sentence or paragraph (including its heading line if the whole role goes), "replace" is "" to delete it, or a much shorter conclusion sentence if a conclusion would otherwise be lost. Never delete the first line „Ražotāja intervāls: …”.`;

/**
 * Deterministisks drošības tīkls pēc Opus: izmet no „Komentāri” teikumus, kas runā par eļļas maiņu /
 * intervāliem vai gandrīz vārds vārdā atkārto eļļas lauka teikumu. Virsraksta rindas un pārējais paliek.
 */
const DEALER_OIL_TOPIC_RE =
  /(?:motor|dzinēja\s+)?eļļ\p{L}*\s+(?:un\s+\p{L}+\s+)?(?:maiņ|nomaiņ)\p{L}*|eļļas\s+maiņas\s+intervāl\p{L}*|apkopju\s+intervāl\p{L}*|servisa\s+intervāl\p{L}*/iu;

/** Kārbas / diferenciāļa / stūres eļļa ir lielā mezgla darbs - tas pieder „Komentāriem”, ne eļļas laukam. */
const DEALER_NON_ENGINE_OIL_RE =
  /kārb\p{L}*|transmisij\p{L}*|\bATF\b|diferenciāl\p{L}*|reduktor\p{L}*|sadales\s+kārb\p{L}*|stūres|hidraulik\p{L}*|haldex/iu;

function sentenceTokens(s: string): Set<string> {
  return new Set(
    s
      .toLocaleLowerCase("lv")
      .replace(/(\d)\s+(\d{3})/g, "$1$2")
      .split(/[^\p{L}\p{N}]+/u)
      .filter((w) => w.length >= 3 || /\d/.test(w)),
  );
}

function overlapRatio(a: Set<string>, b: Set<string>): number {
  if (a.size === 0) return 0;
  let hit = 0;
  for (const w of a) if (b.has(w)) hit++;
  return hit / a.size;
}

/**
 * Teikumi bez zaudējumiem: kopīgais LV dalītājs (datumi, decimāļi, kārtas skaitļi nedala).
 * 26.11.2026 (TMBJW7NX0MY127517): agrākais `match(/[^.!?]+…/g)` izlaida visu teikuma sākumu
 * līdz datuma pēdējam punktam - „Ātrumkārbas eļļa … 03.12.2025 …” kļuva par „2025 ar …”.
 */
function splitSentencesKeep(line: string): string[] {
  const parts = splitIntoSentences(line).map((x) => x.trim()).filter(Boolean);
  return parts.length > 0 ? parts : [line];
}

/** Atgriež „Komentāri” tekstu bez eļļas tēmas teikumiem un bez atkārtojumiem no eļļas lauka. */
export function dropDealerCommentsDuplicatingOil(comments: string, oil: string): string {
  if (!comments.trim()) return comments;
  const oilSentences = oil
    .split(/\n+/)
    .flatMap(splitSentencesKeep)
    .map(sentenceTokens)
    .filter((t) => t.size >= 5);
  const paragraphs = comments.split(/\n{2,}/);
  const kept = paragraphs
    .map((para) => {
      const lines = para.split("\n");
      const outLines = lines
        .map((line) => {
          const sentences = splitSentencesKeep(line);
          // Virsraksta rinda (bez teikuma beigu pieturzīmes, īsa) paliek - tukšu lomu izmet zemāk.
          if (sentences.length === 1 && !/[.!?]$/.test(line.trim()) && line.trim().split(/\s+/).length <= 7) return line;
          const keep = sentences.filter((sent) => {
            if (DEALER_OIL_TOPIC_RE.test(sent) && !DEALER_NON_ENGINE_OIL_RE.test(sent)) return false;
            const tok = sentenceTokens(sent);
            if (tok.size >= 5 && oilSentences.some((o) => overlapRatio(tok, o) >= 0.7)) return false;
            return true;
          });
          return keep.join(" ");
        })
        .filter((l) => l.trim());
      // Ja palikusi tikai virsraksta rinda - izmet visu lomu.
      const hasBody = outLines.some((l) => /[.!?]$/.test(l.trim()) || l.trim().split(/\s+/).length > 7);
      return hasBody ? outLines.join("\n") : "";
    })
    .filter((p) => p.trim());
  return kept.join("\n\n");
}

/** Ieteikuma / padoma teikums (Nils 22.11: dīlera produktā tikai fakti). */
const DEALER_RECOMMENDATION_RE =
  /jāpārbauda|jāpārbauda\p{L}*|ieteicam\p{L}*|iesakām|ieteikum\p{L}*|pārdevējam\s+jā\p{L}*|jālūdz\p{L}*|jāprasa\p{L}*|lūdziet|pārbaudīt\s+apskat\p{L}*|apskatē\s+(?:jā)?pārbaud\p{L}*|vajadzētu|nepieciešams\s+(?:pārbaudīt|pieprasīt|lūgt)|pieprasīt\p{L}*\s+(?:\S+\s+){0,2}?(?:dokument|rēķin|servisa\s+grāmatiņ)\p{L}*|lūgt\s+pārdevēj\p{L}*/iu;
/**
 * 27.11: tas pats EN / RU / DE (PRO klienta valodas). «Recommended interval» (ražotāja norma) nav ieteikums.
 */
const DEALER_RECOMMENDATION_FOREIGN_RE =
  /\bwe\s+(?:recommend|suggest|advise)|\bit\s+is\s+(?:recommended|advisable)\b|\brecommended\s+to\b|\bshould\s+be\s+(?:checked|inspected|verified|requested)|\bask\s+the\s+seller|\brequest\s+(?:\S+\s+){0,3}?(?:documents|invoices|records|receipts)\b|рекомендуется|рекомендуем|следует\s+(?:проверить|запросить|уточнить)|стоит\s+(?:проверить|запросить)|(?:запросить|попросить)\s+(?:\S+\s+){0,2}?продавц|\bwir\s+empfehlen|\bes\s+wird\s+empfohlen|\bempfiehlt\s+sich|\bsollte\s+(?:\S+\s+){0,3}?(?:geprüft|überprüft|angefordert|nachgefragt)|\b(?:beim|vom)\s+Verkäufer\s+(?:\S+\s+){0,3}?(?:anfordern|erfragen)/iu;

/** Vai teikums ir ieteikums / padoms (LV, EN, RU, DE). */
export function isDealerRecommendationSentence(sentence: string): boolean {
  return DEALER_RECOMMENDATION_RE.test(sentence) || DEALER_RECOMMENDATION_FOREIGN_RE.test(sentence);
}

/**
 * Deterministisks drošības tīkls abiem dīlera laukiem: izmet ieteikumu teikumus.
 * Virsraksta rindas paliek; loma, kurā palikis tikai virsraksts, tiek izmesta.
 * Eļļas lauka pirmā rinda „Ražotāja intervāls: …” nekad netiek aiztikta.
 */
export function dropDealerRecommendationSentences(text: string): string {
  if (!text.trim()) return text;
  const paragraphs = text.split(/\n{2,}/);
  const kept = paragraphs
    .map((para) => {
      const lines = para.split("\n");
      const outLines = lines
        .map((line) => {
          if (/^\s*Ražotāja intervāls:/i.test(line)) return line;
          if (!/[.!?]$/.test(line.trim()) && line.trim().split(/\s+/).length <= 7) return line;
          // Teikumu robeža: pieturzīme + atstarpe + lielais burts (datumi „09.06.2020” nedala).
          return line
            .split(/(?<=[.!?])\s+(?=\p{Lu})/u)
            .filter((sent) => !isDealerRecommendationSentence(sent))
            .join(" ");
        })
        .filter((l) => l.trim());
      const hasBody = outLines.some(
        (l) => /^\s*Ražotāja intervāls:/i.test(l) || /[.!?]$/.test(l.trim()) || l.trim().split(/\s+/).length > 7,
      );
      return hasBody ? outLines.join("\n") : "";
    })
    .filter((p) => p.trim());
  return kept.join("\n\n");
}

/** Īsā defise visur (Nila likums): garās defises -> " - ". */
export function dealerCommentPlainCleanup(text: string): string {
  return normalizeFlashMaxReviewDashes(text).replace(/[ \t]{2,}/g, " ").trim();
}

/**
 * Lielie mezgli, ko izceļ treknrakstā (Nils 20.11: dzinējs, kārba, sadales u.c.).
 * LV + EN/DE/RU (PRO klienta valodas un RAW oriģinālvaloda). Vārda sākums, locījumi atļauti.
 */
const MAJOR_ASSEMBLY_RE = new RegExp(
  [
    // LV
    "dzinēj\\p{L}*",
    "ātrumkārb\\p{L}*",
    "pārnesumkārb\\p{L}*",
    "automātiskās? kārb\\p{L}*",
    "sadales (?:siksn|ķēd|mehānism|vārpst)\\p{L}*",
    "zobsiksn\\p{L}*",
    "turbokompresor\\p{L}*",
    "turbīn\\p{L}*",
    "sajūg\\p{L}*",
    "divmasu spararat\\p{L}*",
    "diferenciāl\\p{L}*",
    "reduktor\\p{L}*",
    "mehatronik\\p{L}*",
    "augstsprieguma akumulator\\p{L}*",
    "augstsprieguma baterij\\p{L}*",
    // EN
    "engine",
    "gearbox",
    "transmission",
    "timing (?:belt|chain)",
    "turbocharger",
    "clutch",
    "differential",
    "high[- ]voltage battery",
    // DE
    "motor(?:s|en)?",
    "getriebe\\p{L}*",
    "zahnriemen\\p{L}*",
    "steuerkette\\p{L}*",
    "turbolader\\p{L}*",
    "kupplung\\p{L}*",
    "hochvolt(?:batterie|speicher)\\p{L}*",
    // RU
    "двигател\\p{L}*",
    "коробк\\p{L}* передач",
    "ремн\\p{L}* грм",
    "цеп\\p{L}* грм",
    "турбин\\p{L}*",
    "сцеплени\\p{L}*",
  ].join("|"),
  "giu",
);

/**
 * 17.12 (Nils, BMW X3 PDF: «**dzinēja** eļļas» vārda vidū): treknraksts dīlera eļļas / komentāru tekstā ir atļauts
 * TIKAI virsrakstu rindās. Šī funkcija noņem `<strong>/<b>` no vidus teksta (saturs paliek), virsraksts
 * (`<strong>…</strong>` rindas sākumā un beigās) paliek. Aizstāj `highlightMajorAssembliesInRichHtml` lietojumu.
 */
export function stripInlineBoldFromRichHtml(html: string): string {
  if (!html) return html;
  return html.replace(
    /<(strong|b)(?:\s[^>]*)?>([\s\S]*?)<\/\1\s*>/gi,
    (m: string, _tag: string, inner: string, offset: number, whole: string) => {
      const before = whole.slice(0, offset);
      const after = whole.slice(offset + m.length);
      const atStart = before.trim() === "" || /(?:<br\s*\/?>|<\/p>|<p[^>]*>|<\/div>|<div[^>]*>|\n)\s*$/i.test(before);
      const atEnd = after.trim() === "" || /^\s*(?:<br\s*\/?>|<\/p>|<\/div>|\n)/i.test(after);
      return atStart && atEnd ? m : inner;
    },
  );
}

/**
 * @deprecated 17.12: automātiskā lielo mezglu treknrakstā ieliekšana atcelta (rada nejaušu treknrakstu vārda vidū,
 * piem. «**dzinēja** eļļas»). Dīlera ielase lieto `stripInlineBoldFromRichHtml`.
 *
 * Rich HTML: lielo mezglu nosaukumus ietin <strong>, ja tie jau nav treknrakstā.
 * Tagu iekšpusi un esošos <strong>/<b> blokus neaiztiek.
 */
export function highlightMajorAssembliesInRichHtml(html: string): string {
  if (!html) return html;
  const parts = html.split(/(<[^>]+>)/g);
  let boldDepth = 0;
  return parts
    .map((part) => {
      if (part.startsWith("<")) {
        if (/^<\s*(strong|b)(\s|>)/i.test(part)) boldDepth++;
        else if (/^<\s*\/\s*(strong|b)\s*>/i.test(part)) boldDepth = Math.max(0, boldDepth - 1);
        return part;
      }
      if (boldDepth > 0 || !part) return part;
      return part.replace(
        new RegExp(`(?<![\\p{L}\\p{N}])(?:${MAJOR_ASSEMBLY_RE.source})(?![\\p{L}\\p{N}])`, "giu"),
        (m) => `<strong>${m}</strong>`,
      );
    })
    .join("");
}
