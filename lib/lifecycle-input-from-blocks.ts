/**
 * Viena vieta, kā no darba vietas avotu blokiem veido «Vēstures kopsavilkuma» ievadi (PDF laika josla,
 * AI faktu lapa, admin valstu laika josla) - lai visi ceļi redz tos pašus notikumus.
 */
import { mergeSourceBlocksWithDefaults, toPdfManualVendorBlocks, type WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";
import type { LifecycleInput } from "@/lib/vehicle-lifecycle-timeline";

export function lifecycleInputFromWorkspaceBlocks(
  sourceBlocks: WorkspaceSourceBlocks,
  listingUrl: string | null = null,
): LifecycleInput {
  const blocks = mergeSourceBlocksWithDefaults(sourceBlocks);
  return {
    csddForm: blocks.csdd,
    autoRecordsBlock: blocks.auto_records,
    oneautoBlock: blocks.oneauto,
    ccVinBlock: blocks.cc_vin,
    asvBlock: blocks.asv,
    manualVendorBlocks: toPdfManualVendorBlocks(blocks),
    citiAvoti: blocks.citi_avoti,
    tirgusForm: blocks.tirgus,
    listingUrl,
  };
}
