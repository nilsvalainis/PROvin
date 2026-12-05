import type { IrissPasutijumsRecord } from "@/lib/iriss-pasutijumi-types";

/** Pievieno avota JSON laukus, kurus `normalizeRecord` vēl nepazīst (forward-compat). */
export function mergeIrissPasutijumsForwardCompatExtras(
  source: Record<string, unknown>,
  normalized: IrissPasutijumsRecord,
): IrissPasutijumsRecord {
  const merged = normalized as IrissPasutijumsRecord & Record<string, unknown>;
  for (const [key, value] of Object.entries(source)) {
    if (key in normalized) continue;
    merged[key] = value;
  }
  return merged;
}