/**
 * Veiktie darbi (OFICIĀLĀ DĪLERA DATI, OneAuto un Auto Records):
 * katrs darbs savā rindā, bez ikonām, pirmais burts liels, secība pēc konteksta.
 */

import { repairDealerImportText } from "@/lib/dealer-text-repair";
import { isVendorServiceCategoryLine } from "@/lib/vendor-service-history";

const ICON_OR_EMOJI_RE =
  /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}\u{2190}-\u{21FF}]/gu;

const LINE_BULLET_RE = /^[\s*•·▪▸►▶●○◆◇■□–—-]+/gm;

const OEM_QUALIFIER_RE =
  /^(exterior|interior|door|cap|cover|top|bottom|upper|lower|ventilated|front|rear|left|right|vorn(e)?|hinten|links|rechts|oben|unten|innen|aussen|au[ßs]en|mit\s+sensor|with\s+sensor|front\s+(left|right)|rear\s+(left|right)|vorne\s+(links|rechts)|hinten\s+(links|rechts))$/i;

const STANDALONE_WORK_RE =
  /maiņ|apkope|remont|filtr|eļļ|ellj|bremž|balans|utiliz|šķidrum|komplekt|diagnost|programmatūr|atjaunin|service|change|filter|oil|brake|inspection|check|update|software|fluid|disposal|entsorgung|gewichte|scheibenklar|motoroel|motor[öo]l|ventil|valve|reifen|tyre|tire|washer|wiper|battery|akumul|funktion|fitting|uitgevoerd|warranty/i;

const PART_NO_RE = /\(\s*[A-Z]{0,6}\d{5,}|\(\s*\d{8,}/;

const PLACEHOLDER_RE = /detaliz[ēe]ts\s+darbu\s+saraksts/i;

/** «7. kārtējā apkope», «1. cilindra kvēlsvece»: pēc kārtas skaitļa vārds ir ar mazo burtu. */
const LV_ORDINAL_WORK_RE = /^(\d{1,2}\.)\s+(kārtēj|cilindr|apkop|regulār|plānot)/iu;

/**
 * Kārtas skaitlis rindas beigās pieder nākamajai rindai (Opel, 02.01.2027): avota «7. Inspektion» bija pārlauzts kā
 * «7.» + «Inspektion», un atskaitē palika «Bremžu šķidruma maiņa, 5.» / «Kārtējā apkope».
 */
const BROKEN_ORDINAL_RE =
  /(^|\n|,\s*)(\d{1,2}\.)[ \t]*\n\s*(?=(?:\p{L}+\s+)?(?:apkop|cilindr|inspe|service|servis|zylinder|cylinder|wartung))/giu;

function joinBrokenOrdinals(text: string): string {
  return text.replace(BROKEN_ORDINAL_RE, (_m, before: string, n: string) => `${before ? "\n" : ""}${n} `);
}

function capitalizeFirstLetter(text: string): string {
  const ordinal = text.match(LV_ORDINAL_WORK_RE);
  if (ordinal) return `${ordinal[1]} ${ordinal[2]!.toLocaleLowerCase("lv")}${text.slice(ordinal[0].length)}`;
  // «100 punktu pārbaude», «2 jaunu riepu montāža» - pēc skaitļa paliek mazais burts.
  if (/^\d+\s+\p{Ll}/u.test(text)) return text;
  const i = text.search(/\p{L}/u);
  if (i < 0) return text;
  return text.slice(0, i) + text.charAt(i).toLocaleUpperCase("lv") + text.slice(i + 1);
}

/** Pirmais burts liels (LV). Kategorija: arī darba daļa pēc kolona. */
export function capitalizeServiceField(text: string): string {
  const t = repairDealerImportText(text).replace(/\u00a0/g, " ").replace(/[ \t]+/g, " ").trim();
  if (!t) return "";
  const m = t.match(/^([^:]{2,48}):\s*(.+)$/);
  if (m && isVendorServiceCategoryLine(m[1]!.trim())) {
    return `${capitalizeFirstLetter(m[1]!.trim())}: ${capitalizeFirstLetter(m[2]!.trim())}`;
  }
  return capitalizeFirstLetter(t);
}

function stripWorkDecorations(raw: string): string {
  return repairDealerImportText(raw)
    .replace(/\u00a0/g, " ")
    .replace(ICON_OR_EMOJI_RE, "")
    .replace(LINE_BULLET_RE, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function cleanItem(raw: string): string {
  return raw
    .replace(/\s+/g, " ")
    .replace(/[;,]+$/g, "")
    .replace(/\)\.$/, ")")
    .trim();
}

function hasPartNumber(text: string): boolean {
  return PART_NO_RE.test(text);
}

const STANDALONE_PART_CODE_RE = /\b(?:[A-Z]{1,6}\d{5,}[A-Z0-9]*|\d{8,})\b/g;
const PAREN_PART_RE = /\(\s*(?:[A-Z]{0,6}\d{5,}|\d{8,})[^)]*\)/g;

/** Noņem ETK / OEM detaļu kodus no darba rindas (PDF darbu sarakstam). */
export function stripPartNumbersFromWorkLine(line: string): string {
  return line
    .replace(PAREN_PART_RE, " ")
    .replace(STANDALONE_PART_CODE_RE, " ")
    .replace(/\(\s*\)/g, " ")
    .replace(/\s+/g, " ")
    .replace(/[;,]+$/g, "")
    .trim();
}

function looksLikeOemQualifier(part: string): boolean {
  const t = part.trim();
  if (!t) return false;
  if (OEM_QUALIFIER_RE.test(t)) return true;
  return t.length <= 4 && !STANDALONE_WORK_RE.test(t) && !hasPartNumber(t);
}

function looksLikeStandaloneWork(part: string): boolean {
  return STANDALONE_WORK_RE.test(part) || hasPartNumber(part);
}

/**
 * Sadala tikai ārpus iekavām: „Riepu montāža (4 gab., no 18 collām)” ir viena pozīcija (audits K10).
 * Nesabalansētas iekavas (trūkst „)”) - iekavās līdz rindas beigām arī nedala.
 */
function splitOutsideParens(text: string, sep: RegExp): string[] {
  const PH = "\u0000";
  const stash: string[] = [];
  const masked = text.replace(/\([^()]*\)?/g, (m) => {
    stash.push(m);
    return `${PH}${stash.length - 1}${PH}`;
  });
  const restore = (part: string) =>
    part.replace(new RegExp(`${PH}(\\d+)${PH}`, "g"), (_m, i: string) => stash[Number(i)] ?? "");
  return masked.split(sep).map(restore);
}

/** „ITEM (CODE).,” / „ITEM.;” starp OEM pozīcijām. */
function splitOemTerminated(text: string): string[] {
  const chunks = splitOutsideParens(text, /\s*[.]\s*,\s*|\s*;\s*/)
    .map(cleanItem)
    .filter(Boolean);
  return chunks.length > 0 ? chunks : [text];
}

/** Daļa sākas ar mazo burtu (LV īpašības vārds / precizējums: „zemas viskozitātes”, „kreisā”). */
function startsLowercase(part: string): boolean {
  const ch = part.match(/\p{L}/u)?.[0] ?? "";
  return Boolean(ch) && ch === ch.toLocaleLowerCase("lv") && ch !== ch.toLocaleUpperCase("lv");
}

/** Iepriekšējā pozīcija jau noslēgta ar detaļas numuru iekavās („… (83192180509)”). */
function endsWithPartNumber(text: string): boolean {
  return /\(\s*[A-Z]{0,6}\d{5,}[^)]*\)\s*$/.test(text);
}

function splitCommaAware(text: string): string[] {
  const parts = splitOutsideParens(text, /\s*,\s*/).map((p) => p.trim()).filter(Boolean);
  if (parts.length <= 1) return parts.length === 1 ? [parts[0]!] : [];

  const out: string[] = [];
  let cur = parts[0]!;
  for (let i = 1; i < parts.length; i++) {
    const part = parts[i]!;
    // 17.12 (5. kārta, Opel OneAuto): «Inspektion nach 1, 3, 5 Jahren usw.» - skaitļu uzskaitījums nav atsevišķi
    // darbi (citādi «… (5 gab.)»). Daļa sākas ar skaitli un iepriekšējā beidzas ar skaitli - tā pati pozīcija.
    if (/^\d/.test(part) && /\d\s*$/.test(cur)) {
      cur = `${cur}, ${part}`;
      continue;
    }
    // Pēc detaļas numura sākas nākamā pozīcija; mazais burts citādi ir tās pašas pozīcijas precizējums.
    if (endsWithPartNumber(cur)) {
      out.push(cur);
      cur = part;
      continue;
    }
    // Mazais burts + tikai detaļas numurs (bez darba vārda) = tās pašas pozīcijas precizējums.
    const lowerContinuation = startsLowercase(part) && !STANDALONE_WORK_RE.test(part);
    const partIsWork = !lowerContinuation && looksLikeStandaloneWork(part);
    const partIsQual = (looksLikeOemQualifier(part) || lowerContinuation) && !partIsWork;
    if (partIsQual) {
      cur = `${cur}, ${part}`;
      continue;
    }
    if (partIsWork) {
      out.push(cur);
      cur = part;
      continue;
    }
    cur = `${cur}, ${part}`;
  }
  out.push(cur);
  return out;
}

function splitCategoryPrefix(text: string): { category: string; rest: string } | null {
  const m = text.match(/^([^:]{2,48}):\s*(.+)$/);
  if (!m) return null;
  const category = m[1]!.trim();
  if (!isVendorServiceCategoryLine(category)) return null;
  return { category, rest: m[2]!.trim() };
}

function explodeSegment(segment: string): string[] {
  const cleaned = cleanItem(segment);
  if (!cleaned) return [];
  const cat = splitCategoryPrefix(cleaned);
  if (cat) {
    const items = splitCommaAware(cat.rest).flatMap((item) => splitOemTerminated(item));
    const unique = items.map(cleanItem).filter(Boolean);
    if (unique.length <= 1) {
      const only = unique[0] ?? "";
      return only ? [`${cleanItem(cat.category)}: ${only}`] : [cleanItem(cat.category)];
    }
    return [cleanItem(cat.category), ...unique];
  }
  return splitCommaAware(cleaned).flatMap((item) => splitOemTerminated(item)).map(cleanItem).filter(Boolean);
}

function workSortRank(line: string): number {
  if (isVendorServiceCategoryLine(line.replace(/:$/, ""))) return 0;
  if (PLACEHOLDER_RE.test(line)) return 90;
  if (/filtr/i.test(line)) return 2;
  if (/eļļ|ellj|motoroel|motor[öo]l|\boil\b/i.test(line)) return 1;
  if (/šķidrum|coolant|dzesē|scheibenklar|stiklu\s+mazg|washer|bremsfl|[öo]lwechsel/i.test(line)) {
    return 3;
  }
  if (/bremž|brake|brems/i.test(line)) return 4;
  if (/riep|tyre|tire|reifen|balans|ventil|valve|gewichte|entsorgung|wheel/i.test(line)) return 5;
  if (/akumul|batter/i.test(line)) return 6;
  if (/sveč|siksn|spark|plug|belt|zahnriemen/i.test(line)) return 7;
  if (/pārbaude|inspection|check|warranty|software|update|atjaunin/i.test(line)) return 8;
  return 9;
}

function sortWorkLines(lines: string[]): string[] {
  return lines
    .map((line, index) => ({ line, index, rank: workSortRank(line) }))
    .sort((a, b) => (a.rank !== b.rank ? a.rank - b.rank : a.index - b.index))
    .map((x) => x.line);
}

const WORK_FAMILY_RULES: { family: string; re: RegExp }[] = [
  { family: "particle_filter", re: /daļiņ|particle|dpf|ru[sš]u\s*filtr|diesel\s*particulate|ru[sß]filter/i },
  { family: "fuel_filter", re: /degvielas\s*filtr|fuel\s*filter|kraftstofffilter/i },
  { family: "cabin_filter", re: /salona|pollen|cabin\s*filter|innenraumfilter|mikrofiltr/i },
  { family: "air_filter", re: /gaisa\s*filtr|air\s*filter|luftfilter/i },
  { family: "oil_filter", re: /e[ļl]{1,2}as\s*filtr|oil\s*filter|[öo]lfilter/i },
  {
    family: "transmission_oil",
    // j26: arī „kārbas eļļa”, DSG / DQ400E / S tronic / DCT / CVT / ATF, zviedriski „växellåda”.
    re: /ātrumkārb|p[aā]rnesumkārb|\bkārb|transmission|gearbox|getriebe|\bdsg|\bdq\d{3}|s[\s-]?tronic|\bdct\b|\bcvt\b|\batf\b|växellåd/i,
  },
  { family: "spark_plugs", re: /sve[cč]|spark\s*plug|z[üu]ndkerze/i },
  { family: "brake_fluid", re: /brem[žz].{0,12}šķidrum|brake\s*fluid|bremsfl/i },
  { family: "coolant", re: /dzesēšan|coolant|k[üu]hlmittel/i },
  {
    family: "oil_service",
    re: /e[ļl]{1,2}as\s*maiņ|motore[ļl]{1,2}|oil\s*(change|service)|[öo]lwechsel|[öo]lservice|apkope.{0,24}e[ļl]|regul[āa]r[āa]\s*apkope/i,
  },
];

const WORK_STOP_TOKENS = new Set(["ar", "un", "the", "for", "mit", "und", "vai", "no", "and"]);

function serviceWorkFamily(line: string): string | null {
  const t = line.trim();
  if (!t) return null;
  const head = t.replace(/[:/].*$/, "").trim();
  if (isVendorServiceCategoryLine(head)) {
    return /[:/].+/.test(t) ? "oil_service" : "category_label";
  }
  for (const rule of WORK_FAMILY_RULES) {
    if (rule.re.test(t)) return rule.family;
  }
  return null;
}

function workTokens(line: string): Set<string> {
  return new Set(
    line
      .toLocaleLowerCase("lv")
      .replace(/[^a-zāčēģīķļņšūž0-9]+/gi, " ")
      .split(/\s+/)
      .filter((t) => t.length >= 3 && !WORK_STOP_TOKENS.has(t)),
  );
}

function workKeepScore(line: string, family: string | null): number {
  const head = line.replace(/[:/].*$/, "").trim();
  if (isVendorServiceCategoryLine(head)) return 0;
  if (family === "oil_service" && /regul[āa]r|apkope/i.test(line) && !/filtr|sve[cč]|brem|ātrum|p[aā]rnesum/i.test(line)) {
    return 1;
  }
  return 2 + Math.min(line.length, 80) / 80;
}

function tokenSetsOverlap(a: Set<string>, b: Set<string>): boolean {
  if (a.size === 0 || b.size === 0) return false;
  let inter = 0;
  for (const t of a) if (b.has(t)) inter += 1;
  if (inter === 0) return false;
  const subset = inter === a.size || inter === b.size;
  const jaccard = inter / (a.size + b.size - inter);
  return subset || jaccard >= 0.6;
}

/**
 * 26.11: pozīcijas precizējums (priekšējie/aizmugurējie, kreisie/labie; front/rear, left/right;
 * vorne/hinten, links/rechts). Darbi ar dažādu vai jebkādu pozīciju ir atsevišķi darbi -
 * tos apvieno tikai tad, ja teksts ir identisks (WDD2122931A366915: «Priekšējo bremžu kluču maiņa»
 * pazuda pie «Aizmugurējo bremžu kluču maiņa»).
 */
const POSITION_TOKEN_RE =
  /^(priek[šs]\p{L}*|aizmugur\p{L}*|kreis\p{L}*|lab(ais|ā|o|ajā|ajam|ajai|ās|ie|ajiem|ajās|ajos)|front\p{L}*|rear|left|right|vorn(e)?|vorder\p{L}*|hinter\p{L}*|hinten|links|rechts|fram|bak|bag|vänster|höger|venstre|høyre|højre|voor|achter|linker|rechter)$/u;

function hasPositionQualifier(line: string): boolean {
  return line
    .toLocaleLowerCase("lv")
    .split(/[^\p{L}\p{N}]+/u)
    .some((t) => t && POSITION_TOKEN_RE.test(t));
}

function identicalWorkKey(line: string): string {
  return line.toLocaleLowerCase("lv").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

/**
 * Mezgla detaļa vai programmatūra, kas darbu padara par citu darbu (Opel, 02.01.2027): «Zobsiksnas maiņa» pazuda pie
 * «Zobsiksnas spriegotāja maiņa», jo vārdi ir apakškopa. Ja detaļas atšķiras, darbus neapvieno.
 */
const COMPONENT_STEM_RE =
  /spriegot|rull|skriemel|sūkn|cauru|šļūten|stiprināj|devēj|sensor|relej|ventilator|vāk|korpus|blīv|skav|kronštein|balst|vadības\s+blok|gultn|amortizator|termostat|radiator|dzesētāj|programm|pults|tensioner|pulley|idler|pump|hose|pipe|relay|housing|gasket|bracket|mount|bearing|thermostat|software|spanner|umlenkroll|spannroll|pumpe|schlauch|geber|dichtung|gehäuse/giu;

function componentKey(line: string): string {
  return [...new Set((line.toLocaleLowerCase("lv").match(COMPONENT_STEM_RE) ?? []).map((c) => c.replace(/\s+/g, " ")))].sort().join("|");
}

/**
 * Apvienojot vizītes: pārklājošos darbus (pēc nozīmes) atstāj vienu reizi.
 * Identisks teksts nav vajadzīgs: „Apkope ar eļļas maiņu” un „Regulārā apkope / Eļļas maiņa” ir viens darbs.
 */
export function mergeOverlappingServiceWorkLines(lines: readonly string[]): string[] {
  const cleaned = lines.map((l) => cleanItem(l)).filter(Boolean);
  const kept: string[] = [];
  for (const line of cleaned) {
    const family = serviceWorkFamily(line);
    const tokens = workTokens(line);
    const positioned = hasPositionQualifier(line);
    const hit = kept.findIndex((prev) => {
      if (positioned || hasPositionQualifier(prev)) return identicalWorkKey(prev) === identicalWorkKey(line);
      if (componentKey(prev) !== componentKey(line)) return false;
      const prevFamily = serviceWorkFamily(prev);
      if (family && prevFamily) return family === prevFamily;
      if (family || prevFamily) return false;
      return tokenSetsOverlap(tokens, workTokens(prev));
    });
    if (hit < 0) {
      kept.push(line);
      continue;
    }
    const prev = kept[hit]!;
    if (workKeepScore(line, family) > workKeepScore(prev, serviceWorkFamily(prev))) {
      kept[hit] = line;
    }
  }
  return sortWorkLines(kept);
}

const AUTODNA_INTERVAL_RE = /\d[\d\s.,]*\s*km\s*\/\s*\d+\s*mēne/i;
const AUTODNA_HEALTH_RE =
  /evhce|elektronisk[āa]\s+transportl[īi]dzek[ļl]a\s+vesel[īi]bas|vehicle\s+health\s+check/i;
const ENGLISH_WORK_RE =
  /\b(renewal|replacement|replaced|ancillary|drive belt|oil (and )?filter|brake fluid|cabin filter|air filter|coolant|vehicle health|performed|underwent|scheduled maintenance)\b/i;
const LATVIAN_WORK_RE = /[āčēģīķļņšūž]|\b(maiņ|nomaiņ|apkope|filtr|eļļ|šķidrum|siksn)/i;
const WORK_VERB_RE = /maiņ|nomaiņ|apkope|change|replacement|renewal|flushed|replaced|underwent/gi;

/** AutoDNA intervāla birka, ne darbs: „760000 km / 36 mēnešu apkope”. */
export function isAutoDnaServiceIntervalLabel(line: string): boolean {
  const t = line.replace(/\s+/g, " ").trim();
  return AUTODNA_INTERVAL_RE.test(t) && t.length <= 80;
}

/** eVHCE / intervāls kā atsevišķa rinda: AutoDNA birka, ne API darbs. */
export function isAutoDnaServiceFluffLine(line: string): boolean {
  const t = line.replace(/\s+/g, " ").trim();
  if (!t) return false;
  if (isAutoDnaServiceIntervalLabel(t)) return true;
  return AUTODNA_HEALTH_RE.test(t) && t.length <= 90;
}

function sentenceBreakCount(line: string): number {
  return (line.match(/[.!?]\s+\p{L}/gu) ?? []).length;
}

function workVerbCount(line: string): number {
  return line.match(WORK_VERB_RE)?.length ?? 0;
}

/** AutoDNA / Copilot rindkopa: teikumi vienā rindā, arī īsas ar km/mēnešu birku. */
export function looksLikeNarrativeServiceWorkLine(line: string): boolean {
  const t = line.replace(/\s+/g, " ").trim();
  if (!t) return false;
  const breaks = sentenceBreakCount(t);
  if (breaks >= 2) return true;
  if (AUTODNA_INTERVAL_RE.test(t) && t.length > 40) return true;
  if (AUTODNA_HEALTH_RE.test(t) && (breaks >= 1 || t.length > 40)) return true;
  if (breaks >= 1 && (t.length >= 70 || workVerbCount(t) >= 2)) return true;
  return false;
}

export function looksLikeEnglishServiceWorkLine(line: string): boolean {
  const t = line.replace(/\s+/g, " ").trim();
  if (!t || LATVIAN_WORK_RE.test(t)) return false;
  return ENGLISH_WORK_RE.test(t);
}

/** Ja blakus ir API saraksts, AutoDNA rindkopu izmet. Intervāla un eVHCE birkas vienmēr. */
export function dropNarrativeServiceWorkLines(lines: readonly string[]): string[] {
  const cleaned = lines
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter((l) => l && !isAutoDnaServiceFluffLine(l));
  if (cleaned.length < 2) return cleaned;
  const kept = cleaned.filter((l) => !looksLikeNarrativeServiceWorkLine(l));
  const next = kept.length > 0 ? kept : cleaned;
  const hasLv = next.some((l) => LATVIAN_WORK_RE.test(l));
  return hasLv ? next.filter((l) => !looksLikeEnglishServiceWorkLine(l)) : next;
}

export function explodeNarrativeWorkLine(line: string): string[] {
  return line
    .split(/(?<=[.!?])(?<!(?:^|[\s,(])\d{1,2}\.)\s+/)
    .map((part) => cleanItem(part))
    .filter((part) => part && !isAutoDnaServiceIntervalLabel(part));
}

function collectWorkSeeds(lines: readonly string[]): string[] {
  const seeds: string[] = [];
  for (const rawLine of lines) {
    const trimmed = rawLine.replace(/\s+/g, " ").trim();
    if (!trimmed || isAutoDnaServiceFluffLine(trimmed)) continue;
    for (const piece of splitOemTerminated(trimmed)) {
      seeds.push(...explodeSegment(piece));
    }
  }
  const hasLv = seeds.some((l) => LATVIAN_WORK_RE.test(l));
  const seen = new Set<string>();
  const items: string[] = [];
  for (const item of seeds) {
    const line = cleanItem(item);
    if (!line || isAutoDnaServiceFluffLine(line)) continue;
    if (hasLv && looksLikeEnglishServiceWorkLine(line)) continue;
    const key = line.toLocaleLowerCase("lv");
    if (seen.has(key)) continue;
    seen.add(key);
    items.push(line);
  }
  return items;
}

/** API saraksta formulējums paliek; rindkopas teikumu pievieno tikai ja tāda darba nav. */
export function preferListServiceWorkLines(
  listLines: readonly string[],
  extraLines: readonly string[],
): string[] {
  const kept = [...listLines];
  const extras: string[] = [];
  for (const line of extraLines) {
    const trial = mergeOverlappingServiceWorkLines([...kept, ...extras, line]);
    if (trial.length > kept.length + extras.length) extras.push(line);
  }
  return sortWorkLines([...kept, ...extras]);
}

/** Ielasīts darbu teksts → rindas (idempotents). API saraksts uzvar AutoDNA rindkopu. */
export function formatServiceWorksLines(raw: string): string {
  const text = joinBrokenOrdinals(stripWorkDecorations(raw));
  if (!text) return "";

  const listBlocks: string[] = [];
  const narrativeBlocks: string[] = [];
  for (const rawLine of text.split(/\r?\n+/)) {
    const trimmed = rawLine.replace(/\s+/g, " ").trim();
    if (!trimmed || isAutoDnaServiceFluffLine(trimmed)) continue;
    if (looksLikeNarrativeServiceWorkLine(trimmed)) {
      narrativeBlocks.push(
        ...explodeNarrativeWorkLine(trimmed).filter((part) => part && !isAutoDnaServiceFluffLine(part)),
      );
      continue;
    }
    listBlocks.push(trimmed);
  }

  const listItems = collectWorkSeeds(listBlocks);
  const extraItems = collectWorkSeeds(narrativeBlocks);
  const hasLv = [...listItems, ...extraItems].some((l) => LATVIAN_WORK_RE.test(l));
  const extras = hasLv ? extraItems.filter((l) => !looksLikeEnglishServiceWorkLine(l)) : extraItems;
  const items =
    listItems.length > 0
      ? extras.length > 0
        ? preferListServiceWorkLines(listItems, extras)
        : listItems
      : extras;

  return sortWorkLines(items).map(capitalizeServiceField).join("\n");
}
