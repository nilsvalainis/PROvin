/**
 * PRO pasūtījuma JSON: nezināmi top-level lauki (jaunākas shēmas) saglabājas pie PATCH,
 * lai vecāka deploy versija tos neizdzētu.
 */

export const ORDER_DRAFT_KNOWN_TOP_LEVEL_KEYS = new Set([
  "sessionId",
  "updatedAt",
  "workspaceSavedAt",
  "workspaceRevision",
  "workspaceChecksum",
  "orderEdits",
  "workspace",
  "invoicePdfUrl",
  "invoicePdfGeneratedAt",
  "invoiceNumber",
  "auditCompletedAt",
  "clientReportReadyAt",
  "clientReportFilename",
  "autoIngest",
  "vinScan",
  "vinPlateResolution",
]);

/** Atgriež laukus, kas nav zināmajā PRO draft shēmā. */
export function pickForwardCompatOrderDraftExtras(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const o = raw as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(o)) {
    if (ORDER_DRAFT_KNOWN_TOP_LEVEL_KEYS.has(key)) continue;
    out[key] = value;
  }
  return out;
}

/** Zināmie lauki uzvar; nezinātie nāk no `rawSource`. */
export function mergeForwardCompatOrderDraftDocument(
  doc: Record<string, unknown>,
  rawSource: unknown,
): Record<string, unknown> {
  const extras = pickForwardCompatOrderDraftExtras(rawSource);
  return { ...extras, ...doc };
}