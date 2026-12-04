import { parseEnvBooleanOptInOn } from "@/lib/env-boolean";

/**
 * Vai AI admin pogas/API drīkst strādāt ar konkrētu pasūtījumu.
 * Pēc noklusējuma — visiem (arī reāliem Stripe pasūtījumiem).
 * Iestati `AI_DEMO_ONLY=1`, lai atgrieztos pie tikai DEMO režīma.
 */
export function aiAllowsOrder(isDemo: boolean): boolean {
  if (parseEnvBooleanOptInOn(process.env.AI_DEMO_ONLY)) return isDemo;
  return true;
}
