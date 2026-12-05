import { parseEnvBoolean } from "@/lib/env-boolean";

/**
 * Avotu salīdzinājuma automātiskā ģenerēšana (Prepare Draft).
 * Noklusējums: izslēgts. FLASH MAX poga paliek; tur Avotu salīdzinājums
 * ir daily sarakstā, bet nav atzīmēts.
 */
export const PREPARE_DRAFT_SOURCES_COMPARISON_OFF_DETAIL = "izslēgts";

export function isAutoSourcesComparisonEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return parseEnvBoolean(env.PROVIN_AUTO_SOURCES_COMPARISON, {
    defaultWhenEmpty: false,
    trueValues: ["1"],
    caseInsensitive: false,
    defaultWhenUnknown: false,
  });
}