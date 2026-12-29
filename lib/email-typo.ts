/**
 * Maigs e-pasta drukas kļūdu ieteikums (nebloķē iesniegšanu).
 * Atgriež pilnu ieteikto adresi (piem. `vards (at) inbox.lv`) vai null, ja domēns izskatās kārtībā.
 */

const KNOWN_DOMAINS = [
  "gmail.com",
  "inbox.lv",
  "mail.ru",
  "yandex.ru",
  "yahoo.com",
  "outlook.com",
  "hotmail.com",
  "icloud.com",
  "me.com",
  "tvnet.lv",
  "apollo.lv",
  "one.lv",
  "latnet.lv",
] as const;

/** Damerau-Levenshtein (ar blakus zīmju apmaiņu), pietiek ar īsiem domēniem. */
function editDistance(a: string, b: string): number {
  const d: number[][] = [];
  for (let i = 0; i <= a.length; i++) {
    d[i] = [i];
    for (let j = 1; j <= b.length; j++) d[i][j] = i === 0 ? j : 0;
  }
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
  }
  return d[a.length][b.length];
}

export function suggestEmailFix(raw: string): string | null {
  const value = raw.trim();
  const at = value.indexOf("@");
  if (at < 1 || value.indexOf("@", at + 1) !== -1) return null;
  const local = value.slice(0, at);
  const domainRaw = value.slice(at + 1).toLowerCase();
  const domain = domainRaw.replace(/[.,;:]+$/, "");
  if (domain.length < 6) return null;
  if ((KNOWN_DOMAINS as readonly string[]).includes(domain)) {
    return domain !== domainRaw ? `${local}@${domain}` : null;
  }
  let best: string | null = null;
  for (const known of KNOWN_DOMAINS) {
    if (known.length < 6) continue;
    if (editDistance(domain, known) === 1) {
      if (best) return null; /* nevienprasīgi - neieteikt */
      best = known;
    }
  }
  return best ? `${local}@${best}` : null;
}
