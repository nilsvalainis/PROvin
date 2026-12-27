/**
 * Fotogrāfiju teksts drīkst būt fakts tikai, ja bildes ir apskatījis cilvēks (Nils 25.12.2026).
 *
 * 1) `isReviewedPhotoText` - vai foto lauka tekstu rakstījis / labojis cilvēks (vai nospiesta poga «Nav vizuālo
 *    defektu»). AI teksts, ko neviens nav aiztisis, faktu lapā un citu lauku kontekstā nenonāk.
 * 2) `findUnseenPhotoClaims` - teikumi citos laukos, kas apgalvo ko redzamu bildēs, lai gan apstiprināta foto teksta nav.
 *    «Pie ieraksta ir 12 foto», datumi un avota paša bojājumu apraksts ir atļauts.
 *
 * Tīrs fails (klients + serveris).
 */
import { hasListingPhotoNoDefectsMark } from "@/lib/admin-listing-photo-comment-presets";
import { adminRichHtmlToPlainText } from "@/lib/admin-rich-comment-html";
import type { WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";
import { fieldTextFingerprint, normalizeFieldPlain, type FieldOriginStamp } from "@/lib/ai-field-origin";
import { isCodeProtectedSentence } from "@/lib/code-protected-sentences";
import { splitIntoSentences } from "@/lib/lv-sentences";

/** Kad serveris sāka glabāt AI teksta nospiedumus (#1847). Vecākam pasūtījumam bez nospieduma autors nav zināms. */
export const FIELD_STAMPS_SINCE_MS = Date.parse("2026-12-17T12:00:00Z");

export type PhotoTextOrigin = {
  stamp?: FieldOriginStamp | null;
  /** Foto lauka AI fona darbu teksti - ja nospiedums nav saglabājies. */
  aiTexts?: readonly string[];
  /** Pasūtījuma izveides laiks (ms). */
  orderCreatedMs?: number | null;
};

export function isReviewedPhotoText(htmlOrPlain: string | null | undefined, origin: PhotoTextOrigin): boolean {
  const plain = normalizeFieldPlain(adminRichHtmlToPlainText(htmlOrPlain ?? ""));
  if (!plain) return false;
  if (hasListingPhotoNoDefectsMark(plain)) return true;
  const hash = fieldTextFingerprint(plain);
  // Arī «AI papildināja operatora tekstu»: kamēr cilvēks to nav labojis, AI pievienotais nav atšķirams.
  if (origin.stamp) return origin.stamp.reviewed === true || origin.stamp.hash !== hash;
  if ((origin.aiTexts ?? []).some((t) => fieldTextFingerprint(t) === hash)) return false;
  return (origin.orderCreatedMs ?? 0) >= FIELD_STAMPS_SINCE_MS;
}

/** Bloki AI kontekstam: neapstiprināts foto teksts izņemts. Saglabājamos datus nemaina (jauns objekts). */
export function withoutUnreviewedPhotoText(blocks: WorkspaceSourceBlocks, reviewed: boolean): WorkspaceSourceBlocks {
  const la = blocks.listing_analysis;
  if (reviewed || !la?.photoAnalysis || hasListingPhotoNoDefectsMark(la.photoAnalysis)) return blocks;
  return { ...blocks, listing_analysis: { ...la, photoAnalysis: "" } };
}

const PHOTO = String.raw`(?<!\p{L})(?:foto(?!\p{L})|(?:foto)?(?:fotogrāfij|attēl|bild)\p{L}*)`;
const PHOTO_RE = new RegExp(PHOTO, "iu");
/** «fotogrāfijās», «attēlos», «bildē», «pēc bildēm», «spriežot pēc foto». */
const PHOTO_LOOK_RE = new RegExp(
  String.raw`(?<!\p{L})(?:(?:foto)?(?:fotogrāfij(?:ās|ā)|attēl(?:os|ā)|bild(?:ēs|ē))|(?:pēc|no|izvērtējot|apskatot|aplūkojot)\s+(?:\p{L}+\s+){0,3}(?:foto|(?:foto)?(?:fotogrāfij|attēl|bild)\p{L}*))(?!\p{L})`,
  "iu",
);
/** Bilde kā apgalvojuma autors: «fotogrāfijas rāda / liecina / apstiprina». */
const PHOTO_SAYS_RE = new RegExp(PHOTO + String.raw`\s+(?:\p{L}+\s+){0,2}(?:rāda|parāda|liecina|apstiprina|neuzrāda|atklāj|neatklāj|neliecina)(?!\p{L})`, "iu");
const SEEN_RE =
  /(?<!\p{L})(?:(?:ne)?(?:redzam|manām|pamanām|saskatām|novēro|konstatē|fiksē|atbilst|liecin|izskatās|šķiet)\p{L}*|vizuāl\p{L}*|bez\s+(?:\p{L}+\s+){0,2}(?:defekt|bojājum|skrāpēj|rūs|korozij)\p{L}*|bojājum\p{L}*|defekt\p{L}*|skrāpējum\p{L}*|rūs\p{L}*|buktes|bukte|nolietojum\p{L}*|spraug\p{L}*)/iu;
/** Godīga piezīme, ka bildes nav vērtētas / to nav. */
const NOT_VIEWED_RE = new RegExp(
  String.raw`(?:(?<!\p{L})(?:nav|netika|bez)\s+(?:\p{L}+\s+){0,2}(?:pievienot|pieejam|apskatīt|izvērtēt|vērtēt|analizēt|saņemt|foto|fotogrāfij|attēl|bild)\p{L}*|(?<!\p{L})(?:nevar|nav\s+iespējams)\s+(?:\p{L}+\s+){0,3}(?:vērtēt|izvērtēt|noteikt|redzēt)\p{L}*)`,
  "iu",
);
/** Avota paša apraksts, nevis mūsu skatījums. */
const SOURCE_SAYS_RE =
  /(?<!\p{L})(?:avot\p{L}*|izsol\p{L}*|pārdevēj\p{L}*|sludinājum\p{L}*|ierakst\p{L}*)\s+(?:\p{L}+\s+){0,2}(?:norād|aprakst|min|raksta)\p{L}*|(?<!\p{L})(?:pēc|saskaņā\s+ar)\s+(?:izsoles|avota|pārdevēja)\s+(?:apraksta|datiem|datu|norādīt|aprakst)\p{L}*/iu;
/** Darbība klātienē: «salīdziniet bildēs redzamo ar auto». */
const COMPARE_RE = /(?<!\p{L})(?:salīdzin|lūdz|palūdz|pieprasi|nofotografē)\p{L}*/iu;

/** Vai teikums apgalvo ko redzamu bildēs. */
export function isUnseenPhotoClaim(sentence: string): boolean {
  const s = sentence.trim();
  if (!s || !PHOTO_RE.test(s) || isCodeProtectedSentence(s)) return false;
  if (NOT_VIEWED_RE.test(s) || SOURCE_SAYS_RE.test(s)) return false;
  if (PHOTO_SAYS_RE.test(s)) return true;
  if (!PHOTO_LOOK_RE.test(s) || !SEEN_RE.test(s)) return false;
  return !(COMPARE_RE.test(s) && /redzam(?:ais|o|ajam|ajiem)(?!\p{L})/iu.test(s));
}

/**
 * Teikumi ar apgalvojumiem par neredzētām bildēm. `humanText` - operatora teksts vai piezīmes: ja viņš tajās pats
 * apraksta bildes, novērojums ir cilvēka un AI drīkst to atkārtot.
 */
export function findUnseenPhotoClaims(text: string, opts: { humanText?: string | null } = {}): string[] {
  if (splitIntoSentences(normalizeFieldPlain(opts.humanText)).some(isUnseenPhotoClaim)) return [];
  return (text ?? "")
    .split(/\n+/)
    .flatMap((l) => splitIntoSentences(l))
    .map((s) => s.trim())
    .filter(isUnseenPhotoClaim);
}

/** Teikums sākas ar bildēm un bez tām neko nesaka - skaitļa, pretstatījuma vai ieteikuma tajā nav. */
const PURE_CLAIM_START_RE = new RegExp(
  String.raw`^(?:(?:vizuāli|virspusēji|spriežot|izvērtējot|apskatot|aplūkojot|pēc)\s+){0,3}(?:(?:pieejam|pievienot|sludinājuma|sludinājumā|pārdevēja|publicēt)\p{L}*\s+){0,3}(?:foto(?!\p{L})|(?:foto)?(?:fotogrāfij|attēl|bild)\p{L}*)`,
  "iu",
);
const OTHER_CONTENT_RE = /\d|[;:]|(?<!\p{L})(?:bet|taču|tomēr|savukārt|tāpēc|tādēļ|ieteicam|iesak|jāpārbaud|pārbaud|datos|ierakst|dīler|csdd|izsol|arhīv)\p{L}*/iu;

/** Vai teikumu var droši izņemt automātiski (nezūd neviens cits fakts vai ieteikums). */
export function isSafeToDropPhotoClaim(sentence: string): boolean {
  return PURE_CLAIM_START_RE.test(sentence.trim()) && !OTHER_CONTENT_RE.test(sentence);
}

/**
 * Pēc AI: izņem tikai droši izņemamos teikumus; pārējie paliek un nonāk pārbaudītāja piezīmēs. Ja rindkopa vai viss
 * lauks paliktu tukšs, neko neizņem. `listingText` - ja pārdevējs pats apraksta bildes, teikums var būt no viņa teksta.
 */
export function dropUnseenPhotoClaims(text: string, opts: { humanText?: string | null; listingText?: string | null } = {}): string {
  if (PHOTO_RE.test(opts.listingText ?? "")) return text;
  const claims = new Set(findUnseenPhotoClaims(text, opts).filter(isSafeToDropPhotoClaim));
  if (claims.size === 0) return text;
  return text
    .split("\n")
    .map((line) => {
      const sentences = splitIntoSentences(line).map((s) => s.trim()).filter(Boolean);
      const kept = sentences.filter((s) => !claims.has(s));
      return kept.length === sentences.length || kept.length === 0 ? line : kept.join(" ");
    })
    .join("\n");
}

export const UNSEEN_PHOTO_CLAIM_REASON =
  "Teikums apgalvo, kas redzams fotogrāfijās, bet bildes neviens nav apskatījis (foto analīzes lauks nav cilvēka apstiprināts) - pārbaudi bildēs vai izņem (Nils 25.12).";
