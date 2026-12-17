import "server-only";

import { applyCopilotActions } from "@/lib/admin-copilot-apply";
import { applyLtabCommentTemplate, LTAB_COMMENT_NO_OCTA_CLAIM } from "@/lib/admin-ltab-comment-presets";
import { mergeSourceBlocksWithDefaults, type LtabBlockState } from "@/lib/admin-source-blocks";
import { ltabBlockHasOnlyNoClaimTemplate } from "@/lib/ltab-auto-logic";
import type { LtabAutoStatus } from "@/lib/ltab-auto-types";
import { ltabCertificateHasContent } from "@/lib/ltab-report-extract";

/**
 * LTAB automātikas rezultāts -> LTAB bloks (tas pats `set_ltab_certificate` ceļš, ko manuālā PDF augšupielāde).
 * Kopīga loģika: admin `/api/admin/ltab/apply` (klients) un servera puses ierakstīšana pēc releja atzvana.
 * Atgriež `null`, ja rezultāta nav vai claims bez izziņas.
 */
export function applyLtabStatusToBlock(current: LtabBlockState, status: LtabAutoStatus): LtabBlockState | null {
  if (status.state !== "claims" && status.state !== "no_claims") return null;
  const blocks = mergeSourceBlocksWithDefaults({ ltab: current });
  const ltab = blocks.ltab;
  if (status.state === "claims") {
    if (!status.certificate) return null;
    const result = applyCopilotActions(
      blocks,
      [{ type: "set_ltab_certificate", source: "ltab", certificate: status.certificate, confidence: "high" }],
      { onlyAuto: false },
    );
    return result.sourceBlocks.ltab;
  }
  if (ltabCertificateHasContent(status.certificate)) {
    // Bez negadījumiem: izziņa (laiks, auto, numurs, "Negadījumu skaits 0", apdrošināšanas periods) kā agrāk ar roku.
    // Agrāk automātikas ielikto šablona komentāru noņemam - statusu tagad rāda izziņa.
    const base = ltabBlockHasOnlyNoClaimTemplate(ltab) ? { ...ltab, comments: "" } : ltab;
    const result = applyCopilotActions(
      { ...blocks, ltab: base },
      [{ type: "set_ltab_certificate", source: "ltab", certificate: status.certificate!, confidence: "high" }],
      { onlyAuto: false },
    );
    return result.sourceBlocks.ltab;
  }
  return { ...ltab, comments: applyLtabCommentTemplate(ltab.comments, LTAB_COMMENT_NO_OCTA_CLAIM) };
}
