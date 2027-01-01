import { LISTING_PEEK_COMMENT_CLOSERS } from "@/lib/listing-peek-comment-presets";
import { libraryOfferSentence, type ListingPeekLibrary } from "@/lib/listing-peek-library";
import type { QuickEvalOffer } from "@/lib/quick-eval-summary";

/**
 * Atbildes lauks: operators raksta tikai pašu atbildi, piedāvājuma teikums ir atsevišķa izvēle.
 * Saglabā un sūta kopā (`composeAnswer`) - tas pats teksts, kāds klientam gāja līdz šim.
 */
export function composeAnswer(body: string, offer: QuickEvalOffer, lib: ListingPeekLibrary): string {
  const text = body.replace(/\r/g, "").trim();
  const add = libraryOfferSentence(lib, offer);
  // Piedāvājums bez pašas atbildes nav vēstule: to nedrīkst ne saglabāt kā melnrakstu, ne nosūtīt.
  if (!text || !add || text.includes(add)) return text;
  return `${text}\n\n${add}`;
}

/** Vai tekstā bez standarta piedāvājuma rindkopām (jebkuras izvēles, arī agrāko) vispār kaut kas paliek. */
export function answerHasOwnText(stored: string, lib: ListingPeekLibrary): boolean {
  const standard = [lib.closer, ...LISTING_PEEK_COMMENT_CLOSERS, libraryOfferSentence(lib, "dealer")].filter(Boolean);
  return Boolean(standard.reduce((text, t) => text.replace(t, ""), stored.replace(/\r/g, "")).trim());
}

/** Saglabātā vēstule -> atbildes lauks: noņem beigu piedāvājumu (arī agrākos noslēgumus). */
export function answerBody(stored: string, offer: QuickEvalOffer, lib: ListingPeekLibrary): string {
  const text = stored.replace(/\r/g, "").trim();
  const tails = [lib.closer, ...LISTING_PEEK_COMMENT_CLOSERS, ...(offer === "dealer" ? [libraryOfferSentence(lib, "dealer")] : [])];
  const tail = tails.find((t) => t && text.endsWith(t));
  return tail ? text.slice(0, text.length - tail.length).trim() : text;
}

/** Ieliek teikumu kursora vietā (bez kursora - beigās); vārdu pa vidu nesadala. */
export function insertAnswerSentence(text: string, sentence: string, caret: number | null): { text: string; caret: number } {
  const add = sentence.trim();
  const at = text.indexOf(add);
  if (!add || at >= 0) return { text, caret: at >= 0 ? at + add.length : (caret ?? text.length) };
  let pos = Math.max(0, Math.min(caret ?? text.length, text.length));
  if (pos > 0 && /\S/.test(text[pos - 1]!)) while (pos < text.length && /\S/.test(text[pos]!)) pos += 1;
  const before = text.slice(0, pos).replace(/[ \t]+$/, "");
  const after = text.slice(pos).replace(/^[ \t]+/, "");
  const atEnd = !after.trim();
  const glue = !before || before.endsWith("\n") ? "" : atEnd && !/[.!?…:]$/.test(before) ? ". " : " ";
  const head = `${before}${glue}${add}`;
  const tail = !after || after.startsWith("\n") ? after : ` ${after}`;
  return { text: head + tail, caret: head.length };
}

/** Izņem teikumu; pārējais teksts un rindkopas paliek, kā bija. */
export function removeAnswerSentence(text: string, sentence: string): string {
  const drop = sentence.trim();
  const i = drop ? text.indexOf(drop) : -1;
  if (i < 0) return text;
  const before = text.slice(0, i).replace(/[ \t]+$/, "");
  const after = text.slice(i + drop.length).replace(/^[ \t]+/, "");
  const glue = !before || !after || before.endsWith("\n") || after.startsWith("\n") ? "" : " ";
  return `${before}${glue}${after}`.replace(/\n{3,}/g, "\n\n").trim();
}
