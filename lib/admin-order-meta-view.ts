/**
 * Pasūtījuma meta bloki adminā (Nils 02.12, optimizācija 5-6): maksājuma statuss latviski
 * un klienta komentāra atdalīšana no servera tehniskajām atzīmēm (`partner_id=…`, `wallet_txn=…`).
 * Dati glabājas kā līdz šim - mainās tikai tas, kā tos rāda.
 */
import { externalPlainTextToRichSeed } from "@/lib/admin-rich-comment-html";
import { clientVisibleComment } from "@/lib/client-comment-sanitize";

/** Stripe `payment_status` latviski («paid» → «Apmaksāts»). Nezināmu vērtību atstāj kā ir. */
export function adminPaymentStatusLv(status: string | null | undefined): string {
  const s = (status ?? "").trim().toLowerCase();
  if (s === "paid") return "Apmaksāts";
  if (s === "unpaid") return "Nav apmaksāts";
  if (s === "no_payment_required") return "Bez maksas";
  return (status ?? "").trim() || "-";
}

const TAG_RE = /<[^>]+>/g;
/** Servera atzīmes `atslēga=vērtība` (tās pašas, ko `clientVisibleComment` izmet klienta tekstam). */
const TECH_SEGMENT_RE = /^(?:[a-z][a-z0-9]*_[a-z0-9_]+|lot|source|ref|fulfillment|plan)=/i;
const B2B_PREFIX_RE = /^B2B(?:\s+(?:business|dealer|dealer_raw|dealer_pro|wallet))?$/i;

function plainLines(raw: string): string[] {
  return raw
    .replace(/<\/(p|div|li)>|<br\s*\/?>/gi, "\n")
    .replace(TAG_RE, "")
    .replace(/&nbsp;| /g, " ")
    .replace(/\r\n/g, "\n")
    .split("\n");
}

/** Tehniskās atzīmes no piezīmēm tādā secībā, kā glabātas (bez klienta teksta). */
export function orderNotesTechnicalParts(raw: string | null | undefined): string[] {
  const out: string[] = [];
  for (const line of plainLines(raw ?? "")) {
    if (!line.includes("=") && !/\bB2B\b/.test(line)) continue;
    for (const seg of line.split(/\s*·\s*/)) {
      const s = seg.trim();
      if (s && (B2B_PREFIX_RE.test(s) || TECH_SEGMENT_RE.test(s))) out.push(s);
    }
  }
  return out;
}

export type AdminOrderNotesView = {
  /** Klienta brīvais teksts (var būt bagātināts HTML), tukšs, ja nav. */
  clientText: string;
  /** Servera atzīmes; tukšs saraksts parastam pasūtījumam. */
  technical: string[];
};

export function splitOrderNotesForAdmin(raw: string | null | undefined): AdminOrderNotesView {
  const technical = orderNotesTechnicalParts(raw);
  if (technical.length === 0) return { clientText: raw ?? "", technical };
  return { clientText: clientVisibleComment(raw) ?? "", technical };
}

/**
 * Pēc klienta komentāra labošanas atzīmes paliek priekšā (tā pati secība, « · » aiz katras),
 * lai partnera / maka parseri (`partner_company=([^·]+)` u.c.) nolasa to pašu, ko agrāk.
 */
export function composeOrderNotes(technical: readonly string[], clientText: string): string {
  if (technical.length === 0) return clientText;
  const head = technical.join(" · ");
  const plain = clientText.replace(TAG_RE, "").replace(/&nbsp;| /g, " ").trim();
  return plain ? `${head} · ${clientText.trim()}` : head;
}

const HAS_TAG_RE = /<[a-z][^>]*>/i;

/**
 * Darba zonas «Klienta komentārs» redaktora vērtība: tikai klienta teksts (servera atzīmes
 * nekad redaktorā). Vienkāršu tekstu (no Stripe / partnera formas) pārvērš bagātinātā sēklā,
 * lai rindu pārnesumi saglabājas.
 */
export function adminNotesEditorValue(mergedNotes: string, editedLocally: boolean): string {
  const { clientText, technical } = splitOrderNotesForAdmin(mergedNotes);
  if (technical.length === 0) return editedLocally ? mergedNotes : externalPlainTextToRichSeed(mergedNotes);
  if (editedLocally || !clientText.trim() || HAS_TAG_RE.test(clientText)) return clientText;
  return externalPlainTextToRichSeed(clientText);
}

/** Redaktora izmaiņa -> glabājamās piezīmes: atzīmes priekšā nemainītas, aiz tām klienta teksts. */
export function adminNotesFromEditor(mergedNotes: string, editorValue: string): string {
  return composeOrderNotes(orderNotesTechnicalParts(mergedNotes), editorValue);
}
