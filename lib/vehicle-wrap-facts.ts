/**
 * AUTO APLĪMĒJUMS (plēve / PPF) - tikai no avotu datiem vai operatora teksta (27.12.2026).
 *
 * Problēma: «bez eļļas plēves» AI apskates tekstā tika nolasīts kā auto aplīmējums, un pašpārbaude lika modelim to
 * pieminēt kopsavilkumā kā pircēja risku. Paša AI teksts nekad nav pierādījums.
 *
 * Tīrs fails (bez servera importiem).
 */
import { redactContactDataForAi } from "@/lib/ai-contact-redact";
import { wrapUntrustedData } from "@/lib/ai-untrusted-data";
import type { WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";

/** Prompta sadaļu robežas, pēc kurām kods atšķir avotu faktus no paša AI rakstītā un vispārīgām zināšanām. */
export const ORDER_COMMENTS_HEADER = "### Šī pasūtījuma komentāri";
export const ORDER_COMMENTS_END = "=== BEIGAS PASŪTĪJUMA KOMENTĀRIEM ===";
export const AI_GENERAL_KNOWLEDGE_HEADER =
  "=== VISPĀRĪGAS ZINĀŠANAS (nav šī auto fakts - neraksti kā faktu par šo auto; skaitļus/termiņus ņem tikai no faktu lapas vai avotiem) ===";

/** Skaidrs aplīmējums. */
const STRONG_WRAP_RE =
  /aplīm|aizsargplēv|vinila\s+plēv|zem\s+plēv|(?<!\p{L})ppf(?!\p{L})|(?<!\p{L})folier(?:t|ung)|lackschutzfolie|paint\s+protection\s+film|(?:vinyl|car|full|colou?r)[\s-]+wrap/iu;
/** «Plēve» bez precizējuma. */
const BARE_FILM_RE = /plēv(?:e|es|i|ē|ei|ēm|ju|īte\p{L}*)(?!\p{L})/iu;
/** Šķidruma vai nosēdumu plēve, logu tonējums - nav virsbūves aplīmējums. */
const OTHER_FILM_RE =
  /eļļ|smērviel|ūden|mitrum|kondens|emulsij|degviel|dīzeļdegviel|dzesēšan|antifrīz|tosol|šķidrum|sodrēj|nosēdum|tauk|rūs|logu|logiem|stikl|tonēj|tonēt|scheib|fenster|window|glass/iu;
const NEGATED_WRAP_RE =
  /(?<!\p{L})(?:nav|nebija|nebūs|bez|nicht|ohne|kein\p{L}*|no|not|without)\s+(?:\p{L}+\s+){0,2}(?:aplīm|aizsargplēv|plēv|ppf|vinil|folier|lackschutzfolie|paint\s+protection|(?:vinyl|car|full|colou?r)[\s-]+wrap)|(?:plēv\p{L}*|aplīmējum\p{L}*|folierung|wrap)\s+(?:ir\s+)?(?:noņemt|entfernt|removed)/iu;

function sentencesOf(text: string): string[] {
  return (text ?? "").split(/\n+|(?<=[.!?;])\s+/).map((s) => s.trim()).filter(Boolean);
}

function sentenceMentionsWrap(s: string): boolean {
  if (STRONG_WRAP_RE.test(s)) return !/scheibenfolierung|(?:scheiben|fenster)\s+foliert/iu.test(s);
  return BARE_FILM_RE.test(s) && !OTHER_FILM_RE.test(s);
}

/** Vai teksts runā par auto aplīmējumu (ne eļļas / ūdens plēvi). */
export function mentionsVehicleWrap(text: string | null | undefined): boolean {
  return sentencesOf(text ?? "").some(sentenceMentionsWrap);
}

/** Apgalvojums, ka aplīmējums IR («nav aplīmēts» neskaitās). */
export function assertsVehicleWrap(text: string | null | undefined): boolean {
  return sentencesOf(text ?? "").some((s) => sentenceMentionsWrap(s) && !NEGATED_WRAP_RE.test(s));
}

/** Lauki, kuros raksta AI (foto analīze te nonāk tikai cilvēka apstiprināta - sk. listing-photo-review). */
const AI_WRITTEN_KEYS = new Set(["comments", "serviceHistoryNotes", "oilChangeIntervalNotes", "sellerPortrait", "listingSalesContext"]);
export const VEHICLE_WRAP_FACTS_HEADING = "### Virsbūves aplīmējums (avotu dati)";
const MAX_QUOTES = 3;
const MAX_QUOTE_CHARS = 200;

function collectSourceStrings(value: unknown, out: string[], depth = 0): void {
  if (depth > 12 || value == null) return;
  if (typeof value === "string") {
    if (value.length > 3 && !/^(?:https?:|data:)/i.test(value)) out.push(value.replace(/<[^>]+>/g, " "));
    return;
  }
  if (Array.isArray(value)) {
    for (const v of value) collectSourceStrings(v, out, depth + 1);
    return;
  }
  if (typeof value !== "object") return;
  for (const [k, v] of Object.entries(value)) if (!AI_WRITTEN_KEYS.has(k)) collectSourceStrings(v, out, depth + 1);
}

/** Avotu teikumi, kuros aplīmējums ir fiksēts (bez AI komentāriem). */
export function vehicleWrapSourceFacts(input: { sourceBlocks: WorkspaceSourceBlocks; notes?: string | null }): string[] {
  const texts: string[] = [];
  collectSourceStrings(input.sourceBlocks, texts);
  if (input.notes) texts.push(input.notes);
  const hits = texts.flatMap(sentencesOf).filter((s) => sentenceMentionsWrap(s) && !NEGATED_WRAP_RE.test(s));
  return [...new Set(hits.map((s) => s.replace(/\s+/g, " ").slice(0, MAX_QUOTE_CHARS)))].slice(0, MAX_QUOTES);
}

/** Bloks ✨ kontekstam; tukšs, ja avotos aplīmējuma nav. */
export function buildVehicleWrapFactsBrief(input: { sourceBlocks: WorkspaceSourceBlocks; notes?: string | null; customerName?: string | null }): string {
  const facts = vehicleWrapSourceFacts(input).map((s) => redactContactDataForAi(s, input.customerName ?? null));
  if (facts.length === 0) return "";
  return `${VEHICLE_WRAP_FACTS_HEADING}\n${wrapUntrustedData("aplimejums", facts.join("\n"))}`;
}

const OTHER_CAR_SECTION_RE =
  /^### (?:Vēsturiskie PROVIN auditi|Citu PROVIN auditu stils|PROVIN stilistiskā atmiņa|Mācījumi no iepriekšējām)/;

function cutBetween(text: string, start: string, end: string): string {
  const a = text.indexOf(start);
  if (a < 0) return text;
  const b = text.indexOf(end, a + start.length);
  return b < 0 ? text : `${text.slice(0, a)}\n${text.slice(b + end.length)}`;
}

/**
 * Prompta daļa par ŠO auto: bez uzdevuma rindām, citu auto auditiem un stila korpusa. Šeit vēl ir arī paša
 * pasūtījuma AI komentāri - tie drīkst atļaut pieminēt, bet nekad piespiest (`mentionsVehicleWrapInOrderFacts`).
 */
export function extractOrderFactsForWrapDetection(prompt: string): string {
  let t = (prompt ?? "")
    .split(/(?=^### )/m)
    .filter((block) => !OTHER_CAR_SECTION_RE.test(block))
    .join("");
  const dash = t.lastIndexOf("\n---\n");
  if (dash >= 0 && /Sagatavo|OBLIGĀTI:|Uzdevums:/i.test(t.slice(dash))) t = t.slice(0, dash);
  return t.replace(
    /(?:^|\n)[^\n]*(?:WRAP\s*\/\s*(?:FILM|APLĪMĒŠANA)|Ja kontekstā auto ir aplīmēts|Ja jebkurā (?:laukā|kontekstā)[^\n]{0,120}aplīmēts|Neizdomā plēvi)[^\n]*/gi,
    "",
  );
}

export function mentionsVehicleWrapInPrompt(prompt: string): boolean {
  return mentionsVehicleWrap(extractOrderFactsForWrapDetection(prompt));
}

/**
 * Vai pašpārbaude drīkst PRASĪT pieminēt aplīmējumu: tikai avotu dati un operatora piezīmes. AI rakstītie lauki
 * (komentāri, verdikti, melnraksts, riska karte) un vispārīgās zināšanas šeit neskaitās.
 */
export function mentionsVehicleWrapInOrderFacts(prompt: string): boolean {
  let t = extractOrderFactsForWrapDetection(prompt);
  t = cutBetween(t, ORDER_COMMENTS_HEADER, ORDER_COMMENTS_END);
  t = cutBetween(t, "=== Esošais melnraksts", "=== BEIGAS ESOŠAJAM MELNRAKSTAM ===");
  const knowledge = t.indexOf(AI_GENERAL_KNOWLEDGE_HEADER);
  if (knowledge >= 0) t = t.slice(0, knowledge);
  t = t
    .split(/(?=^### )/m)
    .filter((block) => !/^### (?:Citu lauku verdikti|Gatavo PROVIN audita komentāru stila|Audita piezīmes un melnraksti)/.test(block))
    .join("")
    .replace(/RISKA KARTE \(JSON[^\n]*\n[^\n]*/g, "");
  return assertsVehicleWrap(t);
}
