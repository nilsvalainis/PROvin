/**
 * Latviešu skaitļa + lietvārda nominatīvs: 1, 21, 31… → vienskaitlis; 0, 2–20 (izņ. 1), 11, 12… → daudzskaitlis.
 * Atbilst `lib/lv-day-plural.ts` un CLDR `Intl.PluralRules('lv')` kategorijai one/other.
 */
export function lvUsesSingularNoun(n: number): boolean {
  if (!Number.isFinite(n)) return false;
  const abs = Math.abs(Math.trunc(n));
  return abs % 10 === 1 && abs % 100 !== 11;
}

/** CLDR kategorija (testiem un salīdzināšanai ar manuālo likumu). */
export function lvPluralCategory(n: number): Intl.LDMLPluralRule {
  if (!Number.isFinite(n)) return "other";
  return new Intl.PluralRules("lv").select(n);
}

export function lvPickNoun(n: number, singular: string, plural: string): string {
  return lvUsesSingularNoun(n) ? singular : plural;
}

/** Pilna frāze «N vārds» nominatīvā. */
export function formatLvCount(n: number, singular: string, plural: string): string {
  if (!Number.isFinite(n)) return "";
  return `${n} ${lvPickNoun(n, singular, plural)}`;
}