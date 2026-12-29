import "server-only";

import { readOrderDraft } from "@/lib/admin-order-draft-store";
import type { WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";
import { mergeRequestSourceBlocksOverStored, sourceBlocksRequestMissingKeys } from "@/lib/apply-source-blocks";

/**
 * Avota bloki «Ievietot» maršrutam: ja pieprasījumā trūkst kāda bloka (piem. aģents izsauc bez `sourceBlocks`),
 * trūkstošos ņem no saglabātā melnraksta. Pilns pieprasījums (admin lapa) melnrakstu nelasa.
 * Melnraksta lasīšanas kļūda tiek izmesta tālāk (maršruts atbild ar kļūdu, neko neiztukšo).
 * `onlyKeys` - maršruts lieto tikai šos blokus (piem. LTAB), citu trūkums melnraksta lasīšanu neizraisa.
 */
export async function resolveApplySourceBlocks(
  sessionId: string,
  requestBlocks: unknown,
  onlyKeys?: readonly (keyof WorkspaceSourceBlocks)[],
): Promise<WorkspaceSourceBlocks> {
  const missing = sourceBlocksRequestMissingKeys(requestBlocks).filter((k) => !onlyKeys || onlyKeys.includes(k));
  if (missing.length === 0) return mergeRequestSourceBlocksOverStored(requestBlocks, null);
  // Melnrakstu neizdevās nolasīt - labāk kļūda, nekā tukši bloki, kas pēc ierakstīšanas izdzēstu datus.
  const draft = await readOrderDraft(sessionId);
  return mergeRequestSourceBlocksOverStored(requestBlocks, draft?.workspace?.sourceBlocks ?? null);
}
