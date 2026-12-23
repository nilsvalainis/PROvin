import "server-only";

/**
 * AI apmācība (TRAINING_V2): nosūtīta atskaite -> kandidāti -> cilvēka lēmums -> AI konteksts.
 * Pati apmācība AI neizsauc (0 €). Neviena kļūda šeit neaptur ne sūtīšanu, ne AI rakstīšanu.
 */
import { readAiDraftRevisions } from "@/lib/admin-ai-field-revisions-store";
import { engineFamilyLearningKeys } from "@/lib/admin-audit-learning-keys";
import { fitKnowledgeForAi, itemsForAiContext } from "@/lib/admin-audit-knowledge-items-logic";
import {
  readKnowledgeItemsDoc,
  recordKnowledgeUsage,
  saveCandidateKnowledgeItems,
} from "@/lib/admin-audit-knowledge-items-store";
import type { KnowledgeItem } from "@/lib/admin-audit-knowledge-items-types";
import type { OrderDraftState } from "@/lib/admin-order-draft-types";
import { mergeSourceBlocksWithDefaults, type WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";
import { extractVehicleReportFingerprint, type VehicleReportFingerprint } from "@/lib/admin-vehicle-report-fingerprint";
import { collectAiCommentFinalTexts } from "@/lib/client-report-comment-snapshot-core";
import { isTrainingV2Enabled } from "@/lib/feature-flags-v2";
import { fingerprintLearningKey } from "@/lib/provin-aggregate-case-rules";
import { candidatesFromSentReport } from "@/lib/training-corrections";
import { trainingIdentifiers, type TrainingVehicle } from "@/lib/training-guards";

function vehicleFromFingerprint(fp: VehicleReportFingerprint): TrainingVehicle {
  return {
    aggregate: fp.engineCode.trim() || fingerprintLearningKey(fp),
    vehicleText: [fp.makeModel, fp.year, fp.engineCode, fp.typeCode, fp.fuelType, fp.transmission].filter(Boolean).join(" "),
    year: fp.year,
  };
}

export function draftIsSentToClient(draft: OrderDraftState): boolean {
  return Boolean(draft.clientReportReadyAt?.trim());
}

export type SentReportSource = {
  sessionId: string;
  draft: OrderDraftState;
  /** Sūtījuma momentuzņēmuma lauki; nav - melnraksta teksti. */
  finalFields?: Record<string, string>;
};

/** Kandidāti no vienas nosūtītas atskaites (neko neraksta). */
export async function candidatesForSentOrder(input: SentReportSource): Promise<KnowledgeItem[]> {
  const { draft, sessionId } = input;
  const ws = draft.workspace;
  if (!ws) return [];
  const e = draft.orderEdits ?? {};
  const blocks = mergeSourceBlocksWithDefaults(ws.sourceBlocks as WorkspaceSourceBlocks);
  const vehicle = vehicleFromFingerprint(extractVehicleReportFingerprint(blocks, { vin: e.vin?.trim() || null }));
  const drafts = await readAiDraftRevisions(sessionId);
  return candidatesFromSentReport({
    sessionId,
    vehicle,
    identifiers: trainingIdentifiers([
      e.vin,
      e.licensePlate,
      e.customerName,
      e.customerEmail,
      e.customerPhone,
      e.invoiceBuyer?.companyName,
      blocks.csdd.registrationNumber,
      blocks.csdd.registry?.data?.registrationNumber,
    ]),
    drafts: Object.fromEntries(Object.entries(drafts).map(([k, v]) => [k, v.text])),
    finals: input.finalFields ?? collectAiCommentFinalTexts(draft),
  });
}

/** Izsauc pēc atskaites nosūtīšanas. Karogs izslēgts vai jebkāda kļūda - nekas nenotiek. */
export async function learnFromSentReport(input: SentReportSource): Promise<number> {
  if (!isTrainingV2Enabled()) return 0;
  try {
    const items = await candidatesForSentOrder(input);
    if (items.length > 0) await saveCandidateKnowledgeItems(items);
    return items.length;
  } catch (e) {
    console.warn("[ai-training] learn_failed", { sessionId: input.sessionId, message: (e instanceof Error ? e.message : String(e)).slice(0, 160) });
    return 0;
  }
}

/** Kļūda (piem. krātuve neatbild) - AI turpina bez iemācītā. */
export async function buildTrainingV2KnowledgeContext(input: {
  sourceBlocks: WorkspaceSourceBlocks;
  vin?: string | null;
  manufactureYear?: number | null;
  sessionId?: string | null;
}): Promise<string> {
  try {
    const fp = extractVehicleReportFingerprint(mergeSourceBlocksWithDefaults(input.sourceBlocks), {
      vin: input.vin,
      manufactureYear: input.manufactureYear,
    });
    const keys = [fp.engineCode.trim(), ...engineFamilyLearningKeys(fp.engineCode), fingerprintLearningKey(fp)].filter(
      (k) => k && k !== "UNKNOWN",
    );
    if (keys.length === 0) return "";
    const { vehicleText, year } = vehicleFromFingerprint(fp);
    const { approved, rejected, text } = fitKnowledgeForAi(itemsForAiContext(await readKnowledgeItemsDoc(), keys, { vehicleText, year }));
    const sessionId = input.sessionId?.trim();
    if (sessionId && text) {
      const pick = (i: KnowledgeItem) => ({ id: i.id, aggregate: i.aggregate, claim: i.claim });
      await recordKnowledgeUsage({
        sessionId,
        at: new Date().toISOString(),
        approved: approved.map(pick),
        rejected: rejected.map(pick),
      }).catch(() => undefined);
    }
    return text;
  } catch (e) {
    console.warn("[ai-training] context_failed", (e instanceof Error ? e.message : String(e)).slice(0, 160));
    return "";
  }
}
