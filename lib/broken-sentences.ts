/**
 * Sabojāti teikumi pēc koda griezumiem (Multivan 27.12.2026): «Vēlāk tas samazinājās līdz.» - tempa frāze izgriezta no
 * vidus; «Tas krasi atšķiras …» - iepriekšējais teikums, uz kuru tas atsaucas, izņemts.
 *
 * Tīrs fails (klients + serveris).
 */

/** Vārdi, pēc kuriem teikums nevar beigties. «pēc», «pirms», «virs» var būt apstākļa vārds - tos neskaita. */
const DANGLING_END_RE = /(?<!\p{L})(?:līdz|no|par|ap|pie|uz|ar|aptuveni|jeb|un|vai|bet|kā|ka|starp|sasniedzot|sastādot)\s*[,;:]?\s*[.!?]$/iu;

export function isUnfinishedSentence(sentence: string): boolean {
  return DANGLING_END_RE.test(sentence.trim());
}

/** Teikums, kas bez iepriekšējā nav saprotams, un pats skaitļu nesatur. */
const BACK_REFERENCE_RE = /^(?:Tas|Tā|Tie|Šis|Šī|Šie|Šāds|Šāda)\s+(?!nenozīmē)\p{L}/u;

export function isBackReference(sentence: string): boolean {
  const s = sentence.trim();
  return BACK_REFERENCE_RE.test(s) && !/\d/.test(s);
}

export function findUnfinishedSentences(text: string): string[] {
  return (text ?? "")
    .split(/\n+/)
    .flatMap((l) => l.split(/(?<=[.!?…])\s+(?=[\p{Lu}„"«(])/u))
    .map((s) => s.trim())
    .filter(isUnfinishedSentence);
}
