/**
 * LIKUMS (Nils 01.01.2027): «Ja mēs nespējam … noteikt precīzi ražotāja noteikto intervālu ar augstu ticamību, tad mēs šo
 * opciju nedrīkstam nemaz norādīt un atstājam tikai faktu konstatēšanu un intervālu grafiku bez sava komentāra, kas ir
 * pareizi un kas nav.»
 *
 * Šis fails no eļļas teksta izņem visu, kas bez pierādīta ražotāja intervāla nav pamatots: pašu intervālu, «iekļaujas»,
 * «pārsniedz», «praktiski atbilst», «regulāri». Fakti (skaits, datumi, km, periodi bez ierakstiem) paliek. Strādā ar
 * vienkāršu tekstu un HTML, LV / EN / RU / DE - arī tekstam, kas uzrakstīts un saglabāts pirms šī likuma.
 * Vai intervāls ir pierādīts, nosaka `resolveOilIntervalOemWithSource`. Tīrs fails.
 */

/** AI norādījums, ja intervāls nav pierādīts (rezultātu vienalga pārbauda un attīra kods zemāk). */
export const OIL_OEM_UNPROVEN_RULE =
  "RAŽOTĀJA EĻĻAS INTERVĀLS šim auto NAV PIERĀDĪTS - to NEMIN VISPĀR: ne skaitli, ne «nav zināms», ne «Longlife / CBS». NEVĒRTĒ: nekādu «pārsniedz», «iekļaujas», «atbilst», «par garu», «regulāri», «savlaicīgi». Tikai fakti no ierakstiem: cik maiņu, kad, pie kāda nobraukuma, cik km un mēnešu starp tām, kurā laikā ierakstu nav.";

/** Vērtējuma palīgteikums pie fakta: «Starp tām ir 28 000 km, kas pārsniedz ražotāja noteikto intervālu» -> fakts paliek. */
const JUDGEMENT_CLAUSE_RES: readonly RegExp[] = [
  /,?\s*(?:\(\s*)?pārsniegums\s+(?:par|ir)\s+[\d\s ]+km\s*(?=\))\)?/giu,
  /,?\s*(?:kas|un\s+tas|tas)\s+(?:[\p{L}]+\s+){0,3}?(?:iekļaujas|atbilst|pārsniedz|neiekļaujas|neatbilst|nepārsniedz)\s+(?:[\p{L}]+\s+){0,2}?ražotāja[^.!?<;]*/giu,
  /,?\s*which\s+(?:[a-z]+\s+){0,3}?(?:is\s+within|matches|exceeds|is\s+longer\s+than|corresponds\s+to)\s+the\s+manufacturer[^.!?<;]*/giu,
  /,?\s*что\s+(?:[\p{L}]+\s+){0,4}?(?:укладывается|соответствует|превышает)[^.!?<;]*производител[^.!?<;]*/giu,
  /,?\s*das\s+(?:liegt|entspricht|überschreitet)[^.!?<;]*Hersteller[^.!?<;]*/giu,
];

/** Teikums nosauc ražotāja intervālu vai vērtē pret to. */
const OEM_INTERVAL_RES: readonly RegExp[] = [
  /(?<!\p{L})(?:ražotāj\p{L}*|rūpnīc\p{L}*|OEM)(?!\p{L})[^.!?]*(?<!\p{L})(?:interv|noteikt|ieteik|norm)\p{L}*/iu,
  /(?<!\p{L})(?:interv|norm)\p{L}*[^.!?]*(?<!\p{L})(?:ražotāj\p{L}*|rūpnīc\p{L}*|OEM)(?!\p{L})/iu,
  /(?<!\p{L})(?:long\s?-?life|CBS|ASSYST)(?!\p{L}|\s*-?\s*0?4)[^.!?]*(?:interv|režīm|maksim)/iu,
  /(?<!\p{L})(?:main[īi]g|elast[īi]g)\p{L}*\s+(?:apkop\p{L}*\s+|servisa\s+|eļļas\s+maiņas\s+)?interv\p{L}*/iu,
  /(?:noteikt|ieteikt|ieteicam|paredzēt|pieļaujam)\p{L}*\s+(?:eļļas\s+(?:maiņas\s+)?|apkopes\s+|servisa\s+)?interv\p{L}*/iu,
  /manufacturer(?:'s|’s)?[^.!?]*\binterval|\binterval[^.!?]*manufacturer|variable service interval/iu,
  /интервал\p{L}*[^.!?]*производител|производител\p{L}*[^.!?]*интервал|изменяем\p{L}*\s+интервал/iu,
  /Hersteller(?:s|n)?(?:-?\s?intervall|[^.!?]*intervall)|intervall[^.!?]*Hersteller|variables?\s+Serviceintervall/iu,
];

/** «pārsniedz» / «pārsniegts» par intervālu arī bez vārda «ražotājs» (bez normas nav ar ko salīdzināt). */
const EXCEEDS_RES: readonly RegExp[] = [
  /interv\p{L}*[^.!?]*(?<!\p{L})(?:ne)?(?:pārsnie|iekļauj)\p{L}*|(?<!\p{L})(?:ne)?(?:pārsnie|iekļauj)\p{L}*[^.!?]*interv\p{L}*/iu,
  /\bintervals?\b[^.!?]*\b(?:exceed|overrun)|\bexceed\w*[^.!?]*\binterval/iu,
  /интервал\p{L}*[^.!?]*превыш|превыш\p{L}*[^.!?]*интервал/iu,
  /intervall\p{L}*[^.!?]*überschr|überschr\p{L}*[^.!?]*intervall/iu,
];

/**
 * Vērtējums pret normu bez vārda «intervāls» un mūsu pašu «pareizie» km (atrasts 284 īstos saglabātos tekstos 01.01.2027).
 */
const STANDARD_RES: readonly RegExp[] = [
  /(?<!\p{L})ražotāj\p{L}*\s+(?:paredz|nosaka|prasa|prasīb|pieļaut|pieļauj|robež|grafik|reglament|plān(?!ot))\p{L}*|(?<!\p{L})(?:nosaka|paredz|pieļauj)\s+ražotāj\p{L}*/iu,
  /(?<!\p{L})(?:atbilst|atbilstoš|iekļauj|iekļāv|pārsnie|nepārsnie)\p{L}*[^.!?]*(?<!\p{L})(?:robež|limit|slieksn|distanc|reglament|nosacījum|standart|sliekšņ|ierobežojum|prasīb|grafik|norm)\p{L}*/iu,
  /(?<!\p{L})(?:limit|robež)\p{L}*[^.!?]*(?<!\p{L})(?:ne)?pārsnie\p{L}*|ražotāj\p{L}*\s+(?:maksimāl|bāzes|standart)\p{L}*|(?<!\p{L})pārsniegum\p{L}*/iu,
  /(?<!\p{L})(?:pieļaujam|pieļauj|optimāl|atbilstošāk)\p{L}*[^.!?]*|[^.!?]*(?<!\p{L})ir\s+pieļaujam\p{L}*/iu,
  /(?<!\p{L})(?:ieteic|ieteikt|rekomend|praktisk|griest)\p{L}*[^.!?]*\d[\d\s ]*(?:-\s?\d[\d\s ]*)?km|(?<!\p{L})lab[su]\s+rādītāj\p{L}*/iu,
  /(?<!\p{L})(?:regulāri|savlaicīgi|laikus|laicīgi)\s+un\s|(?<!\p{L})un\s+(?:regulāri|savlaicīgi|laikus|laicīgi)(?!\p{L})|(?<!\p{L})veikt\s+(?:regulāri|savlaicīgi|laikus|laicīgi)(?!\p{L})/iu,
];
/** Šie vārdi ir vērtējums tikai teikumā par eļļu / apkopi / intervāliem. */
const OIL_CONTEXT_RE = /(?<!\p{L})(?:eļļ|apkop|apkalpo|maiņ|interv|posm|veikt|mēne|limit|robež|cikl|dzinēj|assyst|ražotāj)\p{L}*/iu;

/** Cits mezgls (kārbas eļļa, siksna, bremžu šķidrums) - tā intervāls nav dzinēja eļļas intervāls. */
const OTHER_COMPONENT_RE =
  /(?<!\p{L})(?:kārb|pārnesumkārb|ātrumkārb|dsg|haldex|sadales\s+kārb|reduktor|diferenciāļ|bremž|dzesē|siksn|zobsiksn|svec|akumulator|adblue)\p{L}*|gearbox|transmission fluid|brake fluid|timing belt|короб|ремн|тормозн|Getriebe|Zahnriemen|Bremsflüssigkeit/iu;

/** «Šīs maiņas ir ražotāja plānotās apkopes …» ir fakts par ierakstu, nevis norma. */
const SCHEDULE_FACT_RE = /ražotāja\s+plānot\p{L}*\s+apkop|scheduled manufacturer service|плановые обслуживания производителя|planmäßige Herstellerwartung/iu;

/** Atruna «Tas nenozīmē, ka eļļas maiņa nav veikta …» - jēga ir tikai aiz teikuma par periodu bez maiņas. */
const NOT_SKIPPED_RE =
  /^\s*(?:Tas\s+nenozīmē|This\s+does\s+not\s+mean|Это\s+не\s+означает|Das\s+bedeutet\s+nicht)(?!\p{L})/iu;
const ABSENCE_RE =
  /(?:nav|netika|trūkst)[^.!?]*(?:norādīt|fiksēt|ierakst|redzam)|ierakst\p{L}*[^.!?]*\bnav\b|no\s+(?:further\s+)?(?:engine\s+)?oil\s+change\s+is\s+recorded|no\s+records|не\s+указана|записей[^.!?]*нет|kein\p{L}*\s+(?:weiterer\s+)?Ölwechsel|keine\s+Einträge/iu;

const QUALITY_ADVERB_RE = /\s+(?:regulāri|savlaicīgi|laikus|laicīgi)(?!\p{L})/giu;

/** «regulāras un konsekventas eļļas maiņas» -> «eļļas maiņas». */
const QUALITY_ADJECTIVE_RE =
  /(?<!\p{L})(?:regulār|konsekvent)\p{L}*\s+(?:un\s+(?:regulār|konsekvent)\p{L}*\s+)?(?=(?:dzinēja|eļļas|motoreļļas|apkop\p{L}*)(?!\p{L}))/giu;

/** Virsraksts sola vērtējumu, kura vairs nav. */
const HEADING_FIXES: readonly [RegExp, string][] = [
  [/\s+un\s+(?:to\s+)?atbilstība(?!\p{L})/giu, ""],
  [/Intervālu\s+(?:ne)?atbilstība/giu, "Intervāli"],
  [/\s+un\s+ražotāja\s+standarts/giu, ""],
  [/Salīdzinājums\s+ar\s+normu\s+un\s+datu\s+pārrāvums/giu, "Datu pārrāvums"],
  [/Regulāro\s+apkopju/gu, "Apkopju"],
];

const strip = (s: string) => s.replace(/<[^>]+>/g, " ").replace(/&nbsp;| /g, " ").replace(/\s+/g, " ").trim();

/** «…, kas pārsniedz ražotāja noteikto intervālu» -> paliek tikai fakts pirms komata. */
export const trimOemJudgementClauses = (text: string): string => JUDGEMENT_CLAUSE_RES.reduce((t, re) => t.replace(re, ""), text);

export function isUnprovenOemOilSentence(sentence: string): boolean {
  const s = strip(sentence);
  if (!s || OTHER_COMPONENT_RE.test(s) || SCHEDULE_FACT_RE.test(s) || NOT_SKIPPED_RE.test(s)) return false;
  return (
    OEM_INTERVAL_RES.some((re) => re.test(s)) ||
    EXCEEDS_RES.some((re) => re.test(s)) ||
    (OIL_CONTEXT_RE.test(s) && STANDARD_RES.some((re) => re.test(s)))
  );
}

/** Teikumu robeža: pieturzīme (+ inline tagi) + atstarpe + lielais burts; «24 mēn. (DECA)» un «24 mēn. vai» nedala. */
const SENTENCE_SPLIT_RE = /(?<=[.!?](?:<\/?(?:b|strong|em|i|u|span)(?:\s[^>]*)?>)*)(?:\s|&nbsp;)+(?=(?:<[^>]+>)*[\p{Lu}„"«])/u;
const BLOCK_SEPARATOR_RE = /(<br\s*\/?>|<\/?(?:p|div|ul|ol|li|h[1-6])(?:\s[^>]*)?>|\n)/iu;

const isHeading = (plain: string) => plain.length > 0 && plain.length <= 90 && !/[.!?:;]$/.test(plain);

/** Inline tagi no izmestā teikuma paliek, lai HTML paliktu līdzsvarots. */
const inlineTags = (s: string) => (s.match(/<[^>]+>/g) ?? []).join("");

/** Izņem nepierādīto ražotāja intervālu un visus vērtējumus pret to; faktus nemaina. Idempotents. */
export function stripUnprovenOemFromOilText(text: string): string {
  if (!(text ?? "").trim()) return text ?? "";
  const parts = text.split(BLOCK_SEPARATOR_RE);
  let changed = false;
  let lastKept = "";
  const emptied = new Set<number>();
  /** «(B57 D30 A, CBS)» savā rindā zem izņemtās ražotāja rindas. */
  const orphan = (i: number, part: string): boolean => {
    if (!/^\([^()]*(?:\([^()]*\)[^()]*)*\)\.?$/.test(strip(part))) return false;
    let j = i - 2;
    while (j >= 0 && !strip(parts[j]!)) j -= 2;
    return j >= 0 && emptied.has(j);
  };
  const out = parts.map((part, i) => {
    if (i % 2 === 1 || !strip(part)) return part;
    if (isHeading(strip(part))) {
      // Virsraksts «Ražotāja intervāls».
      if (!isUnprovenOemOilSentence(part) && !/^ražotāja\s+interv\p{L}*$/iu.test(strip(part)) && !orphan(i, part)) {
        const fixed = HEADING_FIXES.reduce((t, [re, to]) => t.replace(re, to), part);
        if (fixed !== part) changed = true;
        return fixed;
      }
      changed = true;
      emptied.add(i);
      return inlineTags(part);
    }
    const cur = trimOemJudgementClauses(part).replace(QUALITY_ADJECTIVE_RE, "");
    let prevBad = false;
    const kept = cur.split(SENTENCE_SPLIT_RE).map((sentence, si) => {
      const s = isUnprovenOemOilSentence(sentence) ? sentence : sentence.replace(QUALITY_ADVERB_RE, "");
      const plain = strip(s);
      const loose = si === 0 ? orphan(i, s) : prevBad && /^\([^()]*\)\.?$/.test(plain);
      const bad = loose || isUnprovenOemOilSentence(s) || (NOT_SKIPPED_RE.test(plain) && !ABSENCE_RE.test(lastKept));
      prevBad = bad;
      if (bad) return { text: inlineTags(s), keep: false };
      if (plain) lastKept = plain;
      return { text: s, keep: true };
    });
    const next = kept.filter((k) => k.text).map((k) => k.text).join(" ").trim();
    if (next === part.trim() && kept.every((k) => k.keep)) return part;
    changed = true;
    if (!strip(next)) emptied.add(i);
    return next;
  });
  if (!changed) return text;

  // Virsraksts, kam izņemts viss teksts, pazūd līdz ar to.
  const content = out.map((p, i) => ({ i, plain: strip(p), was: strip(parts[i] ?? "") })).filter((x) => x.i % 2 === 0 && x.was);
  for (let k = 0; k < content.length; k += 1) {
    if (!isHeading(content[k]!.plain)) continue;
    let j = k + 1;
    let lostBody = false;
    while (j < content.length && !content[j]!.plain) {
      lostBody = lostBody || emptied.has(content[j]!.i);
      j += 1;
    }
    if (lostBody && (j >= content.length || isHeading(content[j]!.plain))) out[content[k]!.i] = inlineTags(out[content[k]!.i]!);
  }
  return out
    .join("")
    .replace(/<(b|strong|em|i|u|span)(?:\s[^>]*)?>\s*<\/\1>/giu, "")
    .replace(/<(p|div|li)(?:\s[^>]*)?>(?:\s|&nbsp;|<br\s*\/?>)*<\/\1>/giu, "")
    .replace(/(?:<br\s*\/?>\s*){3,}/giu, "<br><br>")
    .replace(/(?<!\.)\.\.(?!\.)/g, ".")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/^(?:\s|&nbsp;|<br\s*\/?>)+|(?:\s|&nbsp;|<br\s*\/?>)+$/giu, "");
}
