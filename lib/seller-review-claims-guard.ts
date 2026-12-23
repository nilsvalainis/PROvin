/**
 * Pārdevēja portrets: atsauksmes, vērtējumus un sūdzības (arī «sūdzību nav») drīkst minēt tikai, ja tās ir
 * pasūtījuma datos (Nils 23.12.2026). AI bez avota rakstīja «Google vērtējums ap 4,5 no 5» un
 * «sistemātiskas sūdzības nav konstatētas». Deterministisks pēcfiltrs: nepamatotu teikumu izņem.
 */
import { splitIntoSentences } from "@/lib/lv-sentences";

/** Kas ir minēts: atsauksmes / vērtējums, vai sūdzības. Katrai grupai vajag savu pamatu datos. */
const REVIEW_RE =
  /(?<!\p{L})(?:atsauksm|recenzij|reputācij|trustpilot|review|bewertung|отзыв|рейтинг|reiting|sudzibas\.lv)\p{L}*|(?<!\p{L})(?:google|klientu|lietotāju|publisk\p{L}*|vidēj\p{L}*|uzņēmuma|pārdevēja|tirgotāja)\s+(?:\p{L}+\s+)?(?:vērtējum|novērtējum)\p{L}*|(?<!\p{L})(?:google|gmaps)\s+(?:maps|kart\p{L}*|profil\p{L}*)/iu;
/** «4,5 no 5», «4.8/5», «4,5 zvaigznes». */
const RATING_RE = /(?<![\d.,])([1-5](?:[.,]\d{1,2})?)\s*(?:(?:no|iz|из|von|out\s+of|\/)\s*5(?![\d.,]*\d)|zvaigzn\p{L}*|stars?(?!\p{L})|★)/iu;
const COMPLAINT_RE = /(?<!\p{L})(?:sūdzīb|sūdz(?:as|ējuš|ēj)|pretenzij|complaint|beschwerd|жалоб|sudzibas\.lv)\p{L}*/iu;
const BAD_NAME_RE = /(?<!\p{L})(?:negatīv|sliktu?|pozitīv|lab)\p{L}*\s+(?:slav|publicitāt|informācij|ziņ)\p{L}*/iu;

/** Ieteikums pircējam pašam paskatīties atsauksmes nav apgalvojums. */
const ADVICE_RE = /(?<!\p{L})(?:ieteicams|iesakām|vēlams|vērts|apskati|izlasi|pārbaudi|pārbaudiet|izlasiet)(?!\p{L})/iu;
/** Apgalvojuma pazīme, kas ieteikumu padara par apgalvojumu. */
const FINDING_RE =
  /(?<!\p{L})(?:nav\s+(?:\p{L}+\s+){0,2}?(?:konstatēt|atrast|atrod|fiksēt|zinām|manīt|redzam|publicēt|reģistrēt)|netika|bez\s+(?:\p{L}+\s+)?sūdzīb|konstatēt|atrast|fiksēt|liecina|norāda|pārsvarā|lielākoties|kopumā)\p{L}*/iu;

/** «Stāvoklis 4 no 5» izsoles vai apskates kartītē ir par auto, ne par pārdevēju. */
const CAR_GRADE_RE = /izsol|stāvok|apskat|virsbūv/iu;

const norm = (n: string): string => n.replace(",", ".").replace(/\.0+$/, "");

/** Visi vērtējumi avotā, lai «4,8 no 5» netiktu pamatots ar citu skaitli. */
function ratingsIn(text: string): Set<string> {
  return new Set([...text.matchAll(new RegExp(RATING_RE.source, "giu"))].map((m) => norm(m[1]!)));
}

/** Vai teikums apgalvo par atsauksmēm / vērtējumu / sūdzībām kaut ko, kā datos nav. */
export function isUnsupportedSellerReviewClaim(sentence: string, evidence: string): boolean {
  const rating = CAR_GRADE_RE.test(sentence) && !REVIEW_RE.test(sentence) ? null : RATING_RE.exec(sentence);
  if (rating && !ratingsIn(evidence).has(norm(rating[1]!))) return true;
  const review = REVIEW_RE.test(sentence) || BAD_NAME_RE.test(sentence);
  const complaint = COMPLAINT_RE.test(sentence);
  if (!review && !complaint) return false;
  if (!rating && ADVICE_RE.test(sentence) && !FINDING_RE.test(sentence)) return false;
  if (complaint && !COMPLAINT_RE.test(evidence)) return true;
  return review && !REVIEW_RE.test(evidence) && !RATING_RE.test(evidence);
}

/** Izņem nepamatotos teikumus; virsrakstu bez atlikuša teksta izņem līdz ar rindkopu. */
export function stripUnsupportedSellerReviewClaims(text: string, evidence: string): string {
  const blocks = text.split(/\n{2,}/).map((block) => {
    let removed = false;
    const lines = block.split("\n").map((line) => {
      const kept = splitIntoSentences(line).filter((s) => {
        const drop = isUnsupportedSellerReviewClaim(s, evidence);
        removed ||= drop;
        return !drop;
      });
      return kept.join("").trim();
    });
    if (!removed) return block;
    const rest = lines.filter(Boolean);
    // Palicis tikai virsraksts (īsa rinda bez teikuma beigām).
    if (rest.length === 1 && rest[0]!.length <= 80 && !/[.!?…]$/.test(rest[0]!)) return "";
    return rest.join("\n");
  });
  const kept: string[] = [];
  blocks.forEach((b, i) => {
    if (!b.trim()) {
      // Virsraksts bija atsevišķā blokā virs izņemtās rindkopas.
      const prev = kept.at(-1)?.trim() ?? "";
      if (text.split(/\n{2,}/)[i]!.trim() && prev && !prev.includes("\n") && prev.length <= 80 && !/[.!?…]$/.test(prev)) kept.pop();
      return;
    }
    kept.push(b);
  });
  return kept.join("\n\n").trim();
}
