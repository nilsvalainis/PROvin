/**
 * Pārlūka puse: dīlera aprīkojuma nosaukumu tulkojumi pirms PDF būves (22.12.2026).
 * Serveris vispirms skatās kešu; AI tikai trūkstošajiem. Jebkura kļūda = PDF ar oriģinālajiem nosaukumiem.
 */
import type { AutoRecordsBlockState } from "@/lib/admin-source-blocks";
import type { ClientReportLang } from "@/lib/client-report-i18n";
import { equipmentNamesToTranslate, type EquipmentTranslationMap } from "@/lib/equipment-translations";
import { getAutoRecordsOutvinBundle } from "@/lib/outvin-admin-sync";
import { outvinEquipmentLineHasData } from "@/lib/outvin-dealer-types";
import { outvinBundleToDealerReport } from "@/lib/outvin-purchase-map";
import { dealerEquipmentItemsFromLines } from "@/lib/pdf-equipment-groups";

/** Tās pašas rindas, ko drukā PDF. */
export function dealerEquipmentNames(block: AutoRecordsBlockState | null | undefined, makeModel: string, lang: ClientReportLang): string[] {
  if (!block) return [];
  const bundled = outvinBundleToDealerReport(getAutoRecordsOutvinBundle(block))?.equipment ?? [];
  const lines = (bundled.length > 0 ? bundled : (block.outvinReport?.equipment ?? [])).filter(outvinEquipmentLineHasData);
  return equipmentNamesToTranslate(dealerEquipmentItemsFromLines(lines, block.equipmentHighlights), makeModel, lang);
}

export async function fetchEquipmentTranslations(
  input: { sessionId: string; lang: ClientReportLang; names: string[] },
  fetchImpl: typeof fetch = fetch,
): Promise<EquipmentTranslationMap | null> {
  if (input.names.length === 0) return null;
  try {
    const res = await fetchImpl("/api/admin/equipment-translate", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    const data = (await res.json().catch(() => null)) as { translations?: EquipmentTranslationMap } | null;
    return res.ok && data?.translations && Object.keys(data.translations).length > 0 ? data.translations : null;
  } catch {
    return null;
  }
}
