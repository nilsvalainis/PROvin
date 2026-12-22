import { CLEARABLE_TEXT_FIELDS, mergeClearedFields, type ClearedFields } from "@/lib/admin-cleared-fields";

/**
 * 09.12: workspace PATCH ar TUKŠU virkni teksta laukam (`tehniskoRiskuAnalize`, `apskatesPlāns`...) laukumu nenotīrīja -
 * serveris "bagātākais uzvar" atjauno veco vērtību no baseline. Noteikums: izlaists lauks = nemainīt;
 * "" = notīrīt. Admina UI autosave sūta pilnu momentuzņēmumu + `expectedWorkspaceRevision` un pats tur
 * `clearedFields` marķierus - tam paliek vecā loģika. Tikai pieprasījumam BEZ `expectedWorkspaceRevision`
 * (API / aģenti) tukša virkne ir skaidrs pieprasījums notīrīt.
 */
export function explicitClearedFieldsFromWorkspaceBody(
  workspace: Record<string, unknown>,
  hasExpectedRevision: boolean,
  nowMs: number,
): ClearedFields {
  const existing = mergeClearedFields(workspace.clearedFields);
  // `null` ir skaidrs «notīri» arī ar revīziju (admina UI `null` tekstam nekad nesūta).
  for (const f of CLEARABLE_TEXT_FIELDS) if (workspace[f] === null) existing[f] = nowMs;
  if (hasExpectedRevision) return existing;
  const out: ClearedFields = { ...existing };
  for (const f of CLEARABLE_TEXT_FIELDS) {
    const v = workspace[f];
    if (typeof v === "string" && v.trim() === "") out[f] = nowMs;
  }
  return out;
}
