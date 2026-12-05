/**
 * Lasīšanas puse: partneris dzēsts no krātuves, bet pasūtījumā paliek partnerId / piezīmes.
 * Nemaina datus - tikai etiķete admin UI.
 */
export const ADMIN_DELETED_PARTNER_LABEL_LV = "Dzēsts partneris";

export function adminPartnerCompanyDisplay(opts: {
  partnerId?: string | null;
  resolvedName?: string | null;
  partnerLookupAttempted: boolean;
  partnerFound: boolean;
}): string | null {
  const name = (opts.resolvedName ?? "").trim();
  if (name) return name;
  const partnerId = (opts.partnerId ?? "").trim();
  if (!partnerId) return null;
  if (opts.partnerLookupAttempted && !opts.partnerFound) return ADMIN_DELETED_PARTNER_LABEL_LV;
  return null;
}