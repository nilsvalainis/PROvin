/**
 * Klienta PDF komentāri: lapas pārrāvums tikai starp rindkopām (virsraksts + teksts).
 * Fonta izmērs nemainās; starp rindkopām paliek viena tukša rinda (1em).
 */

const STRONG_SPLIT_RE = /<br\s*\/?>\s*(?=<strong>)/i;
/** Tukša rinda (`<br /><br />`) - rindkopu robeža (AI komentāri bez virsrakstiem, 17.12). */
const BLANK_LINE_SPLIT_RE = /(?:<br\s*\/?>\s*){2,}/i;
const HEADING_PART_RE = /^<strong>([\s\S]*?)<\/strong>\s*(?:<br\s*\/?>)?\s*([\s\S]*)$/i;
const WORD_RE = /\S+/g;

function wordCount(html: string): number {
  return (html.replace(/<[^>]+>/g, " ").match(WORD_RE) ?? []).length;
}

function plainLength(html: string): number {
  return html.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim().length;
}

/**
 * Rindkopa līdz ~2 rindām (≤ 30 vārdi) paliek vesela; garāka drīkst pārlūzt (orphans/widows 3 -
 * virsraksts paliek kopā ar vismaz 3 teksta rindām).
 * Agrāk slieksnis bija 170 vārdi - ~10 rindu rindkopa, kas neietilpa, pārlēca uz nākamo lapu un
 * komentāra rāmī atstāja lielu tukšu vietu (Nils 22.11, dīlera PDF 3./4. lapa).
 */
export const PDF_COMMENT_UNBREAKABLE_MAX_WORDS = 30;

function cmtParagraphClass(html: string): string {
  return wordCount(html) > PDF_COMMENT_UNBREAKABLE_MAX_WORDS ? "pdf-cmt-p pdf-cmt-p--long" : "pdf-cmt-p";
}

/** Sadalā komentāra HTML rindkopās pie admin `<strong>` virsrakstiem. */
export function splitPdfCommentParagraphs(bodyHtml: string): string[] {
  const body = bodyHtml.trim();
  if (!body) return [];
  const parts = body.split(BLANK_LINE_SPLIT_RE).flatMap((chunk) => chunk.split(STRONG_SPLIT_RE));
  const out: string[] = [];
  for (const raw of parts) {
    const p = raw.trim();
    if (!p) continue;
    const heading = HEADING_PART_RE.exec(p);
    if (heading) {
      const title = heading[1] ?? "";
      const txt = heading[2] ?? "";
      out.push(`<div class="${cmtParagraphClass(txt)}"><span class="pdf-cmt-h">${title}</span>${txt}</div>`);
      continue;
    }
    // 04.12: vienkārša teksta komentārs «Virsraksts<br>Teksts…» (bez <strong>) - pirmā īsā rinda ir virsraksts,
    // tāpat kā admina treknajiem virsrakstiem (citādi viena sadaļa ar treknu, otra ar parastu virsrakstu).
    const plainHead = /^([^<]{3,80}?)\s*<br\s*\/?>\s*([\s\S]{40,})$/i.exec(p);
    if (plainHead && !/[.:;!?]$/.test(plainHead[1]!.trim())) {
      const txt = plainHead[2]!;
      out.push(`<div class="${cmtParagraphClass(txt)}"><span class="pdf-cmt-h">${plainHead[1]!.trim()}</span>${txt}</div>`);
      continue;
    }
    if (plainLength(p) < 90 && !p.includes("pdf-cmt-h")) {
      out.push(`<div class="pdf-cmt-p"><span class="pdf-cmt-lead">${p}</span></div>`);
      continue;
    }
    out.push(`<div class="${cmtParagraphClass(p)}">${p}</div>`);
  }
  const merged: string[] = [];
  let pendingLead = "";
  for (const block of out) {
    if (block.includes("pdf-cmt-lead")) {
      pendingLead += block.replace(/^<div class="pdf-cmt-p">/, "").replace(/<\/div>$/, "");
      continue;
    }
    if (pendingLead) {
      merged.push(block.replace(/(<div class="pdf-cmt-p(?: pdf-cmt-p--long)?">)/, `$1${pendingLead}`));
      pendingLead = "";
      continue;
    }
    merged.push(block);
  }
  if (pendingLead) merged.push(`<div class="pdf-cmt-p">${pendingLead}</div>`);
  return merged.map(pdfCommentDashList);
}

const DASH_LINE_RE = /^\s*[-–•]\s+/;

/**
 * 18.12 (Nils, makets B1): «- teksts» rindas (pēc <br>) → īsts saraksts ar karināto atkāpi.
 * Vienu atsevišķu «-» rindu atstāj kā ir (tā var būt domuzīme teksta sākumā).
 */
export function pdfCommentDashList(blockHtml: string): string {
  const lines = blockHtml.split(/<br\s*\/?>/i);
  if (lines.filter((l) => DASH_LINE_RE.test(l.replace(/<[^>]+>/g, ""))).length < 2) return blockHtml;
  const out: string[] = [];
  let items: string[] = [];
  const flush = () => {
    if (items.length) out.push(`<ul class="pdf-cmt-ul">${items.map((i) => `<li>${i}</li>`).join("")}</ul>`);
    items = [];
  };
  let tail = "";
  const last = lines.length - 1;
  const tm = /(?:<\/div>\s*)+$/.exec(lines[last]!);
  if (tm) {
    tail = tm[0];
    lines[last] = lines[last]!.slice(0, tm.index);
  }
  for (const line of lines) {
    const m = /^(\s*(?:<[^>]+>)*)\s*[-–•]\s+/.exec(line);
    if (m && DASH_LINE_RE.test(line.replace(/<[^>]+>/g, ""))) {
      items.push(line.slice(0, m[1]!.length) + line.slice(m[0].length));
      continue;
    }
    flush();
    out.push(line);
  }
  flush();
  // Teksta rindas paliek ar <br>; saraksts pats ir bloks.
  return out.reduce((acc, part, i) => {
    if (i === 0) return part;
    const prevList = out[i - 1]!.startsWith('<ul class="pdf-cmt-ul">');
    return acc + (part.startsWith('<ul class="pdf-cmt-ul">') || prevList ? "" : "<br />") + part;
  }, "") + tail;
}

const LONG_COMMENT_SPLIT_WORDS = 120;

export type PdfCommentBoxes = { first: string; rest: string };

/**
 * Komentāru kastes. Garš teksts aiz sadaļas galvas: 1. rindkopa paliek ar virsrakstu,
 * pārējais turpina tajā pašā rāmī (split-a / split-b).
 */
export function buildPdfCommentBoxes(bodyHtml: string, headHtml = ""): PdfCommentBoxes {
  const paragraphs = splitPdfCommentParagraphs(bodyHtml);
  if (paragraphs.length === 0) return { first: "", rest: "" };
  const totalWords = wordCount(paragraphs.join(" "));
  const splitLong = paragraphs.length >= 2 && totalWords > LONG_COMMENT_SPLIT_WORDS;
  const firstInner = splitLong ? paragraphs[0]! : paragraphs.join("");
  const restInner = splitLong ? paragraphs.slice(1).join("") : "";
  const first = noteBox(firstInner, headHtml, splitLong ? "pdf-cmt-split-a" : "");
  const rest = restInner ? noteBox(restInner, "", "pdf-cmt-split-b") : "";
  return { first, rest };
}

function noteBox(inner: string, headHtml: string, extraClass: string): string {
  const cls = ["pdf-report-comment-note", extraClass].filter(Boolean).join(" ");
  return `<div class="${cls}" role="note">${headHtml}<div class="pdf-report-comment-note-body">${inner}</div></div>`;
}
