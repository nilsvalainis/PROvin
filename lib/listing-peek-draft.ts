/** Ātrā vērtējuma komentāra melnraksts: ievades pārbaude un sākuma teksta izvēle (bez servera atkarībām). */

export const LISTING_PEEK_DRAFT_MAX_LEN = 8000;
export const LISTING_PEEK_DRAFT_BY_MAX = 40;
export const LISTING_PEEK_DRAFT_DEBOUNCE_MS = 1500;

export type ListingPeekDraftInput = { id: string; text: string; by?: string };

export function parseListingPeekDraftInput(
  raw: unknown,
): { ok: true; value: ListingPeekDraftInput } | { ok: false } {
  if (!raw || typeof raw !== "object") return { ok: false };
  const o = raw as Record<string, unknown>;
  const id = typeof o.id === "string" ? o.id.trim() : "";
  if (!id || typeof o.text !== "string") return { ok: false };
  if (o.text.length > LISTING_PEEK_DRAFT_MAX_LEN) return { ok: false };
  const by = typeof o.by === "string" ? o.by.trim().slice(0, LISTING_PEEK_DRAFT_BY_MAX) : "";
  return { ok: true, value: { id, text: o.text, ...(by ? { by } : {}) } };
}

type CommentSource = "ai" | "template" | "manual" | "sent";
export type InitialComment = { text: string; at: string | null; source: CommentSource };

/** Melnraksts (ja komentārs vēl nav nosūtīts) vienmēr uzvar AI/šablonu sākumtekstu - rokas tekstu sistēma nepārraksta. */
export function pickInitialComment(input: {
  draft?: { text?: string; at?: string } | null;
  fallback: InitialComment;
  sent: boolean;
}): InitialComment {
  const text = input.draft?.text ?? "";
  if (!input.sent && text.trim()) {
    return { text, at: input.draft?.at ?? null, source: "manual" };
  }
  return input.fallback;
}

export function formatDraftSavedLabel(iso: string, timeZone = "Europe/Riga"): string {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return "";
  const hm = new Intl.DateTimeFormat("lv-LV", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone }).format(d);
  return `Melnraksts saglabāts ${hm}`;
}
