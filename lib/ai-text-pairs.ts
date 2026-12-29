/**
 * AI teksts ģenerēšanas brīdī ↔ nosūtītais teksts (Nils 29.12.2026, FlashMax pret nosūtīto analīze 2.4): lai pēc
 * ~3 nedēļām būtu 90+ pilni pāri bez manuālas meklēšanas. Tīrs fails (tipi, ierakstu veidošana, pāri, glabāšanas
 * robežas) - krātuve `ai-text-pairs-store.ts`, lasīšana adminam `GET /api/admin/ai/text-pairs`.
 *
 * Saturs: tikai lauku teksti, kas jau ir pasūtījumā (bez e-pastiem, telefoniem, klienta vārda laukiem). Glabā
 * pēdējos `AI_TEXT_PAIRS_MAX_SESSIONS` pasūtījumus.
 */

import { scrubCommentSnapshotText } from "@/lib/client-report-comment-snapshot-core";

export const AI_TEXT_PAIRS_MAX_SESSIONS = 200;
/** Viena lauka teksta griesti (garākie PDF lauki ~16 000). */
export const AI_TEXT_PAIRS_MAX_TEXT = 20_000;

export type AiTextGeneratedSource = "flashmax" | "dealer_job";
/** `ai` - modeļa teksts pēc koda sargiem; `review` - pēc Opus pārskata (dīleris); `final` - ierakstītais. */
export type AiTextGeneratedStage = "ai" | "review" | "final";

export type AiTextGeneratedRecord = {
  kind: "generated";
  sessionId: string;
  /** Lauka atslēga (FlashMax `scope` / dīlera `comments`, `oilChangeIntervalNotes`). */
  field: string;
  source: AiTextGeneratedSource;
  stage: AiTextGeneratedStage;
  text: string;
  ts: string;
  model?: string;
  promptVersion?: string;
};

export type AiTextSentRecord = {
  kind: "sent";
  sessionId: string;
  ts: string;
  /** «audits» / «business» / «dealer» / «asv» vai cits sūtīšanas ceļš. */
  reportKind: string;
  /** Lauka atslēga -> teksts tā, kā tas bija sūtīšanas brīdī (vienkāršs teksts). */
  fields: Record<string, string>;
  pdfMd5?: string;
};

export type AiTextPairRecord = AiTextGeneratedRecord | AiTextSentRecord;

/** Kompakts, leksikogrāfiski kārtojams laiks (`20261229T183200123Z`). */
export function compactPairTimestamp(iso: string): string {
  return iso.replace(/[-:.]/g, "");
}

/** Drošs faila nosaukuma fragments lauka atslēgai. */
export function safePairFieldKey(field: string): string {
  return (field || "lauks").replace(/[^A-Za-z0-9_-]+/g, "_").slice(0, 60) || "lauks";
}

/** Ieraksta faila nosaukums sesijas mapē (katrs ieraksts savā failā - paralēli FlashMax darbi nepārraksta cits citu). */
export function pairRecordFileName(r: AiTextPairRecord): string {
  const ts = compactPairTimestamp(r.ts);
  return r.kind === "generated" ? `${ts}-gen-${r.source}-${r.stage}-${safePairFieldKey(r.field)}.json` : `${ts}-sent.json`;
}

function clip(text: string): string {
  // E-pasti / tālruņi komentāros nav vajadzīgi (drošībai - kā sūtījuma snapshotā).
  const t = scrubCommentSnapshotText((text ?? "").replace(/\r\n?/g, "\n").trim());
  return t.length > AI_TEXT_PAIRS_MAX_TEXT ? t.slice(0, AI_TEXT_PAIRS_MAX_TEXT) : t;
}

/**
 * FlashMax darba `scope` (`aiFieldJobScope`) -> nosūtītā snapshot lauka id (`collectAiCommentFinalTexts`), lai pāris
 * sakristu: `source_comment:auto_records` -> `source:auto_records`, `…:s0` -> `source:citi_avoti:0`, foto / sludinājums.
 */
export function pairFieldKeyFromScope(scope: string): string {
  if (scope === "listing_photo") return "listing:photoAnalysis";
  if (scope === "listing_sales") return "listing:listingSalesContext";
  if (scope === "listing_seller") return "seller";
  if (!scope.startsWith("source_comment:")) return scope;
  const [, block = "", ...rest] = scope.split(":");
  const section = rest.find((p) => /^s\d+$/.test(p));
  if (block === "citi_avoti" && section) return `source:citi_avoti:${section.slice(1)}`;
  const target = rest.find((p) => !/^s\d+$/.test(p));
  return target && target !== "comments" ? `source:${block}:${target}` : `source:${block}`;
}

export function buildGeneratedRecord(input: Omit<AiTextGeneratedRecord, "kind" | "ts" | "text"> & { text: string; now?: Date }): AiTextGeneratedRecord | null {
  const text = clip(input.text);
  if (!text || !input.sessionId) return null;
  return {
    kind: "generated",
    sessionId: input.sessionId,
    field: input.field,
    source: input.source,
    stage: input.stage,
    text,
    ts: (input.now ?? new Date()).toISOString(),
    ...(input.model ? { model: input.model } : {}),
    ...(input.promptVersion ? { promptVersion: input.promptVersion } : {}),
  };
}

export function buildSentRecord(input: {
  sessionId: string;
  reportKind: string;
  fields: Record<string, string | null | undefined>;
  pdfMd5?: string | null;
  now?: Date;
}): AiTextSentRecord | null {
  const fields: Record<string, string> = {};
  for (const [k, v] of Object.entries(input.fields)) {
    const t = clip(v ?? "");
    if (t) fields[k] = t;
  }
  if (!input.sessionId || Object.keys(fields).length === 0) return null;
  return {
    kind: "sent",
    sessionId: input.sessionId,
    ts: (input.now ?? new Date()).toISOString(),
    reportKind: input.reportKind || "audits",
    fields,
    ...(input.pdfMd5 ? { pdfMd5: input.pdfMd5 } : {}),
  };
}

export function parsePairRecord(raw: unknown): AiTextPairRecord | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.sessionId !== "string" || typeof o.ts !== "string") return null;
  if (o.kind === "generated" && typeof o.field === "string" && typeof o.text === "string") {
    return {
      kind: "generated",
      sessionId: o.sessionId,
      field: o.field,
      source: o.source === "dealer_job" ? "dealer_job" : "flashmax",
      stage: o.stage === "review" || o.stage === "final" ? o.stage : "ai",
      text: o.text,
      ts: o.ts,
      ...(typeof o.model === "string" ? { model: o.model } : {}),
      ...(typeof o.promptVersion === "string" ? { promptVersion: o.promptVersion } : {}),
    };
  }
  if (o.kind === "sent" && o.fields && typeof o.fields === "object") {
    const fields: Record<string, string> = {};
    for (const [k, v] of Object.entries(o.fields as Record<string, unknown>)) if (typeof v === "string") fields[k] = v;
    return {
      kind: "sent",
      sessionId: o.sessionId,
      ts: o.ts,
      reportKind: typeof o.reportKind === "string" ? o.reportKind : "audits",
      fields,
      ...(typeof o.pdfMd5 === "string" ? { pdfMd5: o.pdfMd5 } : {}),
    };
  }
  return null;
}

export type AiTextPair = {
  field: string;
  generated: string;
  generatedAt: string;
  sent: string | null;
  sentAt: string | null;
  /** Nils neko nemainīja (normalizētas atstarpes). */
  unchanged: boolean | null;
};

const norm = (t: string) => t.replace(/\s+/g, " ").trim();

/**
 * Pāri vienam pasūtījumam: katram laukam - pēdējais ģenerētais teksts PIRMS pēdējās sūtīšanas un tā lauka teksts
 * sūtīšanas brīdī. Ja sūtīšanas nav - `sent: null`. Prioritāte ģenerētajam: `ai` (pirms cilvēka) > `review` > `final`.
 */
export function buildAiTextPairs(records: readonly AiTextPairRecord[]): AiTextPair[] {
  const sorted = [...records].sort((a, b) => a.ts.localeCompare(b.ts));
  const sent = [...sorted].reverse().find((r): r is AiTextSentRecord => r.kind === "sent") ?? null;
  const cutoff = sent?.ts ?? "￿";
  const rank: Record<AiTextGeneratedStage, number> = { ai: 0, review: 1, final: 2 };
  const byField = new Map<string, AiTextGeneratedRecord>();
  for (const r of sorted) {
    if (r.kind !== "generated" || r.ts > cutoff) continue;
    const prev = byField.get(r.field);
    // Jaunāks ģenerēšanas brīdis vienmēr uzvar; tajā pašā brīdī (dīlera darbs) - agrākais posms.
    if (!prev || r.ts.slice(0, 16) > prev.ts.slice(0, 16) || (r.ts.slice(0, 16) === prev.ts.slice(0, 16) && rank[r.stage] < rank[prev.stage])) {
      byField.set(r.field, r);
    }
  }
  return [...byField.values()].map((g) => {
    const s = sent?.fields[g.field] ?? null;
    return {
      field: g.field,
      generated: g.text,
      generatedAt: g.ts,
      sent: s,
      sentAt: s != null ? sent!.ts : null,
      unchanged: s == null ? null : norm(s) === norm(g.text),
    };
  });
}

/** Sesijas, ko dzēst, lai paliktu pēdējās `max` (pēc jaunākā ieraksta laika). */
export function sessionsToPrune(latestBySession: ReadonlyMap<string, string>, max = AI_TEXT_PAIRS_MAX_SESSIONS): string[] {
  return [...latestBySession.entries()]
    .sort((a, b) => b[1].localeCompare(a[1]))
    .slice(max)
    .map(([sid]) => sid);
}

/** Faila nosaukuma laiks (pirmā daļa) -> salīdzināms. */
export function pairFileTimestamp(fileName: string): string {
  return /^(\d{8}T\d{9}Z)/.exec(fileName)?.[1] ?? "";
}
