import {
  LISTING_PEEK_COMMENT_CLOSER,
  LISTING_PEEK_TOPICS,
  listingPeekPhraseById,
  type ListingPeekPhrase,
  type ListingPeekTopicId,
} from "@/lib/listing-peek-comment-presets";
import {
  LISTING_PEEK_CLOSER_TEMPLATE_ID,
  isListingPeekCustomId,
  listingPeekPhraseTemplateId,
} from "@/lib/messages/listing-peek-template-defs";
import type { MessageTemplateCustom, MessageTemplatesDoc } from "@/lib/messages/types";
import {
  QUICK_EVAL_COMMENT_ISSUE_LABEL,
  quickEvalRawCommentIssues,
  type QuickEvalOffer,
} from "@/lib/quick-eval-summary";

/**
 * Ātrās atbildes teikumi ar operatora labojumiem un paša pieliktajiem (glabā «Tekstu šabloni» dokuments).
 * Tīra loģika: serveris to padod lapai, lapa meklē un liek tekstā.
 */
export type ListingPeekLibraryPhrase = Pick<ListingPeekPhrase, "id" | "label" | "text"> & {
  /** Tikai koda teikumiem: AI norādēm, kad kuru lietot. */
  tone?: ListingPeekPhrase["tone"];
  templateId: string;
  custom?: boolean;
  edited?: boolean;
};

export type ListingPeekLibraryTopic = { id: ListingPeekTopicId; title: string; phrases: ListingPeekLibraryPhrase[] };

export type ListingPeekLibrary = { topics: ListingPeekLibraryTopic[]; closer: string };

export const LISTING_PEEK_PHRASE_MAX = 800;
export const LISTING_PEEK_LABEL_MAX = 40;

export function listingPeekTopicId(raw: unknown): ListingPeekTopicId | null {
  return LISTING_PEEK_TOPICS.find((t) => t.id === raw)?.id ?? null;
}

export function buildListingPeekLibrary(doc?: Pick<MessageTemplatesDoc, "overrides" | "custom"> | null): ListingPeekLibrary {
  const override = (id: string) => doc?.overrides?.[id]?.body?.trim() ?? "";
  const custom = Object.entries(doc?.custom ?? {}).filter(([id, c]) => isListingPeekCustomId(id) && c?.body?.trim() && c?.label?.trim());
  return {
    closer: override(LISTING_PEEK_CLOSER_TEMPLATE_ID) || LISTING_PEEK_COMMENT_CLOSER,
    topics: LISTING_PEEK_TOPICS.map((t) => ({
      id: t.id,
      title: t.title,
      phrases: [
        ...t.phrases.map((p) => {
          const templateId = listingPeekPhraseTemplateId(p.id);
          const own = override(templateId);
          return { id: p.id, label: p.label, tone: p.tone, text: own || p.text, templateId, ...(own && own !== p.text ? { edited: true } : {}) };
        }),
        ...custom
          .filter(([, c]) => c.topic === t.id)
          .map(([id, c]) => ({ id, label: c.label.trim(), text: c.body.trim(), templateId: id, custom: true })),
      ],
    })),
  };
}

export function libraryPhraseText(lib: ListingPeekLibrary, phraseId: string): string {
  for (const t of lib.topics) for (const p of t.phrases) if (p.id === phraseId) return p.text;
  return listingPeekPhraseById(phraseId);
}

/** Teikumi, kurus sūtīšanas aizsargs nevērtē: tie jau pārbaudīti, kad saglabāti. */
export function libraryApprovedTexts(lib: ListingPeekLibrary): string[] {
  return [lib.closer, ...lib.topics.flatMap((t) => t.phrases.map((p) => p.text))];
}

export function libraryOfferSentence(lib: ListingPeekLibrary, offer: QuickEvalOffer): string {
  if (offer === "audits") return lib.closer;
  if (offer === "dealer") return libraryPhraseText(lib, "recommendation-dilera-dati");
  return "";
}

const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

/** Meklē nosaukumā, tēmā un tekstā; garumzīmes nav obligātas. */
export function searchListingPeekLibrary(lib: ListingPeekLibrary, query: string): ListingPeekLibraryTopic[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return lib.topics;
  return lib.topics.flatMap((t) => {
    const phrases = t.phrases.filter((p) => {
      const hay = fold(`${t.title} ${p.label} ${p.text}`);
      return words.every((w) => hay.includes(w));
    });
    return phrases.length ? [{ ...t, phrases }] : [];
  });
}

/** Klienta teikuma pārbaude pirms saglabāšanas. `base` - noklusējums: ko tas jau satur, tas ir apstiprināts. */
export function listingPeekPhraseErrors(text: string, base = ""): string[] {
  const t = text.trim();
  if (t.length < 8) return ["Teikums ir par īsu."];
  const errors: string[] = [];
  if (t.length > LISTING_PEEK_PHRASE_MAX) errors.push(`Teikums ir par garu (līdz ${LISTING_PEEK_PHRASE_MAX} zīmēm).`);
  if (/\{\{|\}\}/.test(t)) errors.push("Teikumā nevar būt mainīgie.");
  if (/[\u2013\u2014]/.test(t)) errors.push("Lieto īso defisi «-».");
  const known = new Set(base ? quickEvalRawCommentIssues(base) : []);
  const issues = quickEvalRawCommentIssues(t).filter((k) => !known.has(k));
  if (issues.length) errors.push(`Tekstā: ${issues.map((k) => QUICK_EVAL_COMMENT_ISSUE_LABEL[k]).join(", ")}.`);
  return errors;
}

export function parseListingPeekCustomInput(
  raw: { topic?: unknown; label?: unknown; body?: unknown },
  now: string,
  by: string,
): { ok: true; value: MessageTemplateCustom } | { ok: false; errors: string[] } {
  const topic = listingPeekTopicId(raw.topic);
  const label = typeof raw.label === "string" ? raw.label.replace(/\s+/g, " ").trim().slice(0, LISTING_PEEK_LABEL_MAX) : "";
  const body = typeof raw.body === "string" ? raw.body.replace(/\s+/g, " ").trim() : "";
  const errors = [...(topic ? [] : ["Izvēlies tēmu."]), ...(label ? [] : ["Ieraksti nosaukumu."]), ...listingPeekPhraseErrors(body)];
  if (errors.length || !topic) return { ok: false, errors };
  return { ok: true, value: { topic, label, body, updatedAt: now, updatedBy: by } };
}
