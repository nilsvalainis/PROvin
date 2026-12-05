/** Klientam redzams Stripe Checkout sesijas id (nav analītikas). */

export function maskThanksCheckoutSessionId(raw: string | null | undefined): string {
  const id = raw?.trim() ?? "";
  if (!id) return "";
  if (id.length <= 14) return id;
  return `${id.slice(0, 10)}...${id.slice(-4)}`;
}