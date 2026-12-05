/**
 * Apmācības paneļa v2 un garuma/formulējumu v2. Noklusējums: izslēgts.
 * TRAINING_V2 / LENGTH_RULES_V2 (serveris); NEXT_PUBLIC_TRAINING_V2 (admin UI).
 */

import { parseEnvBooleanOptInNoOn } from "@/lib/env-boolean";

function envOn(name: string): boolean {
  return parseEnvBooleanOptInNoOn(process.env[name]);
}

export function isTrainingV2Enabled(): boolean {
  return envOn("TRAINING_V2") || envOn("NEXT_PUBLIC_TRAINING_V2");
}

export function isLengthRulesV2Enabled(): boolean {
  return envOn("LENGTH_RULES_V2") || envOn("NEXT_PUBLIC_LENGTH_RULES_V2");
}
