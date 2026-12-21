/**
 * AutoDNA / CarVertical „Laikposma ieraksti”: sludinājuma, izsoles un
 * vēsturiskās cenas rindas. Tās rāda, kur auto tika reklamēts, ne to,
 * kur tas bija reģistrēts vai fiziski atradās.
 */

const LISTING_RECORD_RE =
  /sludināj|pārdošan[aā]i?\s+piedāv|piedāvāt\w*\s+pārdošan|izlikts\s+pārdošan|piedāvātas\s+automašīn|offered\s+for\s+sale|izsol[eē]|auction|listed\s+for\s+sale|advertis|vēsturisk[āa]\s+cen|historical\s+price|tirgus\s+cen|d[īi]lera\s+piedāv|market\s+(?:value|listing)|vehicle\s+value|novērtēt[āa]\s+cen|listing\s+price|sale\s+price|pēdēj[āa]\s+zinām[āa]\s+pārdošanas\s+cen/i;

export const VENDOR_TIMELINE_LISTING_AI_NOTE =
  "sludinājuma/tirgus ieraksts, NAV reģistrācija vai fiziska valsts maiņa";

export function isVendorTimelineListingRecord(description: string): boolean {
  return LISTING_RECORD_RE.test(description);
}

/** PDF kājenes / paskaidrojumu marķieri, kas nedrīkst nonākt laikposma notikuma aprakstā. */
const TIMELINE_FOOTER_RE =
  /\s*(?:VIN\s+numurs\s*:|[ĢG]ener[ēe][šs]anas\s+datums|Der[īi]guma\s+termi[ņn][šs]|[ŠS]aj[āa]\s+PDF\s+atskait[ēe]|Lai\s+ieg[ūu]tu\s+jaun[āa]ko\s+un\s+deta[ļl]iz[ēe]t[āa]ko)/i;

const TIMELINE_LISTING_TITLE_RE = /^(Izlikts\s+p[āa]rdo[šs]an[āa]|Sludin[āa]jums)(?![\p{L}])/iu;

const TIMELINE_DESCRIPTION_MAX = 240;

/** CarVertical paskaidrojuma teikumu sākumi, kas PDF tekstā mēdz pielipt virsrakstam bez atstarpes. */
const VENDOR_ESSAY_START = "(?:Šim|Šī|Šis|Mēs|Taču|Spēkrats|Ieskaties)";
const GLUED_ESSAY_RE = new RegExp(`(\\p{Ll}{2,})(?=${VENDOR_ESSAY_START}\\s)`, "gu");
const ESSAY_AFTER_TITLE_RE = new RegExp(
  `^(.{2,80}?)[.:]?\\s+(?:(?:Šim|Šī|Šis)\\s+transportl|Mēs\\s+atradām|Ieskaties\\s+sadaļā|Taču\\s|Spēkrats\\s)`,
  "u",
);

/**
 * 17.12 (Nils, BMW 530d): «Nenokārtoja tehnisko apskatiŠim transportlīdzeklim ir fiksēta nenokārtota apskate. Tas var
 * būt noticis neizietu» - PDF rindas salīmētas bez atstarpes un paskaidrojums nogriezts. Atdala salīmētos teikumus un
 * atstāj tikai notikuma virsrakstu (paskaidrojums ir avota šablona teksts, ne fakts par auto).
 */
export function tidyVendorTimelineEssay(raw: string): string {
  let t = raw.replace(/\s+/g, " ").trim();
  if (!t) return t;
  t = t.replace(GLUED_ESSAY_RE, "$1. ").replace(/\bkašis\b/gu, "ka šis");
  const essay = t.match(ESSAY_AFTER_TITLE_RE);
  if (essay?.[1]) t = essay[1].replace(/[.:]+$/, "").trim();
  return t;
}

/**
 * Notīra laikposma notikuma aprakstu: «Izlikts pārdošanā» paliek tikai nosaukums (datums/km/valsts ir savos laukos),
 * nogriež PDF kājeni («VIN numurs:», «Ģenerēšanas datums», «Derīguma termiņš», «Šajā PDF atskaitē…») un garumu.
 */
export function cleanVendorTimelineDescription(raw: string): string {
  let t = tidyVendorTimelineEssay(raw);
  const footer = t.search(TIMELINE_FOOTER_RE);
  if (footer === 0) return "";
  if (footer > 0) t = t.slice(0, footer).trim();
  const listing = t.match(TIMELINE_LISTING_TITLE_RE);
  if (listing) {
    const rest = t.slice(listing[0].length).trim();
    // Paskaidrojums («Balstoties uz sludinājuma datiem…», «Reizēm valsts…») nav notikuma daļa.
    if (/^(?:[:.\-]\s*)?(?:Balstoties|Reiz[ēe]m|Šis|Šī|Sp[ēe]krats)/i.test(rest)) return listing[0];
  }
  if (t.length > TIMELINE_DESCRIPTION_MAX) {
    const cut = t.slice(0, TIMELINE_DESCRIPTION_MAX);
    const sentence = cut.lastIndexOf(". ");
    t = (sentence > 40 ? cut.slice(0, sentence) : cut.replace(/\s+\S*$/, "")).replace(/[.:,;]+$/, "").trim();
  }
  return t;
}
