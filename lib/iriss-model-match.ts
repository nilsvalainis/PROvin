/**
 * Sludinājuma virsraksta salīdzinājums ar kataloga modeli.
 * Vienīgā modeļu loģika: to lieto gan ielases filtrs, gan pasūtījuma piesaistes vārti.
 * Virsrakstos kataloga nosaukuma bieži nav: „E-Class” = „E-Klasse E 220 d”, „5 Series” = „540i”, „NX series” = „NX-Serie”.
 */

export function normListingText(raw: string): string {
  return raw
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Openlane virsraksta aste („190 hp - 56.514 km”) nav modelis: citādi X1 ar 190 zs būtu „1 Series”. */
const MEASURE_RE = /(?<![\w.,])\d{1,6}(?:[.,'’]\d{3})*\s?(?:km|hp|ps|zs|kw|kwh|cc|ccm|cm3|eur|€)(?![a-z0-9])/gi;

export function listingTitleForModel(raw: string): string {
  return raw.replace(MEASURE_RE, " ");
}

/** Cits modelis ar to pašu pirmo vārdu. */
const OTHER_MODEL_RE: Record<string, RegExp> = {
  golf: / golf(?: (?:[ivx]+|\d))? plus | sportsvan /,
};

function seriesOrClassMatches(tokens: readonly string[], model: string): boolean {
  const series = /^(\d) series$/.exec(model);
  if (series) {
    const n = series[1]!;
    const code = new RegExp(`^m?${n}\\d{2}[a-z]{0,2}$`);
    return tokens.some((t, i) => t === `${n}er` || code.test(t) || (t === n && /^series?$/.test(tokens[i + 1] ?? "")));
  }
  const cls = /^([a-z]{1,3}) classe?$/.exec(model);
  if (cls) {
    const c = cls[1]!;
    const code = new RegExp(`^${c}\\d{2,3}[a-z]{0,2}$`);
    return tokens.some(
      (t, i) =>
        code.test(t) ||
        (t === c && (/^\d{2,3}[a-z]{0,2}$/.test(tokens[i + 1] ?? "") || /^(classe?|klasse|klase)$/.test(tokens[i + 1] ?? ""))),
    );
  }
  const letters = /^([a-z]{2}) series$/.exec(model);
  if (letters) {
    const c = letters[1]!;
    const code = new RegExp(`^${c}\\d{3}[a-z]?$`);
    return tokens.some((t) => t === c || code.test(t));
  }
  return false;
}

/** `hay` ir ražotājs + virsraksts, `model` ir viens modeļa nosaukums. Marku šeit nepārbauda. */
export function listingModelMatches(hay: string, model: string): boolean {
  const m = normListingText(model);
  if (!m) return false;
  if (/^qashqai ?2$/.test(m)) return /qashqai\s*\+\s*2(?![.,]?\d)/i.test(hay);
  const text = normListingText(listingTitleForModel(hay));
  const padded = ` ${text} `;
  const tokens = text.split(" ");
  if (OTHER_MODEL_RE[m]?.test(padded)) return false;
  if (seriesOrClassMatches(tokens, m)) return true;
  if (padded.includes(` ${m} `)) return true;
  const compact = m.replace(/ /g, "");
  if (tokens.includes(compact)) return true;
  if (!/\d$/.test(m)) return false;
  // Modelis ar skaitli beigās: „220” = 220d / 220i, „GLE 350” = GLE 350d / GLE350d, ne 2200.
  if (new RegExp(` ${m}[a-z]{1,2} `).test(padded)) return true;
  return tokens.some((t) => t.startsWith(compact) && /^[a-z]{1,2}$/.test(t.slice(compact.length)));
}
