/**
 * Vides un env slēdži maksas integrācijām (tīras funkcijas, testējamas bez tīkla).
 * Production: noklusējums ieslēgts, ja ir credentials. Preview/development/test: noklusējums izslēgts.
 */

const SWITCH_OFF = new Set(["false", "0", "off", "no"]);
const SWITCH_ON = new Set(["1", "true", "yes", "on"]);

export type IntegrationEnv = Record<string, string | undefined>;

/** Vercel Production deploy (`VERCEL_ENV=production`). Lokāli `npm run dev` parasti nav production. */
export function isVercelProductionDeploy(env: IntegrationEnv = process.env): boolean {
  return (env.VERCEL_ENV ?? "").trim() === "production";
}

export function envSwitchIsExplicitOff(raw: string | undefined): boolean {
  return SWITCH_OFF.has((raw ?? "").trim().toLowerCase());
}

export function envSwitchIsExplicitOn(raw: string | undefined): boolean {
  return SWITCH_ON.has((raw ?? "").trim().toLowerCase());
}

/**
 * Vai integrācija drīkst izsaukt API šajā vidē.
 * `hasCredentials` jau pārbaudīts (atslēga / e-pasts+parole).
 */
export function integrationEnabledForDeploy(
  env: IntegrationEnv,
  enabledVarName: string,
  hasCredentials: boolean,
): boolean {
  if (!hasCredentials) return false;
  const raw = env[enabledVarName];
  if (envSwitchIsExplicitOff(raw)) return false;
  if (envSwitchIsExplicitOn(raw)) return true;
  return isVercelProductionDeploy(env);
}