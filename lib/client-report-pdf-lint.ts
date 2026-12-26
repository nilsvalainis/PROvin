/**
 * Klienta PDF noformējuma lints (Nils 04.12: «izej cauri visam … un sakārto visu»).
 *
 * Pārbauda gatavo atskaites HTML (tas pats, ko Chromium drukā PDF) un atrod elementāras kļūdas,
 * kuras citādi katru reizi jāķer ar aci:
 * - etiķetes / virsraksti / šūnas / čipi, kas sākas ar mazo burtu (Sentence case visur);
 * - neiztulkoti statiskie teksti (EN/RU/DE PDF ar latviešu etiķetēm, LV PDF ar angļu etiķetēm);
 * - sistēmas aizpildītāji («undefined», «null», «NaN», «N/A», «piem.», «0 ieraksti», « · · », «()»);
 * - garās defises un mīnusa zīme (– — −) - Nila likums: tikai īsā «-»;
 * - grafiki ar mazāk nekā 2 punktiem, tukši bloki / bloki tikai ar virsrakstu;
 * - krāsaini burti un kreisās vertikālās joslas inline stilos;
 * - iekšējas norādes operatoram («skat. RAW», «sk. admin», TODO);
 * - dublikāti (tā pati rinda divreiz vienā tabulā / etiķešu blokā).
 *
 * Tikai teksta šabloni no blakus moduļiem: atskaites HTML ģenerē mūsu kods, tāpēc pietiek ar vienkāršu koku.
 * CSS mērogu (atstarpes, virsrakstu stili) pārbauda `lintClientReportPdfCss`.
 */
import { CLIENT_INTERNAL_NOTE_RE } from "@/lib/vin-registry-client-text";

export type PdfLintRule =
  | "lowercase-start"
  | "untranslated"
  | "placeholder"
  | "long-dash"
  | "chart-few-points"
  | "empty-block"
  | "colored-text"
  | "left-bar"
  | "duplicate"
  | "card-value-long"
  | "unknown-country"
  | "source-leak"
  | "internal-note"
  | "english-text"
  | "nodata-chip";

export type PdfLintFinding = { rule: PdfLintRule; text: string; where: string };

export const PDF_LINT_RULES: PdfLintRule[] = [
  "lowercase-start",
  "untranslated",
  "placeholder",
  "long-dash",
  "chart-few-points",
  "empty-block",
  "colored-text",
  "left-bar",
  "duplicate",
  "card-value-long",
  "unknown-country",
  "source-leak",
  "internal-note",
  "english-text",
  "nodata-chip",
];

/**
 * Kartīšu galvenās vērtības (1. lapa, dīlera kopsavilkums, nobraukums, CSDD, īpašnieki): vienā rindā.
 * > 20 zīmes šaurā kartītē lūzt 2 rindās (Nils 04.12: «6 gadi 1 mēnesis, 40 865 km») - jālieto īsāks
 * formāts vai sekundārā rinda.
 */
const CARD_VALUE_CLASS = /(?:^|\s)(pdf-top6-card__v|pdf-mh-kpi__v|pdf-csddx-kpi-big|pdf-top6__pv|pdf-own-big|ah-tile__v)(?:\s|$)/;
const CARD_VALUE_MAX = 20;

/**
 * 04.12 (PDF audits): «Nezināmā» valsts klientam nav pieļaujama - nav valsts, nav teksta (tikai datums / bez kolonnas).
 * LV «valsts nav zināma» / «nezināma valsts», EN «country unknown», RU «страна неизвестна», DE «Land unbekannt».
 */
const UNKNOWN_COUNTRY_TEXT =
  /(?:valsts\s+nav\s+zināma|nezināma\s+valsts|(?:unknown|undisclosed)\s+country|country\s+(?:is\s+)?unknown|страна\s+(?:не)?известна|страна\s+неизвестна|неизвестная\s+страна|land\s+unbekannt|unbekanntes\s+land)/iu;

type Node = El | Txt;
type Txt = { t: "text"; v: string; parent: El; pos: number; raw: string };
type El = { t: "el"; tag: string; attrs: Record<string, string>; kids: Node[]; parent: El | null };

const VOID = new Set(["br", "img", "meta", "link", "input", "hr", "col", "source", "wbr", "area", "base"]);
const SKIP_CONTENT = new Set(["script", "style", "title", "head", "noscript"]);

function decode(s: string): string {
  return s
    .replace(/&nbsp;/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function parseAttrs(s: string): Record<string, string> {
  const out: Record<string, string> = {};
  const re = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s))) out[m[1].toLowerCase()] = decode(m[2] ?? m[3] ?? m[4] ?? "");
  return out;
}

/** Vienkāršs HTML koks (atskaites HTML ir labi formēts; neaizvērtus elementus aizver vecāks). */
export function parsePdfHtml(html: string): El {
  const root: El = { t: "el", tag: "#root", attrs: {}, kids: [], parent: null };
  let cur = root;
  const re = /<!--[\s\S]*?-->|<!doctype[^>]*>|<\/([a-zA-Z][\w:-]*)\s*>|<([a-zA-Z][\w:-]*)((?:\s+[^\s=/>]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>|([^<]+)|</g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    if (m[1]) {
      const tag = m[1].toLowerCase();
      let p: El | null = cur;
      while (p && p.tag !== tag) p = p.parent;
      if (p && p.parent) cur = p.parent;
    } else if (m[2]) {
      const tag = m[2].toLowerCase();
      const el: El = { t: "el", tag, attrs: parseAttrs(m[3] ?? ""), kids: [], parent: cur };
      cur.kids.push(el);
      if (SKIP_CONTENT.has(tag)) {
        const close = html.toLowerCase().indexOf(`</${tag}`, re.lastIndex);
        if (close >= 0) {
          const end = html.indexOf(">", close);
          re.lastIndex = end + 1;
        }
        continue;
      }
      if (!VOID.has(tag) && !m[4]) cur = el;
    } else if (m[5] !== undefined || m[0] === "<") {
      cur.kids.push({ t: "text", v: decode(m[5] ?? "<"), parent: cur, pos: m.index, raw: m[0] });
    }
  }
  return root;
}

function cls(e: El): string {
  return e.attrs.class ?? "";
}

const INLINE_TAGS = new Set(["span", "b", "i", "em", "strong", "u", "small", "sup", "sub", "mark", "abbr"]);

function textOf(n: Node): string {
  if (n.t === "text") return n.v;
  if (SKIP_CONTENT.has(n.tag)) return "";
  if (n.attrs["aria-hidden"] === "true" && n.tag !== "svg") return "";
  return n.kids.map(textOf).join(n.tag === "br" ? " " : "");
}

function norm(s: string): string {
  return s.replace(/[\s ]+/g, " ").trim();
}

function walk(e: El, fn: (e: El) => void): void {
  fn(e);
  for (const k of e.kids) if (k.t === "el") walk(k, fn);
}

function where(e: El): string {
  const parts: string[] = [];
  let p: El | null = e;
  while (p && parts.length < 4 && p.tag !== "#root") {
    const c = cls(p).split(/\s+/).filter(Boolean)[0];
    parts.unshift(c ? `${p.tag}.${c}` : p.tag);
    p = p.parent;
  }
  return parts.join(">");
}

function hasAncestor(e: El, pred: (a: El) => boolean): boolean {
  let p: El | null = e;
  while (p) {
    if (pred(p)) return true;
    p = p.parent;
  }
  return false;
}

const BLOCK_TAGS = new Set([
  "div", "p", "td", "th", "li", "dt", "dd", "h1", "h2", "h3", "h4", "h5", "h6", "section", "header", "footer",
  "caption", "figcaption", "ul", "ol", "table", "tr", "tbody", "thead", "body", "#root", "text", "tspan", "svg",
]);

/** Klases, kas vizuāli ir atsevišķa rinda / čips / etiķete pat ja tags ir `span`. */
const STANDALONE_CLASS =
  /(?:^|[-_\s])(?:chip|tag|badge|pill|lab|label|lbl|kpi|hd|head|title|cap|caption|legend|nm|name|kind|key|k|l|sub|note|hint|meta|unit|axis|year|src|flag)(?:$|[-_\s])/i;

function isAllowedLowercaseStart(text: string, e: El): boolean {
  const t = text.trim();
  // Vienības un mērvienību kodi
  if (/^(km|kw|kwh|kg|cm|cm³|cm3|mm|nm|g\/km|l\/100|l\b|ccm|ps\b|zs\b|hp\b|bhp|mph|mi\b|m\b|x\d|vs\.?|ca\.|ap\.|u\.c\.|utt\.|t\.sk\.|mēn\.|d\.|g\.)/i.test(t)) return true;
  // VIN / kodi / modeļu nosaukumi (xDrive, iX, e-tron, eGolf), procenti
  if (/^[a-z]{1,2}[A-Z0-9]/.test(t)) return true;
  if (/^[a-z]\d/.test(t)) return true;
  if (/^(e-tron|e-golf|e-up|e-2008|e-208|ix|i3|i4|i5|i7|id\.|xdrive|sdrive|quattro|4matic|tdi|tsi|tfsi|crdi|hdi|dci|cdi)\b/i.test(t)) return true;
  // Zīmoli / domēni, kas pareizi rakstāmi ar mazo burtu
  if (/^(ss\.lv|car\.info|e\.csdd|mobile\.de|carvertical|ecarstrade|bid\.cars|auto24|autoplius|nummerplade|mnt\.ee|lkf\.ee|iphone|ipad)\b/i.test(t)) return true;
  // Saites / e-pasti / URL
  if (/^(https?:|www\.|mailto:)/i.test(t) || /@/.test(t.split(/\s/)[0] ?? "")) return true;
  if (hasAncestor(e, (a) => a.tag === "a")) return true;
  // Aprīkojuma kodi / oriģinālvalodas teksts iekavās
  if (/^\(/.test(t)) return true;
  return false;
}

const LOWER_START = /^[a-zāčēģīķļņšūžõäöüåæøéèàáíóúýßа-яё]/u;

function firstLetterContext(e: El): { text: string; standalone: boolean } | null {
  const own = e.kids.filter((k): k is Txt => k.t === "text").map((k) => k.v).join("");
  if (!norm(own)) return null;
  // Pirmais redzamais teksts elementā jābūt tieši šim (ne iekšējam bērnam pirms tā)
  const full = norm(textOf(e));
  const firstKidText = (() => {
    for (const k of e.kids) {
      const t = norm(textOf(k));
      if (t) return k.t === "text" ? t : null;
    }
    return null;
  })();
  if (!firstKidText) return null;
  // Vai šis elements sāk savu bloku (rinda / šūna / čips)?
  let standalone = BLOCK_TAGS.has(e.tag) || STANDALONE_CLASS.test(cls(e));
  if (!standalone) {
    let blk: El | null = e.parent;
    while (blk && !BLOCK_TAGS.has(blk.tag) && !STANDALONE_CLASS.test(cls(blk))) blk = blk.parent;
    if (blk) {
      const bt = norm(textOf(blk));
      standalone = bt.startsWith(full) && full.length > 0;
    }
  }
  return { text: full, standalone };
}

/** Pirmais teksta mezgls, ja elements ir atsevišķa etiķete / šūna / rinda, kas sākas ar mazo burtu. */
function lowercaseStartText(e: El): Txt | null {
  const ctx = firstLetterContext(e);
  if (!ctx || !ctx.standalone || !LOWER_START.test(ctx.text)) return null;
  if (isAllowedLowercaseStart(ctx.text, e) || inEquipmentOrOriginal(e)) return null;
  for (const k of e.kids) {
    if (k.t === "text" && norm(k.v)) return k;
  }
  return null;
}

// Neiztulkoti teksti: tikai etiķešu tipa mezgli (virsraksti, tabulu galvenes, čipi, īsas atsevišķas rindas).
const LV_DIACRITIC = /[āčēģīķļņšūžĀČĒĢĪĶĻŅŠŪŽ]/;
const LV_LABEL_WORDS =
  /(?<![\p{L}\p{N}])(ieraksts|ieraksti|ierakstu|nav|datums|avots|valsts|nobraukums|apskate|īpašnieks|reģistrācija|vizīte|modelis|jauda|degviela|krāsa|izsole|izsoles|serviss|apkope|bojājumi|kopā)(?![\p{L}\p{N}])/iu;
const EN_LABEL_WORDS =
  /(?<![\p{L}\p{N}])(the|and|of|without|date|mileage|service|inspection|records?|owners?|damages?|report|unknown|none|source|country|first|last|total|price|registration|vehicle|history|status|valid|until|from|odometer)(?![\p{L}\p{N}])/iu;
const DE_LABEL_WORDS = /(?<![\p{L}\p{N}])(und|der|die|das|mit|ohne|datum|kilometerstand|erstzulassung|fahrzeug|unbekannt|keine|zulassung|prüfung|gültig|bis)(?![\p{L}\p{N}])/iu;
const ET_LABEL_WORDS = /(?<![\p{L}\p{N}])(ja|ning|kuupäev|läbisõit|ülevaatus|registreerimine|sõiduk|omanik|kehtiv|kuni|tehnoülevaatus)(?![\p{L}\p{N}])/iu;
const DA_LABEL_WORDS = /(?<![\p{L}\p{N}])(og|med|uden|dato|kilometerstand|syn|registrering|køretøj|ejer|gyldig|indtil|godkendt)(?![\p{L}\p{N}])/iu;

function isLabelLike(e: El): boolean {
  if (/^h[1-6]$/.test(e.tag) || e.tag === "th" || e.tag === "dt" || e.tag === "caption" || e.tag === "legend") return true;
  return STANDALONE_CLASS.test(cls(e));
}

function inEquipmentOrOriginal(e: El): boolean {
  return hasAncestor(e, (a) => /(?:^|\s)pdf-(eqx|equip|aprik|eq-|oem-eq)|pdf-orig|original|pdf-cmt|pdf-report-comment|pdf-ai-|pdf-auction-desc|pdf-src-raw/i.test(cls(a)));
}

const PLACEHOLDER_EXACT =
  /^(undefined|null|nan|n\/a|n\.a\.|\[object object\]|invalid date|piem\.?|e\.g\.|tbd|todo|xxx|lorem ipsum|—|–|\(\)|\(\s*\)|0 ieraksti|0 ierakstu|0 records|0 записей|0 einträge)$/i;
const PLACEHOLDER_INNER =
  /\bundefined\b|\bnull\b(?!\s*(?:km|€))|\bNaN\b|\[object Object\]|Invalid Date|\(\s*\)|·\s*·|\s,(?!\d)|,,|\b0 (?:ieraksti|ierakstu|records|einträge)\b/;
/** Atdalītājs bloka sākumā / beigās vai divi pēc kārtas (tukša vērtība starp tiem). */
const SEPARATOR_EDGE = /^[·|/,;]|[·|/,;]$|·\s*·/;


/**
 * 04.12 (Nils): starpnieku / datu agregatoru vietņu nosaukumi un saites klienta PDF nekad netiek atklāti -
 * tikai vispārīgs datu tips («Zviedrijas reģistrs», «Izsoļu arhīvs»). Atļauti: autoDNA, carVertical, CARFAX,
 * CSDD, LTAB, oficiālā dīlera dati un valsts iestādes (Traficom, RDW, Regitra, Car-Pass). Kartējums - `client-source-names.ts`.
 */
export const CLIENT_INTERMEDIARY_SOURCE_RE =
  /car\.info|carinfo|biluppgifter|nummerplade|tjekbil|finnik|auchistory|bid\.cars|stat\.vin|statvin|autoistorija|checkcar|kfzgutachten|\bmnt\.ee|\blkf\.ee|eteenindus|vinaudit|carvx|poctac|autobid\.de\/|thecarapi|oneautoapi|outvin|\bcarstat\b|joj\.|speckr|vincheck|sovereignlookup/i;

/** «Nav datu» klienta PDF nedrīkst būt ar fona čipu (Nils 04.12). */
const NODATA_TEXT = /^(?:nav datu|no data|нет данных|keine daten)$/i;
const CHIP_CLASS = /(?:^|[-_\s])(?:chip|pill|badge|tag)(?:$|[-_\s])/i;

/** Angļu valodas vārdi, kuriem LV atskaitē nav vietas (izņemot aprīkojumu un oriģinālu iekavās). */
const EN_STRONG_WORDS =
  /(?<![\p{L}\p{N}-])(vehicle|registered|imported|exported|de-?registered|de-?registration|sale|used|repaired|owner|mileage|judgement|judgment|inspected|reported|insured|leasing|manufactured|purchase|emissions|pressure|adjusted|incorrectly|commercially|personal|abroad|structural|damage|reading|cannot|sufficient|information|available|reliable|reason|exported|passed|failed|beam|value|correct|first|time|traffic|private|company|individual|advertisement|assumed|change|ownership|ended|started|renewed|issued|title)(?![\p{L}\p{N}-])/iu;
const EN_STOPWORDS = /(?<![\p{L}\p{N}-])(the|of|and|with|for|not|was|has|been|from|this|that|there|are|is)(?![\p{L}\p{N}-])/iu;

function stripOriginalSegments(t: string): string {
  return t.replace(/\([^)]*\)/g, " ").replace(/["“”«»][^"“”«»]*["“”«»]/g, " ");
}

function isChartRoot(e: El): boolean {
  return e.tag === "svg" && /chart|spark|graph|grafik|mileage-svg|pdf-mh-svg|pdf-ml-/i.test(cls(e) + " " + (e.attrs["data-pdf-chart"] ?? ""));
}

function chartPointCount(svg: El): number {
  const attr = svg.attrs["data-pdf-chart-points"];
  if (attr != null && attr !== "") return Number(attr);
  let n = 0;
  walk(svg, (x) => {
    if (x.tag === "circle" || (x.tag === "rect" && /dot|pt|point/i.test(cls(x)))) n++;
  });
  return n;
}

const SECTION_CARD =
  /(?:^|\s)(pdf-src-zone|pdf-unified-mileage-zone|pdf-unified-incidents-zone|pdf-surface-card|pdf-source-section|pdf-card|pdf-block|pdf-section)(?:\s|$)/;

function isSaturatedColor(v: string): boolean {
  const s = v.trim().toLowerCase();
  let r: number, g: number, b: number;
  let m = s.match(/^#([0-9a-f]{3})$/);
  if (m) {
    [r, g, b] = m[1].split("").map((c) => parseInt(c + c, 16));
  } else if ((m = s.match(/^#([0-9a-f]{6})/))) {
    r = parseInt(m[1].slice(0, 2), 16);
    g = parseInt(m[1].slice(2, 4), 16);
    b = parseInt(m[1].slice(4, 6), 16);
  } else if ((m = s.match(/^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/))) {
    [r, g, b] = [Number(m[1]), Number(m[2]), Number(m[3])];
  } else {
    return /^(red|green|blue|orange|crimson|darkred|firebrick|tomato|teal|purple)$/.test(s);
  }
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  // Pelēkie / slāneklis (zils nokrāsa līdz ~40) nav «krāsaini burti».
  return max - min > 48;
}

/** Lints vienam atskaites HTML. `lang` - atskaites valoda (neiztulkoto tekstu pārbaudei). */
export function lintClientReportPdfHtml(html: string, lang: "lv" | "en" | "ru" | "de" = "lv"): PdfLintFinding[] {
  const root = parsePdfHtml(html);
  const out: PdfLintFinding[] = [];
  const push = (rule: PdfLintRule, text: string, e: El) => out.push({ rule, text: text.slice(0, 140), where: where(e) });

  walk(root, (e) => {
    if (SKIP_CONTENT.has(e.tag)) return;
    if (hasAncestor(e, (a) => a.attrs["data-pdf-lint"] === "off")) return;
    // Teksta mezgli, ko šķir tikai iekļautais elements (span / b ...), ir viens teksts: «A<span> - piebilde</span>, B» nav «A , B».
    let own = "";
    let gap = "";
    for (const k of e.kids) {
      if (k.t === "text") {
        own += (own ? gap : "") + k.v;
        gap = "";
      } else gap = INLINE_TAGS.has(k.tag) ? gap : " ";
    }
    own = norm(own);

    // Nezināma valsts klientam nav pieļaujama (kartītē, laika joslā, īpašnieku blokā).
    if (own && UNKNOWN_COUNTRY_TEXT.test(own) && !inEquipmentOrOriginal(e)) push("unknown-country", own, e);


    // Starpnieku avotu nosaukumi un saites klientam (Nils 04.12).
    if (!hasAncestor(e, (a) => a.tag === "svg")) {
      const attrText = [e.attrs.href, e.attrs.src, e.attrs["aria-label"], e.attrs.title, e.attrs.alt]
        .filter((x): x is string => typeof x === "string" && !/^data:/.test(x))
        .join(" ");
      const leak = (own && CLIENT_INTERMEDIARY_SOURCE_RE.exec(own)) || CLIENT_INTERMEDIARY_SOURCE_RE.exec(attrText);
      if (leak) push("source-leak", leak[0] + ": " + (own || attrText), e);
    }

    // Iekšēja norāde operatoram (26.12: «10 (Skat. RAW)» klienta PDF).
    if (own && CLIENT_INTERNAL_NOTE_RE.test(own)) push("internal-note", own, e);

    // «Nav datu» ar fona čipu.
    if (own && NODATA_TEXT.test(own) && CHIP_CLASS.test(cls(e))) {
      push("nodata-chip", own, e);
    }

    // Angļu teksts LV atskaitē (laika joslas, tabulu šūnas, kartītes).
    if (
      lang === "lv" &&
      own &&
      !inEquipmentOrOriginal(e) &&
      !hasAncestor(e, (a) => a.tag === "a" || a.tag === "svg" || /(?:^|\s)(?:pdf-svc-place|pdf-life-card__sub|pdf-top6__model|pdf-dealer-cover__model|pdf-svc-works)(?:\s|$)/.test(cls(a)))
    ) {
      const t = stripOriginalSegments(own);
      // Marku / modeļu / uzņēmumu nosaukumi lielajiem burtiem («LAND ROVER DEALER») nav tulkojami.
      if (/\p{L}{3}/u.test(t) && t.length <= 400 && t !== t.toLocaleUpperCase("lv")) {
        const strong = EN_STRONG_WORDS.exec(t);
        const stops = (t.match(new RegExp(EN_STOPWORDS.source, "giu")) ?? []).length;
        // Viens EN vārds īsā virsrakstā vai vairāki vārdi / stopvārdi garākā tekstā.
        const words = t.split(/\s+/).filter(Boolean).length;
        if (strong && !LV_DIACRITIC.test(t) && (words <= 6 || stops >= 1)) push("english-text", own, e);
        else if (stops >= 2 && !LV_DIACRITIC.test(t)) push("english-text", own, e);
      }
    }

    // Garās defises / mīnusa zīme jebkurā redzamajā tekstā (arī svg).
    if (own && /[‒–—―−]/.test(own)) push("long-dash", own, e);

    // Aizpildītāji
    if (own) {
      const full = norm(textOf(e));
      if (PLACEHOLDER_EXACT.test(own)) push("placeholder", own, e);
      else if (PLACEHOLDER_INNER.test(own) && !inEquipmentOrOriginal(e) && !/^https?:/.test(own)) push("placeholder", own, e);
      else if (
        own === "-" &&
        full === "-" &&
        (e.tag === "dd" ||
          (e.tag === "td" &&
            e.parent?.kids.filter((k) => k.t === "el" && k.tag === "td").length === 2 &&
            hasAncestor(e, (a) => a.tag === "table" && /pdf-v1-kv(?!--)/.test(cls(a)) && !/--/.test(cls(a)))))
      ) {
        push("placeholder", "- (tukša vērtība)", e);
      }
    }

    // Atdalītāji bloka malās («· 04.12.2026» bez kreisās daļas, «a · · b»)
    if ((BLOCK_TAGS.has(e.tag) && e.tag !== "svg" && e.tag !== "#root") && e.kids.some((k) => k.t === "text" && norm(k.v))) {
      const full = norm(textOf(e));
      if (full && SEPARATOR_EDGE.test(full) && !inEquipmentOrOriginal(e)) push("placeholder", full, e);
    }

    // Mazais sākuma burts
    if (own && lowercaseStartText(e)) push("lowercase-start", norm(textOf(e)), e);

    // Neiztulkotas etiķetes
    if (own && isLabelLike(e) && !inEquipmentOrOriginal(e)) {
      const t = norm(textOf(e));
      // Adreses / uzņēmumu nosaukumi («Bosch Car Service, Lundborgvej 8, 8800 Viborg») nav tulkojami.
      const isAddress = /,/.test(t) && /\d/.test(t);
      if (t.split(" ").length <= 8 && !/^[\d\s.,:/%+()-]+$/.test(t) && !isAddress) {
        if (lang !== "lv") {
          if (LV_DIACRITIC.test(t) || LV_LABEL_WORDS.test(t)) push("untranslated", t, e);
        } else if (!/^[A-Z0-9 .,&/+()-]+$/.test(t) || t.length > 3) {
          const words = t.replace(/\(.*?\)/g, " ");
          if (EN_LABEL_WORDS.test(words) || DE_LABEL_WORDS.test(words) || ET_LABEL_WORDS.test(words) || DA_LABEL_WORDS.test(words)) {
            // Īpašvārdi (avotu nosaukumi lielajiem burtiem, «CARFAX History») nav tulkojami.
            if (!/^[A-Z0-9 .&-]+$/.test(t) && !/\b(CARFAX|AutoDNA|carVertical|OneAuto|Outvin|AUTO1|Autobid|Openlane|BCA|Copart)\b/.test(t)) {
              push("untranslated", t, e);
            }
          }
        }
      }
    }

    // Inline krāsaini burti / kreisās joslas
    const style = e.attrs.style ?? "";
    if (style) {
      const color = style.match(/(?:^|;)\s*color\s*:\s*([^;]+)/i);
      if (color && isSaturatedColor(color[1]) && norm(textOf(e)) && !hasAncestor(e, (a) => a.tag === "svg")) {
        push("colored-text", `${norm(textOf(e))} (${color[1].trim()})`, e);
      }
      const bl = style.match(/border-left\s*:\s*([^;]+)/i);
      if (bl && /([2-9]|\d{2,})px/.test(bl[1]) && !/none|transparent/.test(bl[1])) push("left-bar", bl[1], e);
    }

    // Grafiki ar < 2 punktiem
    if (isChartRoot(e)) {
      const n = chartPointCount(e);
      if (n < 2) push("chart-few-points", `${cls(e)} (${n})`, e);
    }

    // Tukši bloki / tikai virsraksts
    if (SECTION_CARD.test(cls(e))) {
      const heads: El[] = [];
      walk(e, (x) => {
        if (/^h[1-4]$/.test(x.tag) || /pdf-sec-head|pdf-sub\b|pdf-subhead/.test(cls(x))) heads.push(x);
      });
      const all = norm(textOf(e));
      let headText = "";
      for (const h of heads) {
        if (!hasAncestor(h.parent!, (a) => heads.includes(a))) headText += norm(textOf(h));
      }
      let media = false;
      walk(e, (x) => {
        if (x.tag === "img" || (x.tag === "svg" && !hasAncestor(x, (a) => /ico|head/.test(cls(a))))) media = true;
      });
      const body = all.replace(/\s/g, "").length - headText.replace(/\s/g, "").length;
      if (!media && body <= 0) push("empty-block", all || cls(e), e);
    }

    // Kartītes galvenā vērtība vienā rindā
    if (
      CARD_VALUE_CLASS.test(cls(e)) ||
      (e.tag === "b" && e.parent && /(?:^|\s)pdf-svc-summary__cell(?:\s|$)/.test(cls(e.parent)))
    ) {
      const v = norm(textOf(e));
      // Kompaktā vērtība (mazāks fonts, piem. «12 g. 11 mēn. · 240 865 km») drīkst būt līdz 28 zīmēm.
      // 1. lapas kartītes ir platākas (2 kolonnas no 8) - līdz 22 zīmēm vienā rindā.
      const max = /pdf-svc-summary__v--compact/.test(cls(e))
        ? 28
        : /pdf-top6-card__v|pdf-csddx-kpi-big--long/.test(cls(e))
          ? 24
          : CARD_VALUE_MAX;
      if (v.length > max) push("card-value-long", v, e);
    }

    // Tukši virsraksti
    if (/^h[1-6]$/.test(e.tag) && !norm(textOf(e))) push("empty-block", `<${e.tag}> bez teksta`, e);

    // Dublikāti: vienādas rindas vienā tabulā / etiķešu blokā
    if (e.tag === "tbody" || e.tag === "table" || /kv(?:\s|$|-)|pdf-v1-kv\b/.test(cls(e))) {
      const rows = e.kids.filter((k): k is El => k.t === "el" && (k.tag === "tr" || /row|pair|item/.test(cls(k))));
      const seen = new Set<string>();
      const seenValues = new Set<string>();
      for (const r of rows) {
        const t = norm(textOf(r));
        if (!t || t.length < 3) continue;
        if (seen.has(t)) push("duplicate", t, r);
        seen.add(t);
        // Etiķešu tabula: tas pats garais fakts zem divām etiķetēm («Ierobežojumi» un «Piezīmes»).
        const cells = r.kids.filter((k): k is El => k.t === "el" && k.tag === "td");
        if (cells.length === 2 && e.tag === "tbody" && /pdf-v1-kv(?!--)/.test(cls(e.parent ?? e))) {
          const v = norm(textOf(cells[1]!)).toLocaleLowerCase("lv").replace(/[.]+$/, "");
          if (v.length > 12 && seenValues.has(v)) push("duplicate", `${norm(textOf(cells[0]!))}: ${v}`, r);
          seenValues.add(v);
        }
      }
    }
  });
  return out;
}

const DASH_LIKE = /[\u2012\u2013\u2014\u2015\u2212]/g;

/**
 * Gatavā atskaites HTML teksta tīrīšana (pēdējais solis pēc tulkojuma): katra etiķete / šūna / čips sākas ar
 * lielo burtu (Sentence case, arī piegādātāju datiem «pirmā reģistrācija», «tūkst. km»), garās defises un
 * mīnusa zīme (– — −) -> «-». Teksts `<script>` / `<style>` un saitēs netiek mainīts.
 */
export function applyPdfTextNormalization(html: string): string {
  const root = parsePdfHtml(html);
  const edits: { pos: number; from: string; to: string }[] = [];
  const colorStyles = new Set<string>();
  walk(root, (e) => {
    if (SKIP_CONTENT.has(e.tag) || e.tag === "a") return;
    if (hasAncestor(e, (a) => a.attrs["data-pdf-lint"] === "off")) return;
    for (const k of e.kids) {
      if (k.t === "text" && DASH_LIKE.test(k.raw)) {
        DASH_LIKE.lastIndex = 0;
        edits.push({ pos: k.pos, from: k.raw, to: k.raw.replace(DASH_LIKE, "-") });
      }
      DASH_LIKE.lastIndex = 0;
    }
    const first = lowercaseStartText(e);
    if (!first) return;
    const i = first.raw.search(/\S/);
    if (i < 0 || first.raw[i] === "&") return;
    const ch = first.raw[i]!;
    const up = ch.toLocaleUpperCase("lv");
    if (up === ch || up.length !== 1) return;
    const pending = edits.find((x) => x.pos === first.pos);
    if (pending) pending.to = pending.to.slice(0, i) + up + pending.to.slice(i + 1);
    else edits.push({ pos: first.pos, from: first.raw, to: first.raw.slice(0, i) + up + first.raw.slice(i + 1) });
  });
  // Krāsaini burti no admina bagātinātā teksta redaktora (style="color:#ef4444", <font color>) - PDF tikai melns /
  // pelēks teksts (Nila likums); fons, svg un ikonas netiek aiztikti.
  walk(root, (e) => {
    if (e.tag === "svg" || hasAncestor(e, (a) => a.tag === "svg")) return;
    const style = e.attrs.style;
    if (!style || !/(?:^|;)\s*color\s*:/i.test(style)) return;
    const m = style.match(/(?:^|;)\s*color\s*:\s*([^;]+)/i);
    if (!m || !isSaturatedColor(m[1]!)) return;
    colorStyles.add(m[1]!.trim());
  });
  if (edits.length === 0 && colorStyles.size === 0) return html;
  edits.sort((a, b) => a.pos - b.pos);
  let out = "";
  let at = 0;
  for (const x of edits) {
    if (x.pos < at || html.slice(x.pos, x.pos + x.from.length) !== x.from) continue;
    out += html.slice(at, x.pos) + x.to;
    at = x.pos + x.from.length;
  }
  out += html.slice(at);
  if (colorStyles.size === 0) return out;
  // Tikai `style` atribūtos (ne CSS blokos): «color:#ef4444» -> noņemts.
  return out.replace(/(<(?!svg|path|circle|rect|line|text)[a-z][a-z0-9]*\b[^>]*?\sstyle=")([^"]*)(")/gi, (all, a: string, st: string, z: string) => {
    const cleaned = st.replace(/(^|;)\s*color\s*:\s*([^;]+);?/gi, (d, pre: string, v: string) =>
      colorStyles.has(v.trim()) ? pre : d,
    );
    return cleaned === st ? all : `${a}${cleaned}${z}`;
  }).replace(/<font\b([^>]*?)\scolor="[^"]*"/gi, "<font$1");
}

/** Visu `<style>` bloku saturs no gatavā HTML (CSS lintam). */
export function extractPdfStyleCss(html: string): string {
  return [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join("\n");
}

/** Atradumu skaits pa kategorijām (atskaitei / testam). */
export function countPdfLintFindings(findings: PdfLintFinding[]): Record<PdfLintRule, number> {
  const c = Object.fromEntries(PDF_LINT_RULES.map((r) => [r, 0])) as Record<PdfLintRule, number>;
  for (const f of findings) c[f.rule]++;
  return c;
}

/**
 * CSS lints: krāsaini burti (`color:` ar piesātinātu toni teksta elementiem) un kreisās vertikālās joslas
 * (`border-left` ≥ 2px). Fona / svg krāsas (fill, stroke, background) netiek skaitītas.
 * Atļautie izņēmumi: logo «VIN» un saites (`a`).
 */
export function lintClientReportPdfCss(css: string): PdfLintFinding[] {
  const out: PdfLintFinding[] = [];
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const re = /([^{}@]+)\{([^{}]*)\}/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(clean))) {
    const sel = norm(m[1]);
    const body = m[2];
    // Ikonas (svg currentColor), logo «VIN», punkti / joslas (fons, nevis burti) netiek skaitīti.
    if (/(^|,|\s)(svg|path|circle|rect|line|polyline)\b|logo|wordmark|__vin|brand-vin|(?:^|[\s,>+~])a(?=[\s:.,\[#>]|$)|::?(?:marker)|\.pdf-src-dot|fill|ico|__ic\b|-ic\b/i.test(sel)) continue;
    if (/nodata|ah-gray/.test(sel) && /(?:^|;)\s*background(?:-color)?\s*:\s*(?!none|transparent|inherit)[^;]+/i.test(body) && !/(?:^|[\s,])\.pdf-svc-(?:km|empty)--nodata/.test(sel)) {
      out.push({ rule: "nodata-chip", text: `${sel} { background }`, where: "css" });
    }
    for (const d of body.split(";")) {
      const [p, ...rest] = d.split(":");
      const prop = (p ?? "").trim().toLowerCase();
      const val = rest.join(":").replace(/!important/g, "").trim();
      if (prop === "color" && isSaturatedColor(val)) out.push({ rule: "colored-text", text: `${sel} { color:${val} }`, where: "css" });
      if ((prop === "border-left" || prop === "border-left-width") && /([2-9]|\d{2,})px/.test(val) && !/none|transparent/.test(val)) {
        out.push({ rule: "left-bar", text: `${sel} { ${prop}:${val} }`, where: "css" });
      }
    }
  }
  return out;
}
