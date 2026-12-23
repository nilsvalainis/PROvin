/**
 * AI melnraksts pa laukiem, lai pēc sūtīšanas redz, ko cilvēks tajā izlaboja (loģiski workspace.aiDrafts[field]).
 * Fiziski: atsevišķs dokuments (`ai-training/drafts/<id>.json`), ne pasūtījuma JSON. Gala teksts ir sūtījuma
 * momentuzņēmumā (`client-report-comment-snapshots`).
 */
import { claimKey } from "@/lib/training-claim-similarity";
import { splitSentences } from "@/lib/unit-facts/check";

export type AiDraftFieldMeta = {
  model: string;
  promptVersion: string;
  text: string;
  ts: string;
};

export type WorkspaceAiDrafts = Record<string, AiDraftFieldMeta>;
export const AI_DRAFT_FIELD_KEYS = [
  "technical_risks",
  "inspection",
  "summary",
  "seller",
  "price",
  "mileage",
  "incidents",
  "sources_comparison",
  "source",
] as const;

export type AiDraftFieldKey = (typeof AI_DRAFT_FIELD_KEYS)[number];

const URL_FIELD: Array<[RegExp, string]> = [
  [/technical-risk/i, "technical_risks"],
  [/inspection/i, "inspection"],
  [/summary-analysis/i, "summary"],
  [/seller/i, "seller"],
  [/price-analysis/i, "price"],
  [/mileage/i, "mileage"],
  [/incidents/i, "incidents"],
  [/sources-comparison/i, "sources_comparison"],
  [/source-comment/i, "source"],
];

export function aiDraftFieldFromAiUrl(url: string): string | null {
  const path = url.split("?")[0] ?? url;
  for (const [re, field] of URL_FIELD) {
    if (re.test(path)) return field;
  }
  return null;
}

export function parseAiDraftMeta(raw: unknown): AiDraftFieldMeta | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.text !== "string" || !o.text.trim()) return null;
  return {
    model: typeof o.model === "string" && o.model.trim() ? o.model.trim().slice(0, 80) : "unknown",
    promptVersion:
      typeof o.promptVersion === "string" && o.promptVersion.trim()
        ? o.promptVersion.trim().slice(0, 40)
        : "",
    text: o.text.trim().slice(0, 24_000),
    ts: typeof o.ts === "string" && o.ts.trim() ? o.ts.trim() : new Date().toISOString(),
  };
}

/** No jaunā AI teksta izņem teikumus, ko pirms tam ar roku ierakstīja cilvēks (tie nebija iepriekšējā AI tekstā). */
export function withoutManualSentences(text: string, manualBase: string, prevDraft: string): string {
  const ai = new Set(splitSentences(prevDraft).map(claimKey));
  const manual = new Set(splitSentences(manualBase).map(claimKey).filter((k) => !ai.has(k)));
  return splitSentences(text)
    .filter((s) => !manual.has(claimKey(s)))
    .join("\n");
}
