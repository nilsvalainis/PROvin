/**
 * Dīlera datu izpilde B2B partneriem (demo.provin.lv) - 24 h. Privātajiem klientiem kopš 30.12.2026 ir 36 h, tāpēc
 * partneru teksts nav kopīgs ar mājas lapas kartīti.
 */
const BY_LANG: Record<string, string> = {
  lv: "⏱️ Izpilde: 24h",
  en: "⏱️ Delivery: 24h",
  de: "⏱️ Bearbeitung: 24h",
  ru: "⏱️ Срок: 24 ч",
};

export function b2bDealerTurnaround(locale: string): string {
  return BY_LANG[locale] ?? BY_LANG.lv!;
}
