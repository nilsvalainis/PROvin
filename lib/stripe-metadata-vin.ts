import { normalizeVin } from "@/lib/order-field-validation";

/** Stripe `metadata.vin` un līdzīgu lauku lasīšana. */
export function stripeMetadataVin(raw: string | null | undefined): string | null {
  if (typeof raw !== "string" || !raw.trim()) return null;
  const n = normalizeVin(raw);
  return n || null;
}