/**
 * 18.12 (Urus EN PDF): AI tulkojums atstāja latviešu decimālkomatu tilpumam - «engine 4,0 l», «4,0 l hybrid».
 * Angļu tekstā decimālzīme ir punkts. Labo tikai skaitli tieši pirms litru vienības (l / L / litre / liter),
 * lai neaiztiktu cenas, km vai citus skaitļus.
 */
export function normalizeEnglishLitreDecimals(text: string): string {
  if (!text || !text.includes(",")) return text;
  return text.replace(
    /(?<![\d.,])(\d{1,2}),(\d)(?=\s?(?:l|L|litres?|liters?|litre-|liter-)(?![\p{L}\d]))/gu,
    "$1.$2",
  );
}
