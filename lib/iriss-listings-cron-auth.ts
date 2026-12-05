import { bearerMatchesAnySecret, cronSecretGate } from "@/lib/cron-bearer";

export function irissListingsCronSecrets(): string[] {
  return [
    process.env.ADMIN_IRISS_LISTINGS_CRON_SECRET?.trim() ?? "",
    process.env.CRON_SECRET?.trim() ?? "",
  ].filter(Boolean);
}

/** Pilni cron vārti (503 bez env, 401 bez Authorization, 403 neatbilstība). */
export function gateIrissListingsCron(authorization: string | null | undefined) {
  return cronSecretGate(authorization, irissListingsCronSecrets());
}

/**
 * Tirgus TTL tīrīšana: bez konfigurēta noslēpuma vai neatbilstības vienmēr 403 (kā iepriekš).
 */
export function isIrissMarketplaceTtlCronAuthorized(authorization: string | null | undefined): boolean {
  const secrets = irissListingsCronSecrets();
  if (secrets.length === 0) return false;
  return bearerMatchesAnySecret(authorization, secrets);
}