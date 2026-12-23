/** Teikumu līdzība latviešu tekstam (celmi, noliegums). Tīrs fails, bez AI. */

const STOP = new Set(["šis", "šim", "šajā", "kas", "var", "pie", "tas", "nav", "tad", "vai", "arī", "bet", "kad", "pēc", "tās", "tie"]);

/** Vārdu celmi (pirmie 5 burti) - locījumi nerada atšķirību. */
export function claimStemSet(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .filter((t) => t.length >= 3 && !STOP.has(t))
      .map((t) => t.slice(0, 5)),
  );
}

/** 0-1: kopīgo celmu daļa. */
export function claimSimilarity(a: string, b: string): number {
  const sa = claimStemSet(a);
  const sb = claimStemSet(b);
  if (sa.size === 0 || sb.size === 0) return 0;
  let same = 0;
  for (const t of sa) if (sb.has(t)) same += 1;
  return same / (sa.size + sb.size - same);
}

const NEGATION_RE = /(?<!\p{L})(?:nav|ne|nevis|nekad|nevar|nemēdz)(?!\p{L})/iu;

export function hasNegation(text: string): boolean {
  return NEGATION_RE.test(text);
}

/** Par to pašu (vismaz 3 kopīgi celmi), bet viens apgalvo un otrs noliedz. */
export function claimsConflict(a: string, b: string): boolean {
  const sa = claimStemSet(a);
  const sb = claimStemSet(b);
  let same = 0;
  for (const t of sa) if (sb.has(t)) same += 1;
  return same >= 3 && hasNegation(a) !== hasNegation(b);
}

/** Salīdzināšanas atslēga: bez pieturzīmēm un atstarpju / burtu lieluma atšķirībām. */
export function claimKey(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}
