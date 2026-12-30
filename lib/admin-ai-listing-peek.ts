import "server-only";

import { adminGenerateJsonText } from "@/lib/admin-ai-dispatch";
import { finalizeGeneratedComment } from "@/lib/admin-ai-polish";
import { AI_LISTING_PEEK_COMMENT_SYSTEM } from "@/lib/admin-ai-prompts";
import { appendAiOperatorNotesSection } from "@/lib/admin-ai-operator-notes";
import type { AiAdminModelTier } from "@/lib/ai-admin-model-tier";
import {
  assembleListingPeekCustomerComment,
  parseListingPeekAiPayload,
  stripListingPeekCommentLeadingGreeting,
  stripListingPeekMarkdown,
  type ListingPeekTopicId,
} from "@/lib/listing-peek-comment-presets";
import { buildListingPeekLibrary, type ListingPeekLibraryTopic } from "@/lib/listing-peek-library";
import { formatListingAiSnapshotForAi } from "@/lib/listing-scrape";
import { fetchListingAiSnapshot } from "@/lib/listing-scrape-server";
import { QUICK_EVAL_COMMENT_SOFT_MAX } from "@/lib/quick-eval-summary";
import { readMessageTemplatesDoc } from "@/lib/messages/message-templates-store";
import { finalizeProvinExpertAiComment } from "@/lib/source-summary-comment-format";

function listingPeekPhraseBank(topics: readonly ListingPeekLibraryTopic[]): string {
  return topics.map((topic) => {
    const phrases = topic.phrases.map((p) => (p.tone ? `- ${p.tone} (${p.label}): ${p.text}` : `- ${p.label}: ${p.text}`)).join("\n");
    return `${topic.title} (${topic.id}):\n${phrases}`;
  }).join("\n\n");
}

function polishPeekLines(lines: Record<ListingPeekTopicId, string>): Record<ListingPeekTopicId, string> {
  const next = { ...lines };
  for (const id of Object.keys(next) as ListingPeekTopicId[]) {
    const t = next[id]?.trim();
    next[id] = t ? finalizeProvinExpertAiComment(stripListingPeekMarkdown(t)) : "";
  }
  return next;
}

export async function generateListingPeekCommentWithAi(input: {
  listingUrl: string;
  operatorNotes?: string;
  existingDraftPlain?: string;
  modelTier?: AiAdminModelTier | null;
  /** Bezmaksas avotu kopsavilkums (CSDD, sludinājuma vēsture, ārzemju reģistri). */
  registryContext?: string;
}): Promise<{
  closer: boolean;
  lines: Record<ListingPeekTopicId, string>;
  text: string;
}> {
  const listingUrl = input.listingUrl.trim();
  if (!listingUrl) throw new Error("empty_order_context");

  const library = buildListingPeekLibrary(await readMessageTemplatesDoc().catch(() => null));
  const snapshot = await fetchListingAiSnapshot(listingUrl);
  const listingBlock = formatListingAiSnapshotForAi(snapshot);

  const userPrompt = appendAiOperatorNotesSection(
    [
      `Sludinājuma saite: ${listingUrl}`,
      "",
      listingBlock,
      "",
      ...(input.registryContext?.trim()
        ? [
            "Bezmaksas reģistru dati par šo auto (izmanto nobraukumam, negadījumiem, tehniskajam stāvoklim):",
            input.registryContext.trim(),
            "",
          ]
        : []),
      "Sagatavju frāzes (drīksti izmantot vārds vārdā, ja der):",
      listingPeekPhraseBank(library.topics),
      "",
      "Atbildi tikai ar JSON (odometer, incidents, technical, seller, photos, dealer, recommendation, closer, letter).",
      `letter ir īss: 3-5 teikumi, līdz ${QUICK_EVAL_COMMENT_SOFT_MAX} zīmēm. Tikai galvenie signāli - bez dzinēja vai ātrumkārbas skaidrojumiem un mezglu uzskaitījuma, ja operators to nav prasījis.`,
      "letter ir pilnā klienta vēstule — saglabā operatora specifiskos teikumus no melnraksta.",
    ].join("\n"),
    {
      operatorNotes: input.operatorNotes,
      existingDraftPlain: input.existingDraftPlain,
    },
  );

  const raw = await adminGenerateJsonText({
    modelTier: input.modelTier,
    systemInstruction: AI_LISTING_PEEK_COMMENT_SYSTEM,
    userPrompt,
    temperature: 0.25,
  });

  const parsed = parseListingPeekAiPayload(raw);
  if (!parsed) throw new Error("ai_invalid_json");
  const lines = polishPeekLines(parsed.lines);
  if (!Object.values(lines).some((v) => v.trim()) && !parsed.letter?.trim()) {
    throw new Error("ai_invalid_json");
  }

  const closer = parsed.closer;
  const assembled = stripListingPeekCommentLeadingGreeting(
    finalizeProvinExpertAiComment(
      stripListingPeekMarkdown(
        parsed.letter?.trim() || assembleListingPeekCustomerComment({ closer, lines }),
      ),
    ),
  ).trim();
  const text = (await finalizeGeneratedComment(assembled)).trim();
  if (!text) throw new Error("ai_invalid_json");
  return {
    closer,
    lines,
    text,
  };
}
