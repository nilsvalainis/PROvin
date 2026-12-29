import { createDefaultSourceBlocks, mergeSourceBlocksWithDefaults, type WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";

/**
 * «Ievietot» maršrutu (`/api/admin/.../apply`, arhīva foto, CARFAX inbox) avota bloki: pieprasījuma bloki, bet katru
 * bloku, kura pieprasījumā NAV, ņem no saglabātā melnraksta - nevis tukšu noklusējumu.
 *
 * 23.12 / 27.12 (pasūtījumu asistents): `/api/admin/carvertical/apply` bez `sourceBlocks` atgrieza `auto_records` no
 * tukša noklusējuma + carVertical datiem; to ierakstot, pazuda nopirktie dīlera dati. Noteikums: ja pieprasījumā bloka
 * nav, esošais paliek. Pieprasījumā esošs bloks (arī apzināti tukšs) tiek lietots kā līdz šim.
 */
export function sourceBlocksRequestMissingKeys(requestBlocks: unknown): (keyof WorkspaceSourceBlocks)[] {
  const req = requestBlocks && typeof requestBlocks === "object" ? (requestBlocks as Record<string, unknown>) : {};
  return (Object.keys(createDefaultSourceBlocks()) as (keyof WorkspaceSourceBlocks)[]).filter((k) => req[k] == null);
}

/** Pieprasījuma bloki virs saglabātajiem (tīra funkcija). Nederīgs ievads - tie paši noteikumi kā `mergeSourceBlocksWithDefaults`. */
export function mergeRequestSourceBlocksOverStored(requestBlocks: unknown, storedBlocks: unknown): WorkspaceSourceBlocks {
  const req = requestBlocks && typeof requestBlocks === "object" ? (requestBlocks as Record<string, unknown>) : {};
  const stored = storedBlocks && typeof storedBlocks === "object" ? (storedBlocks as Record<string, unknown>) : {};
  const combined: Record<string, unknown> = { ...stored };
  for (const [key, value] of Object.entries(req)) {
    if (value != null) combined[key] = value;
  }
  return mergeSourceBlocksWithDefaults(combined);
}
