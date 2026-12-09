/**
 * Kopīga admin sarakstu meklēšana: diakritika, vārdu AND, daļējs VIN / numurzīme.
 * Etalons: agrāk `lib/admin-orders-page-query.ts` (PRO pasūtījumi).
 */

/** Bez reģistra un diakritikas („Škoda” = „skoda”, „Jānis” = „janis”). */
export function foldSearchText(s: string): string {
  return s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();
}

export function compactSearchToken(s: string): string {
  return foldSearchText(s).replace(/[\s-]+/g, "");
}

export function compactVinToken(vin: string | null | undefined): string {
  return (vin ?? "").replace(/\s/g, "").toUpperCase();
}

export type AdminListSearchOpts = {
  vin?: string | null;
  plate?: string | null;
  /** VIN fragmenta garums (noklusējums 3). */
  vinMinLen?: number;
  /** Numurzīmes fragmenta garums (noklusējums 2). */
  plateMinLen?: number;
  /** Katrs vaicājuma vārds salīdzināms pret hay bez atstarpēm (Autoparks). */
  compactHay?: boolean;
};

/**
 * Vai `hay` atbilst `query`. Tukšs vaicājums = atbilst visiem.
 * Vispirms mēģina VIN / numurzīmi, tad katram vārdam jāparādās hay.
 */
export function adminListMatchesSearchQuery(hay: string, query: string, opts?: AdminListSearchOpts): boolean {
  const rawQ = query.trim();
  if (!rawQ) return true;

  const needle = foldSearchText(rawQ);
  if (!needle) return true;

  const vinNeedle = needle.replace(/[\s-]/g, "").toUpperCase();
  const vinMin = opts?.vinMinLen ?? 3;
  const vin = compactVinToken(opts?.vin);
  if (vinNeedle.length >= vinMin && vin && vin.includes(vinNeedle)) return true;

  const plateMin = opts?.plateMinLen ?? 2;
  const plateNeedle = compactSearchToken(rawQ);
  const plateHay = compactSearchToken(opts?.plate ?? "");
  if (plateHay && plateNeedle.length >= plateMin && plateHay.includes(plateNeedle)) return true;

  const words = needle.split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;

  if (opts?.compactHay) {
    const compact = foldSearchText(hay).replace(/\s+/g, "");
    return words.every((w) => compact.includes(w.replace(/[\s-]+/g, "")));
  }

  const foldedHay = foldSearchText(hay);
  return words.every((w) => foldedHay.includes(w));
}