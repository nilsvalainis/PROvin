/**
 * Avota bloka lauka notīrīšana caur API (`PATCH /api/admin/order-draft`): lauks ar vērtību `null` = notīri.
 * Izlaists lauks un "" veco vērtību atstāj - vecie izsaucēji bieži sūta bloka šablonu ar tukšām virknēm, un tas
 * nedrīkst dzēst datus. Der tikai laukiem, kuru noklusējums ir teksts vai saraksts (citur `null` ir parasta vērtība).
 * Apraksts: docs/order-draft-api.md.
 */
import { createDefaultSourceBlocks, mergeSourceBlocksWithDefaults, type SourceBlockKey } from "@/lib/admin-source-blocks";
import { CLEARABLE_TEXT_FIELDS, plainTextLen } from "@/lib/admin-cleared-fields";

export type NullClears = Partial<Record<SourceBlockKey, string[]>>;

type Rec = Record<string, unknown>;
const rec = (v: unknown): Rec | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : null);

/** Izņem `null` laukus no ienākošajiem blokiem (tālāk tos apstrādā kā notīrīšanu, nevis vērtību). */
export function extractNullClears(rawBlocks: unknown): { blocks: Rec; clears: NullClears } {
  const blocks: Rec = { ...(rec(rawBlocks) ?? {}) };
  const defaults = createDefaultSourceBlocks() as unknown as Record<string, Rec>;
  const clears: NullClears = {};
  for (const [key, raw] of Object.entries(blocks)) {
    const block = rec(raw);
    const def = Object.hasOwn(defaults, key) ? defaults[key]! : null;
    if (!block || !def) continue;
    const fields = Object.keys(block).filter(
      (f) => block[f] === null && Object.hasOwn(def, f) && (typeof def[f] === "string" || Array.isArray(def[f])),
    );
    if (fields.length === 0) continue;
    clears[key as SourceBlockKey] = fields;
    blocks[key] = Object.fromEntries(Object.entries(block).filter(([f]) => !fields.includes(f)));
  }
  return { blocks, clears };
}

/** Notīra laukus saglabātajā versijā PIRMS apvienošanas - tad «bagātākais uzvar» tos neatjauno. */
export function applyNullClears(savedBlocks: unknown, clears: NullClears): ReturnType<typeof mergeSourceBlocksWithDefaults> {
  const blocks = mergeSourceBlocksWithDefaults(savedBlocks) as unknown as Record<string, Rec>;
  const defaults = createDefaultSourceBlocks() as unknown as Record<string, Rec>;
  const out: Record<string, Rec> = { ...blocks };
  for (const [key, fields] of Object.entries(clears)) {
    out[key] = { ...out[key], ...Object.fromEntries((fields ?? []).map((f) => [f, defaults[key]![f]])) };
  }
  return out as unknown as ReturnType<typeof mergeSourceBlocksWithDefaults>;
}

/** Kopsavilkuma teksti ar `null` -> notīrīšanas marķieris (der arī ar `expectedWorkspaceRevision`). */
export function nullTextFields(workspace: Rec): string[] {
  return CLEARABLE_TEXT_FIELDS.filter((f) => workspace[f] === null);
}

/** Lauki, kam API atsūtīja "", bet saglabātā vērtība palika - atbildei, lai izsaucējs to nepalaiž garām. */
export function emptyFieldsNotCleared(rawBlocks: unknown, savedBlocks: unknown): string[] {
  const saved = rec(savedBlocks) ?? {};
  const out: string[] = [];
  for (const [key, raw] of Object.entries(rec(rawBlocks) ?? {})) {
    const now = rec(saved[key]);
    for (const [f, v] of Object.entries(rec(raw) ?? {})) {
      if (typeof v === "string" && plainTextLen(v) === 0 && plainTextLen(now?.[f]) > 0) out.push(`${key}.${f}`);
    }
  }
  return out;
}
