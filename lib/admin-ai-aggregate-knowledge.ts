import "server-only";

import fs from "fs/promises";
import path from "path";
import type { OrderDraftState } from "@/lib/admin-order-draft-types";
import { applyClientWordingReplacements } from "@/lib/provin-client-wording";
import {
  draftQualifiesForAggregateLearning,
  extractLearningSnippetsFromDraft,
} from "@/lib/admin-audit-learning-extract";
import {
  extractVehicleReportFingerprint,
  formatVehicleFingerprintLabel,
  type VehicleReportFingerprint,
} from "@/lib/admin-vehicle-report-fingerprint";
import {
  mergeSourceBlocksWithDefaults,
  type WorkspaceSourceBlocks,
} from "@/lib/admin-source-blocks";
import {
  formatAggregateCasePacksForAi,
  fingerprintLearningKey,
  selectAggregateCasePacks,
} from "@/lib/provin-aggregate-case-rules";
import {
  getAuditLearningsForKeys,
  invalidateAuditLearningsCache,
  listAllAuditLearningKeys,
  readAllAuditLearningEntries,
  upsertAuditAggregateLearning,
  type AuditAggregateLearningEntry,
} from "@/lib/admin-audit-learnings-store";
import { learningEntryIsInjectable } from "@/lib/admin-audit-learnings-types";
import { engineFamilyLearningKeys } from "@/lib/admin-audit-learning-keys";
import { isTechRiskV2Enabled } from "@/lib/admin-ai-tech-pipeline-config";
import {
  buildPromotionCandidates,
  clipPromotionMarkdown,
  formatPromotionCandidatesMarkdown,
} from "@/lib/admin-audit-knowledge-promote";
import {
  getOrderDraftBlobConfig,
  getOrderDraftStorageDir,
  isSafeOrderDraftSessionId,
  readOrderDraftForList,
} from "@/lib/admin-order-draft-store";
import { list } from "@vercel/blob";
import { isTrainingV2Enabled } from "@/lib/feature-flags-v2";

export { draftQualifiesForAggregateLearning, extractLearningSnippetsFromDraft };

export const AI_AGGREGATE_KNOWLEDGE_RULES = `PROVIN AGGREGĀTU ZINĀŠANAS (statiskā bāze + mācījumi no iepriekšējām atskaitēm):
- Kombinē zemāk esošās ražotāju/agregātu pakas ar AKTĪVĀ pasūtījuma datiem un (ja ir) vēsturisko auditu fragmentiem.
- Katru agregāta risku klasificē: **galvenais pirkuma risks** / **ierasta uzturēšanas izmaksa** / **pārbaudāms klātienē, nav pirkuma šķērslis**.
- **1. Tehnisko risku analīze** - detalizēta agregātu forenzika (LENGTH CEILINGS: 4-7 sadaļas, tik, cik ir konkrēta materiāla); **2. Ieteikumi** - pircēja soļi (redzēt/dzirdēt/izmērīt/vaicāt), ne risku spogulis; **3. Kopsavilkums** - pēc KOPSAVILKUMA FORMAS, bez garas tehniskās dublikācijas un BEZ cenu/EUR summām; **avotu/nobraukuma/negadījumu komentāri** - arī lieto šīs zināšanas, kur relevantas.
- Klientam raksti **TIKAI šim auto aktuālos mezglus**. Citu kodu vai paaudžu problēmas NEMINI, pat lai tās noliegtu. Dārgo ekstraprīkojumu nosauc tikai ja tas ŠAJĀ auto datos ir.
- Mācījumi no citām atskaitēm — tikai paraugi un forenzikas loģika; **nekopē** klienta VIN, km, datumus, EUR, pasūtījuma ID.
- Ja statiskā paka un mācījumi konfliktē ar aktīvā auto datiem — uzvar aktīvā pasūtījuma fakti.
- Kad zināms dzinēja kods (piem. OM654), prioritāri lieto ENGINE|kods mācījumus un sakrītošo paku — ne vispārīgu markas eseju.
- Pēc katras bagātīgas atskaites PROVIN saglabā anonimizētus mācījumus (arī pa dzinēja kodu un OM/M/N ģimeni) un atsvaidzina promotion kandidātus — uzskati tos par institucionālo atmiņu nākamajiem līdzīgiem agregātiem.`;

/** Tokenu budžets ✨ kontekstā (dārgais modelis). */
const AGGREGATE_CTX_MAX_PACKS = 3;
const AGGREGATE_CTX_MAX_LEARNING_KEYS = 3;
const AGGREGATE_CTX_MAX_SNIPPETS_PER_KEY = 4;
const AGGREGATE_CTX_MAX_CHARS = 7_500;
/** Kad zināms dzinēja kods — lielāks mācību logs (pašmācība no iepriekšējiem auditiem). */
const AGGREGATE_CTX_MAX_LEARNING_KEYS_WITH_ENGINE = 5;
const AGGREGATE_CTX_MAX_SNIPPETS_WITH_ENGINE = 6;
const AGGREGATE_CTX_MAX_CHARS_WITH_ENGINE = 10_500;

export { engineFamilyLearningKeys, engineLearningKey } from "@/lib/admin-audit-learning-keys";

/** Pēc veiksmīgas atskaites saglabāšanas — papildina mācījumu indeksu (fire-and-forget). */
export async function recordAuditAggregateLearningFromDraft(
  draft: OrderDraftState,
  sessionId?: string,
): Promise<void> {
  if (isTrainingV2Enabled()) {
    if (sessionId) {
      const { recordTrainingV2FromDraftForSession } = await import("@/lib/admin-audit-knowledge-v2");
      await recordTrainingV2FromDraftForSession(sessionId, draft);
    }
    return;
  }
  if (!draftQualifiesForAggregateLearning(draft)) return;
  const ws = draft.workspace!;
  const vin = draft.orderEdits.vin?.trim() || null;
  const fp = extractVehicleReportFingerprint(ws.sourceBlocks as WorkspaceSourceBlocks, { vin });
  const key = fingerprintLearningKey(fp);
  const snippets = extractLearningSnippetsFromDraft(draft);
  if (snippets.length === 0) return;
  const entry: AuditAggregateLearningEntry = {
    key,
    label: formatVehicleFingerprintLabel(fp),
    updatedAt: new Date().toISOString(),
    snippets,
    ...(isTechRiskV2Enabled() ? { status: "candidate" as const } : {}),
  };
  await upsertAuditAggregateLearning(entry);

  for (const engKey of engineFamilyLearningKeys(fp.engineCode)) {
    if (engKey === key) continue;
    await upsertAuditAggregateLearning({
      key: engKey,
      label: `ENGINE ${fp.engineCode}`,
      updatedAt: new Date().toISOString(),
      snippets,
      ...(isTechRiskV2Enabled() ? { status: "candidate" as const } : {}),
    });
  }

  // Atsvaidzina promotion kandidātus — operators / aģents var pārnest uz cieto paku.
  try {
    await promoteAuditKnowledgeCandidates({ writeFile: true });
  } catch {
    /* non-fatal */
  }
}

async function listOrderDraftSessionIdsFromFs(dir: string): Promise<string[]> {
  let names: string[] = [];
  try {
    names = await fs.readdir(dir);
  } catch {
    return [];
  }
  const ids: string[] = [];
  for (const name of names) {
    if (!name.endsWith(".json") || name.startsWith("_")) continue;
    const id = name.slice(0, -5);
    if (isSafeOrderDraftSessionId(id)) ids.push(id);
  }
  return ids;
}

async function listOrderDraftSessionIdsFromBlob(prefix: string, token: string): Promise<string[]> {
  const ids: string[] = [];
  let cursor: string | undefined;
  do {
    const page = await list({ prefix, token, cursor, limit: 1000, mode: "expanded" });
    for (const b of page.blobs) {
      if (!b.pathname.endsWith(".json")) continue;
      const id = b.pathname.slice(prefix.length, -".json".length);
      if (isSafeOrderDraftSessionId(id)) ids.push(id);
    }
    cursor = page.hasMore && page.cursor ? page.cursor : undefined;
  } while (cursor);
  return ids;
}

async function listAllOrderDraftSessionIdsForBackfill(): Promise<string[]> {
  const seen = new Set<string>();
  const dir = getOrderDraftStorageDir();
  if (dir) {
    for (const id of await listOrderDraftSessionIdsFromFs(dir)) seen.add(id);
  }
  const blob = getOrderDraftBlobConfig();
  if (blob) {
    for (const id of await listOrderDraftSessionIdsFromBlob(blob.prefix, blob.token)) seen.add(id);
  }
  return [...seen].filter((id) => !id.startsWith("demo_order_"));
}

export type AuditKnowledgeBackfillResult = {
  scanned: number;
  recorded: number;
  skipped: number;
  errors: number;
};

/** Lēts backfill — tikai lokālā ekstrakcija + Blob/FS write; **bez** Claude/Gemini API. */
export async function backfillAuditAggregateLearnings(opts?: {
  limit?: number;
}): Promise<AuditKnowledgeBackfillResult> {
  const limit = Math.min(500, Math.max(1, opts?.limit ?? 120));
  const ids = (await listAllOrderDraftSessionIdsForBackfill()).slice(0, limit);
  let recorded = 0;
  let skipped = 0;
  let errors = 0;
  const trainingV2 = isTrainingV2Enabled();
  for (const sessionId of ids) {
    try {
      const draft = await readOrderDraftForList(sessionId);
      if (!draft) {
        skipped += 1;
        continue;
      }
      if (trainingV2) {
        const { recordTrainingV2FromDraftForSession } = await import("@/lib/admin-audit-knowledge-v2");
        const saved = await recordTrainingV2FromDraftForSession(sessionId, draft);
        if (saved.length === 0) skipped += 1;
        else recorded += 1;
        continue;
      }
      if (!draftQualifiesForAggregateLearning(draft)) {
        skipped += 1;
        continue;
      }
      await recordAuditAggregateLearningFromDraft(draft, sessionId);
      recorded += 1;
    } catch {
      errors += 1;
    }
  }
  return { scanned: ids.length, recorded, skipped, errors };
}

export type AuditKnowledgePromoteResult = {
  candidateCount: number;
  markdownChars: number;
  outputPath: string | null;
  markdown: string;
};

/** Bez LLM — raksta kompaktu MD Claude pārskatam (`.data/…`). */
export async function promoteAuditKnowledgeCandidates(opts?: {
  writeFile?: boolean;
  minSnippets?: number;
  maxCandidates?: number;
}): Promise<AuditKnowledgePromoteResult> {
  const entries = await readAllAuditLearningEntries();
  const candidates = buildPromotionCandidates(entries, {
    minSnippets: opts?.minSnippets ?? 3,
    maxCandidates: opts?.maxCandidates ?? 24,
  });
  const markdown = clipPromotionMarkdown(
    formatPromotionCandidatesMarkdown(candidates, {
      generatedAt: new Date().toISOString(),
      sourceEntryCount: entries.length,
    }),
  );

  let outputPath: string | null = null;
  if (opts?.writeFile !== false) {
    const dir = getOrderDraftStorageDir() ?? path.join(process.cwd(), ".data");
    await fs.mkdir(dir, { recursive: true });
    outputPath = path.join(dir, "audit-knowledge-candidates.md");
    await fs.writeFile(outputPath, markdown, "utf8");
  }

  return {
    candidateCount: candidates.length,
    markdownChars: markdown.length,
    outputPath,
    markdown,
  };
}

async function rankLearningKeysForFingerprint(fp: VehicleReportFingerprint): Promise<string[]> {
  const primary = fingerprintLearningKey(fp);
  const allKeys = await listAllAuditLearningKeys();
  if (allKeys.length === 0) return [];

  const maxKeys = fp.engineCode
    ? AGGREGATE_CTX_MAX_LEARNING_KEYS_WITH_ENGINE
    : AGGREGATE_CTX_MAX_LEARNING_KEYS;

  const out: string[] = [];
  for (const engKey of engineFamilyLearningKeys(fp.engineCode)) {
    if (allKeys.includes(engKey) && !out.includes(engKey)) out.push(engKey);
  }
  if (allKeys.includes(primary) && !out.includes(primary)) out.push(primary);
  const make = fp.makeTokens[0] ?? "";
  const engine = fp.engineCode;
  for (const k of allKeys) {
    if (out.includes(k)) continue;
    if (engine && k.includes(engine)) out.push(k);
    else if (make && k.includes(make)) out.push(k);
  }
  return out.slice(0, maxKeys);
}

export type AggregateKnowledgeContextInput = {
  sourceBlocks: WorkspaceSourceBlocks;
  vin?: string | null;
  manufactureYear?: number | null;
  sessionId?: string | null;
};

function clipAggregateContext(parts: string[], maxChars: number): string {
  const joined = parts.filter(Boolean).join("\n\n");
  if (joined.length <= maxChars) return joined;
  return `${joined.slice(0, maxChars - 1).trim()}…`;
}

/** Statiskās paka + mācījumi — ar stingru rakstzīmju limitu (dārgais ✨ modelis). */
export async function buildAggregateKnowledgeAiContext(
  input: AggregateKnowledgeContextInput,
): Promise<string> {
  const blocks = mergeSourceBlocksWithDefaults(input.sourceBlocks);
  const fp = extractVehicleReportFingerprint(blocks, {
    vin: input.vin,
    manufactureYear: input.manufactureYear,
  });

  const hasSignal =
    fp.makeModel.trim().length > 2 ||
    fp.engineCode.length > 0 ||
    fp.makeTokens.length > 0 ||
    fp.modelTokens.length > 0;
  if (!hasSignal) return "";

  const packs = selectAggregateCasePacks(fp, { maxPacks: AGGREGATE_CTX_MAX_PACKS });
  const packText = formatAggregateCasePacksForAi(packs);

  if (isTrainingV2Enabled()) {
    const { buildTrainingV2KnowledgeContext } = await import("@/lib/admin-audit-knowledge-v2");
    const v2 = await buildTrainingV2KnowledgeContext({
      sourceBlocks: blocks,
      vin: input.vin,
      manufactureYear: input.manufactureYear,
      sessionId: input.sessionId,
    });
    return clipAggregateContext(
      [
        AI_AGGREGATE_KNOWLEDGE_RULES,
        `### Agregātu zināšanas šim auto (${formatVehicleFingerprintLabel(fp)})`,
        packText,
        v2,
      ],
      fp.engineCode ? AGGREGATE_CTX_MAX_CHARS_WITH_ENGINE : AGGREGATE_CTX_MAX_CHARS,
    );
  }

  const keys = await rankLearningKeysForFingerprint(fp);
  const learnings = (await getAuditLearningsForKeys(keys)).filter((e) =>
    learningEntryIsInjectable(e, isTechRiskV2Enabled()),
  );
  const maxSnippets = fp.engineCode
    ? AGGREGATE_CTX_MAX_SNIPPETS_WITH_ENGINE
    : AGGREGATE_CTX_MAX_SNIPPETS_PER_KEY;
  const maxChars = fp.engineCode
    ? AGGREGATE_CTX_MAX_CHARS_WITH_ENGINE
    : AGGREGATE_CTX_MAX_CHARS;

  const parts: string[] = [
    AI_AGGREGATE_KNOWLEDGE_RULES,
    `### Agregātu zināšanas šim auto (${formatVehicleFingerprintLabel(fp)})`,
    packText,
  ];

  if (learnings.length > 0) {
    parts.push("### Mācījumi no iepriekšējām PROVIN atskaitēm (anonimizēti, līdzīgs agregāts)");
    for (const e of learnings) {
      const body = e.snippets
        .slice(-maxSnippets)
        .map((s) => `- ${applyClientWordingReplacements(s)}`) // vecās atskaitēs vēl ir vārdnīcas «sliktie» vārdi
        .join("\n");
      parts.push(`#### ${e.label}\n${body}`);
    }
  }

  return clipAggregateContext(parts, maxChars);
}

export { invalidateAuditLearningsCache };
