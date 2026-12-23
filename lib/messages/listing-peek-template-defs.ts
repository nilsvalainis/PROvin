import { LISTING_PEEK_COMMENT_CLOSER, LISTING_PEEK_TOPICS } from "@/lib/listing-peek-comment-presets";
import type { MessageTemplateDef } from "@/lib/messages/types";

/**
 * Ātro vērtējumu teikumi kopējā šablonu mehānismā: labojums, vēsture un «Atjaunot noklusējumu» strādā tāpat
 * kā pārējiem šabloniem. Noklusējuma teksti ir `listing-peek-comment-presets`.
 */
export const LISTING_PEEK_CLOSER_TEMPLATE_ID = "peek.closer";
const PHRASE_PREFIX = "peek.phrase.";
const CUSTOM_PREFIX = "peek.custom.";

export const listingPeekPhraseTemplateId = (phraseId: string) => `${PHRASE_PREFIX}${phraseId}`;
export const isListingPeekTemplateId = (id: string) => id === LISTING_PEEK_CLOSER_TEMPLATE_ID || id.startsWith(PHRASE_PREFIX);
export const isListingPeekCustomId = (id: string) => /^peek\.custom\.[a-z0-9]{6,40}$/.test(id);
export const newListingPeekCustomId = (nowMs: number, salt = Math.random()) =>
  `${CUSTOM_PREFIX}${nowMs.toString(36)}${Math.floor(salt * 1e9).toString(36)}`;

export const LISTING_PEEK_TEMPLATE_DEFS: readonly MessageTemplateDef[] = [
  ...LISTING_PEEK_TOPICS.flatMap((t) =>
    t.phrases.map((p) => ({
      id: listingPeekPhraseTemplateId(p.id),
      channel: "peek" as const,
      group: t.title,
      title: p.label,
      body: p.text,
      vars: [],
    })),
  ),
  {
    id: LISTING_PEEK_CLOSER_TEMPLATE_ID,
    channel: "peek",
    group: "Piedāvājums",
    title: "AUDITS (noslēgums)",
    body: LISTING_PEEK_COMMENT_CLOSER,
    vars: [],
  },
];
