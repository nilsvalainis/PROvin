import "server-only";

import fs from "node:fs/promises";
import path from "node:path";
import { put } from "@vercel/blob";
import { getOrderDraftBlobConfig, getOrderDraftStorageDir, isSafeOrderDraftSessionId } from "@/lib/admin-order-draft-store";
import { jsonDocShapeError } from "@/lib/json-doc-cas";
import { orderDraftJsonTarget, readOrderDraftJsonDoc, updateOrderDraftJsonDoc } from "@/lib/order-draft-json-doc";
import { nextClientReportVersion, versionedReportFilename, type ClientReportSend } from "@/lib/client-report-sends-core";
import {
  appendCommentSnapshot,
  type ClientReportCommentSnapshot,
} from "@/lib/client-report-comment-snapshot-core";

/**
 * "Sūtīt atskaiti" (2. posms, Nils 17.11, G9): katrs nosūtītais servera PDF paliek arhīvā ar versijas numuru,
 * nevis tiek pārrakstīts. Žurnāls `client-report-sends/<id>.json`, faili `client-reports/<id>/v<N>-<nosaukums>.pdf`.
 * Esošais viena faila arhīvs (`client-reports/<id>.pdf`, partneru portālam) paliek nemainīts.
 */

function pfx(prefix: string): string {
  return prefix.endsWith("/") ? prefix : `${prefix}/`;
}

const sendsRel = (sessionId: string) => `client-report-sends/${sessionId}.json`;
const snapshotsRel = (sessionId: string) => `client-report-comment-snapshots/${sessionId}.json`;

function parseList<T>(raw: unknown | null, what: string): T[] {
  if (raw === null) return [];
  if (!Array.isArray(raw)) throw jsonDocShapeError(what);
  return raw as T[];
}

/** `[]` = nekas nav sūtīts. Lasīšanas kļūda tiek mesta (nav tas pats, kas «nav sūtīts»). */
export async function readClientReportSends(sessionId: string): Promise<ClientReportSend[]> {
  if (!isSafeOrderDraftSessionId(sessionId)) return [];
  return parseList<ClientReportSend>(await readOrderDraftJsonDoc(sendsRel(sessionId)), "client_report_sends");
}

/** Saglabā PDF kā jaunu versiju un ieraksta žurnālā. Atgriež ierakstu (ar `archivePath`, ja izdevās). */
export async function recordClientReportSend(
  sessionId: string,
  entry: Omit<ClientReportSend, "version" | "archivePath">,
  pdf: Uint8Array,
): Promise<ClientReportSend> {
  const blob = getOrderDraftBlobConfig();
  const dir = getOrderDraftStorageDir();
  const archivePathFor = (version: number): string | null => {
    const file = versionedReportFilename(version, entry.filename);
    if (blob) return `${pfx(blob.prefix)}client-reports/${sessionId}/${file}`;
    return dir ? path.join(dir, "client-reports", sessionId, file) : null;
  };
  if (!orderDraftJsonTarget(sendsRel(sessionId))) return { ...entry, version: 1 };

  // Vispirms žurnāls (CAS) - tas rezervē versijas numuru, tad PDF. Tā divi sūtījumi nepārraksta viens otra PDF.
  const out = await updateOrderDraftJsonDoc<ClientReportSend>(sendsRel(sessionId), (raw) => {
    const prev = parseList<ClientReportSend>(raw, "client_report_sends");
    const version = nextClientReportVersion(prev);
    const archivePath = archivePathFor(version);
    const next: ClientReportSend = { ...entry, version, ...(archivePath ? { archivePath } : {}) };
    return { result: next, next: [...prev, next] };
  });
  if (!out.archivePath) return out;
  try {
    if (blob) {
      await put(out.archivePath, Buffer.from(pdf), { access: "private", token: blob.token, addRandomSuffix: false, allowOverwrite: true, contentType: "application/pdf" });
    } else {
      await fs.mkdir(path.dirname(out.archivePath), { recursive: true });
      await fs.writeFile(out.archivePath, pdf);
    }
    return out;
  } catch (err) {
    // Sūtījums ir noticis un paliek žurnālā, tikai bez arhīva faila.
    console.error("[client-report-sends] pdf archive failed", { sessionId, error: err instanceof Error ? err.message : String(err) });
    const bare: ClientReportSend = { ...out };
    delete bare.archivePath;
    await updateOrderDraftJsonDoc(sendsRel(sessionId), (raw) => ({
      result: undefined,
      next: parseList<ClientReportSend>(raw, "client_report_sends").map((x) => (x.version === out.version ? bare : x)),
    })).catch(() => undefined);
    return bare;
  }
}

/**
 * AI komentāru gala versijas pie katra sūtījuma (apmācībai: AI v1 pret gala tekstu).
 * Tā pati krātuve kā sūtījumu žurnāls: `client-report-comment-snapshots/<id>.json`. Neatkarīgi no TRAINING_V2.
 */
export async function readClientReportCommentSnapshots(sessionId: string): Promise<ClientReportCommentSnapshot[]> {
  if (!isSafeOrderDraftSessionId(sessionId)) return [];
  return parseList<ClientReportCommentSnapshot>(await readOrderDraftJsonDoc(snapshotsRel(sessionId)), "comment_snapshots");
}

export async function recordClientReportCommentSnapshot(
  sessionId: string,
  snapshot: ClientReportCommentSnapshot,
): Promise<void> {
  if (!isSafeOrderDraftSessionId(sessionId)) return;
  if (!orderDraftJsonTarget(snapshotsRel(sessionId))) return;
  await updateOrderDraftJsonDoc(snapshotsRel(sessionId), (raw) => ({
    result: undefined,
    next: appendCommentSnapshot(parseList<ClientReportCommentSnapshot>(raw, "comment_snapshots"), snapshot),
  }));
}
