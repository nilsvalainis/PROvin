/**
 * AI ģenerētās foto analīzes garums (Nils 25.12.2026): 1-2 teikumi. Ar roku rakstītu tekstu šis modulis neredz -
 * to pirms tam atšķir lib/ai-field-origin.ts.
 *
 * Teikumus nekad negriež pa vidu. Redzams bojājums (skrāpējums, rūsa, plaisa u.c. ar detaļu un pusi) nedrīkst pazust:
 * īsāko variantu pieņem tikai, ja tajā ir visi sākotnējā teksta atradumi; citādi paliek veseli teikumi ar atradumiem,
 * arī ja to ir vairāk par diviem.
 *
 * Tīrs fails.
 */
import { splitIntoSentences } from "@/lib/lv-sentences";

export const LISTING_PHOTO_MAX_SENTENCES = 2;

/** Redzama bojājuma vārdi (saknes). «Defekts» un «nolietojums» ir vispārīgi - tie nav konkrēts atradums. */
const DEFECT_RE =
  /(?<!\p{L})((?:no|ie|sa|ap)?skrāp|skramb|švīk|nobrāz|iespied|iespies|iedauz|iedobum|ielie[kc]|ielīk|bedrīt|sasis|atlup|atvirz|apdeg|buk[tš]|deform|rūs|koroz|plais|ieplais|iepl[īē]s|saplēs|plīs|nolob|lobā|izbal|iztrūk|trūkst|salauz|salūz|nolauz|nolūz|caurum|pārkrās|krāsas\s+toņ|toņa\s+atšķir|nesakrīt\p{L}*\s+(?:krās|spraug)|krus|noplūd|mitrum|pelēj|traip|izdegu|bojāt|bojājum|sadauz|šķib|vaļīg|brīdinājuma\s+lamp|kontrollamp)\p{L}*/giu;
/** Detaļa un puse, bez kuras atradums klientam nav noderīgs. */
const PLACE_RE =
  /(?<!\p{L})(bamper|spārn|durv|sliek|jumt|pārseg|bagāžniek|lukturi?|vējstikl|stikl|spogu|disk|rie[pt]|sēdek|stūr|panel|statn|arku|arka|kreis|lab(?:ās|ā|ajā|ajai|ie)(?!\p{L})|priekš|aizmugur|vadītāj)\p{L}*/giu;
const NEGATED_RE = /(?<!\p{L})(?:bez|nav|netika|neuzrāda|neredz|nekonstat|nepaman|nenovēr)\p{L}*/iu;
/** Datu bāzu ieraksti par veciem bojājumiem - tie nav redzami bildēs un ir citā laukā. */
const RECORD_RE = /(?<!\p{L})(?:datos|reģistr|fiksēt|vēstur|ierakst|atlīdz|apdrošin|negadījum)\p{L}*|(?:19|20)\d{2}\.?\s*gad|€|EUR/iu;

/** Virsraksts - rinda bez beigu pieturzīmes. */
function isHeading(line: string): boolean {
  return !/[.!?…]["”»)]*$/u.test(line.trim());
}

/** Teksta teikumi bez virsrakstiem. Ja viss ir bez pieturzīmēm - viena rinda = viens teikums. */
export function listingPhotoBodySentences(text: string): string[] {
  const lines = (text ?? "").split(/\n+/).map((l) => l.trim()).filter(Boolean);
  const body = lines.filter((l) => !isHeading(l));
  return (body.length > 0 ? body : lines).flatMap((l) => splitIntoSentences(l)).map((s) => s.trim()).filter(Boolean);
}

/** Konkrētie atradumi teikumā: noliegtās un datu bāzu daļas izlaiž. */
function findingKeys(sentence: string): { defects: string[]; places: string[] } {
  const defects = new Set<string>();
  const places = new Set<string>();
  // «Bez lieliem defektiem, taču uz kreisā sliekšņa redzama rūsa» - noliegums attiecas tikai uz savu daļu.
  let negatedList = false;
  for (const part of sentence.split(/,\s*|;\s*|\s+(?=(?:bet|taču|tomēr|savukārt)(?!\p{L}))/iu)) {
    // «nav redzami skrāpējumi, plaisas un rūsa» - uzskaitījums turpina noliegumu, līdz pretstatījumam.
    if (/^(?:bet|taču|tomēr|savukārt)(?!\p{L})/iu.test(part)) negatedList = false;
    const seen = /(?<!\p{L})(?:redzam|manām|ir)\p{L}*/iu.test(part);
    if (NEGATED_RE.test(part)) {
      negatedList = true;
      continue;
    }
    if (negatedList && !seen) continue;
    negatedList = false;
    if (RECORD_RE.test(part)) continue;
    const d = [...part.matchAll(DEFECT_RE)].map((m) => m[1]!.toLowerCase().slice(0, 5));
    if (d.length === 0) continue;
    d.forEach((x) => defects.add(x));
    for (const m of part.matchAll(PLACE_RE)) places.add(m[1]!.toLowerCase().slice(0, 5));
  }
  return { defects: [...defects], places: [...places] };
}

/** Teikumi (arī virsraksti) ar konkrētu redzamu bojājumu. */
export function listingPhotoFindingSentences(text: string): string[] {
  const all = (text ?? "").split(/\n+/).map((l) => l.trim()).filter(Boolean).flatMap((l) => (isHeading(l) ? [l] : splitIntoSentences(l)));
  return all.map((s) => s.trim()).filter((s) => findingKeys(s).defects.length > 0);
}

/** Vai `shorter` satur visus `original` atradumus (bojājums + detaļa / puse). */
export function listingPhotoKeepsFindings(original: string, shorter: string): boolean {
  const need = listingPhotoFindingSentences(original).map(findingKeys);
  const have = listingPhotoFindingSentences(shorter).map(findingKeys);
  // Katram sākotnējam atradumam jābūt ar savu vietu vienā un tajā pašā īsā teksta teikumā.
  return need.every((n) => n.defects.every((d) => have.some((h) => h.defects.includes(d) && n.places.every((p) => h.places.includes(p)))));
}

export function listingPhotoTextFits(text: string): boolean {
  return listingPhotoBodySentences(text).length <= LISTING_PHOTO_MAX_SENTENCES && listingPhotoKeepsFindings(text, listingPhotoBodySentences(text).join(" "));
}

/**
 * Gala teksts: īsākais variants, ja tas ir 1-2 teikumi un neviens atradums nav zudis; citādi sākotnējā teksta veseli
 * teikumi - visi ar atradumiem, vai (ja atradumu nav) pirmie divi.
 */
export function compactListingPhotoText(original: string, shorter: string | null): string {
  if (!original.trim()) return original;
  if (shorter?.trim()) {
    const s = listingPhotoBodySentences(shorter);
    const joined = s.join(" ");
    if (s.length > 0 && s.length <= LISTING_PHOTO_MAX_SENTENCES && listingPhotoKeepsFindings(original, joined)) return joined;
  }
  const body = listingPhotoBodySentences(original);
  if (body.length <= LISTING_PHOTO_MAX_SENTENCES && listingPhotoKeepsFindings(original, body.join(" "))) return body.join(" ");
  const findings = listingPhotoFindingSentences(original).map((x) => (isHeading(x) ? `${x}.` : x));
  if (findings.length > 0) return findings.join(" ");
  return body.slice(0, LISTING_PHOTO_MAX_SENTENCES).join(" ");
}

export function buildListingPhotoShortenPrompt(text: string): string {
  const findings = listingPhotoFindingSentences(text);
  return [
    "Pārraksti zemāk esošo foto analīzi 1-2 īsos teikumos vienā rindkopā, bez virsraksta. Jaunus faktus nepievieno.",
    findings.length > 0
      ? `OBLIGĀTI saglabā katru šo redzamo bojājumu ar detaļu un pusi (var apvienot vienā teikumā):\n${findings.map((f) => `- ${f}`).join("\n")}`
      : "Redzamu bojājumu tekstā nav - pietiek ar virsbūves un salona vispārējo stāvokli.",
    "Izlaid aprīkojumu, nobraukuma vēsturi, datu bāzu negadījumus, summas un ieteikumus klātienes pārbaudei.",
    "",
    text,
  ].join("\n");
}
