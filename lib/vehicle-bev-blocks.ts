/**
 * Elektroauto (BEV) noteikšana pēc visiem pasūtījuma avotu blokiem (CSDD degviela, dīlera / OneAuto dati,
 * modelis) - tā pati loģika, ko lieto dīlera AI komentārs (`admin-ai-source-comment`).
 * Nils 03.12: BEV gadījumā eļļas signālus, intervālus un «Eļļas maiņu dīlera datos nav» nerāda vispār.
 */
import { mergeSourceBlocksWithDefaults, type WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";
import { extractVehicleReportFingerprint } from "@/lib/admin-vehicle-report-fingerprint";
import { extractLoadedPowertrainIdentity } from "@/lib/comment-powertrain-guard";
import { oilBlockIsBev } from "@/lib/oil-change-interval-chart";

export function sourceBlocksAreBev(
  sourceBlocks: unknown,
  opts?: { vin?: string | null },
): boolean {
  if (!sourceBlocks) return false;
  try {
    const blocks = mergeSourceBlocksWithDefaults(sourceBlocks as WorkspaceSourceBlocks);
    const fp = extractVehicleReportFingerprint(blocks, { vin: opts?.vin });
    const id = extractLoadedPowertrainIdentity(blocks, { vin: opts?.vin });
    return oilBlockIsBev(blocks.auto_records, {
      fuel: [fp.fuelType, id.fuelRaw],
      engineCodes: [fp.engineCode, id.engineCode],
      models: [fp.makeModel],
      oilText: "",
    });
  } catch {
    return false;
  }
}
