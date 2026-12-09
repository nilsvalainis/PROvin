import "server-only";

/**
 * 03.12 (Lexus mnt.ee): viena reģistra avota «Pārskenēt» pasūtījumā atjauno arī avota bloku.
 * Iepriekš atjaunojās tikai VIN SCAN rinda, bet bloks (nobraukums, piezīmes) palika ar veco parsējumu.
 *
 * - Operatora labotie lauki paliek (`autoFingerprint`), komentārs / AI / foto - vienmēr.
 * - Pirms rakstīšanas vienmēr melnraksta revīzija (`forceRevision`) - iepriekšējo bloku var atjaunot.
 * - Avots VIN neatrada vai atbildēja ar kļūdu - bloku nemaina (labāk vecie dati nekā tukšums).
 * - Nekas netiek sūtīts klientam; sūtītiem un nesūtītiem pasūtījumiem vienādi.
 */
import { patchOrderDraft, readOrderDraft } from "@/lib/admin-order-draft-store";
import { createDefaultSourceBlocks, mergeSourceBlocksWithDefaults } from "@/lib/admin-source-blocks";
import type { NordicRegistrySeedKey } from "@/lib/admin-denmark-registry-seed-apply";
import {
  ORDER_VIN_SCAN_BLOCK_REFRESH_IDS,
  formatOrderVinScanClock,
  isOrderVinScanBlockRefreshId,
  type OrderVinScanBlockRefresh,
  type OrderVinScanBlockRefreshId,
} from "@/lib/order-vin-scan";
import { applyEstoniaRegistryContradiction } from "@/lib/estonia-registry-contradiction";
import { lkfConfirmsEstonianRegistry } from "@/lib/vin-sources/estonia-parse";
import { VIN_REGISTRY_AUTO_FIELD_LABELS, refreshVinRegistryBlock } from "@/lib/vin-sources/registry-block-refresh";
import { vinSourceResultToBlock } from "@/lib/vin-sources/to-block";
import type { VinSourceFetchResult } from "@/lib/vin-sources/types";

/** Bloka atslēgas sakrīt ar Ziemeļvalstu reģistru ielases atslēgām (pārbaude kompilācijā). */
export const ORDER_RESCAN_REGISTRY_SOURCE_IDS: readonly NordicRegistrySeedKey[] = ORDER_VIN_SCAN_BLOCK_REFRESH_IDS;
export type OrderRescanRegistrySourceId = OrderVinScanBlockRefreshId;
export const isOrderRescanRegistrySourceId = isOrderVinScanBlockRefreshId;

/** Vai rezultāts ir derīgs bloka datiem (tas pats kritērijs kā ielasei pēc apmaksas). */
function usableForBlock(result: VinSourceFetchResult): boolean {
  if (result.found) return true;
  return result.source === "lkf_ee" && lkfConfirmsEstonianRegistry(result.raw);
}

export async function applyVinSourceRescanToOrderDraft(
  sessionId: string,
  sourceId: OrderRescanRegistrySourceId,
  result: VinSourceFetchResult,
  now: Date = new Date(),
): Promise<OrderVinScanBlockRefresh> {
  const at = now.toISOString();
  const clock = formatOrderVinScanClock(at);
  const base = { sourceId, at, kept: [] as string[] };
  if (!usableForBlock(result)) {
    return { ...base, applied: false, note: `Bloks nav mainīts - ${result.message}`.slice(0, 300) };
  }
  const fetched = vinSourceResultToBlock(result);
  for (let attempt = 0; attempt < 3; attempt++) {
    const draft = await readOrderDraft(sessionId).catch(() => null);
    const baseline = draft?.workspace ?? {
      sourceBlocks: createDefaultSourceBlocks(),
      iriss: "",
      apskatesPlāns: "",
      tehniskoRiskuAnalize: "",
      cenasAtbilstiba: "",
      previewConfirmed: false,
    };
    const blocks = mergeSourceBlocksWithDefaults(baseline.sourceBlocks);
    const outcome = refreshVinRegistryBlock(blocks[sourceId], fetched, at, `Pārskenēts ${clock}: ${result.message}`);
    const res = await patchOrderDraft(
      sessionId,
      { workspace: { ...baseline, sourceBlocks: applyEstoniaRegistryContradiction({ ...blocks, [sourceId]: outcome.block }) } },
      {
        ...(draft?.workspaceRevision ? { expectedWorkspaceRevision: draft.workspaceRevision } : {}),
        forceRevision: true,
      },
    );
    if (res.ok) {
      const keptLabels = outcome.kept.map((f) => VIN_REGISTRY_AUTO_FIELD_LABELS[f]);
      return {
        ...base,
        applied: true,
        kept: outcome.kept,
        note: `Bloks atjaunots ${clock}${keptLabels.length ? ` · manuāli labotie lauki saglabāti: ${keptLabels.join(", ")}` : ""}`,
      };
    }
    if (res.error !== "stale_revision") {
      console.error("[order-vin-scan] block refresh failed", { sessionId: sessionId.slice(-8), sourceId, error: res.error });
      return { ...base, applied: false, note: "Bloku neizdevās saglabāt - mēģini vēlreiz" };
    }
  }
  return { ...base, applied: false, note: "Bloku neizdevās saglabāt (pasūtījums tika mainīts) - mēģini vēlreiz" };
}
