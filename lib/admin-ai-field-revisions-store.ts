import "server-only";

/**
 * Pēdējais AI teksts pa laukiem - lai pēc sūtīšanas redzētu, ko cilvēks tajā izlaboja (TRAINING_V2).
 * Viens mazs dokuments uz pasūtījumu (`ai-training/drafts/<id>.json`); e-pasti un tālruņi izņemti.
 */

import { readTrainingDoc, updateTrainingDoc } from "@/lib/ai-training-doc-store";
import { parseAiDraftMeta, withoutManualSentences, type AiDraftFieldMeta, type WorkspaceAiDrafts } from "@/lib/admin-ai-draft-fields";
import { isSafeOrderDraftSessionId } from "@/lib/admin-order-draft-store";
import { scrubCommentSnapshotText } from "@/lib/client-report-comment-snapshot-core";

const docName = (sessionId: string) => `ai-training/drafts/${sessionId}.json`;

function parseDrafts(raw: Record<string, unknown> | null): WorkspaceAiDrafts {
  const out: WorkspaceAiDrafts = {};
  const src = raw?.fields && typeof raw.fields === "object" ? (raw.fields as Record<string, unknown>) : {};
  for (const [k, v] of Object.entries(src)) {
    const d = parseAiDraftMeta(v);
    if (d) out[k] = d;
  }
  return out;
}

export async function recordAiDraftRevision(input: {
  sessionId: string;
  field: string;
  draft: AiDraftFieldMeta;
  /** Lauka teksts pirms AI (ar roku labots) - tā teikumi nav AI teksts, tāpēc paliek kā labojums. */
  manualBase?: string;
}): Promise<void> {
  const { sessionId, field } = input;
  if (!isSafeOrderDraftSessionId(sessionId) || !field) return;
  await updateTrainingDoc(docName(sessionId), (raw) => {
    const fields = parseDrafts(raw);
    const prev = fields[field]?.text;
    const text = input.manualBase && prev ? withoutManualSentences(input.draft.text, input.manualBase, prev) : input.draft.text;
    const draft = parseAiDraftMeta({ ...input.draft, text: scrubCommentSnapshotText(text) });
    if (!draft) return { result: undefined };
    return { next: { version: 1, fields: { ...fields, [field]: draft } }, result: undefined };
  });
}

export async function readAiDraftRevisions(sessionId: string): Promise<WorkspaceAiDrafts> {
  return isSafeOrderDraftSessionId(sessionId) ? parseDrafts(await readTrainingDoc(docName(sessionId))) : {};
}
