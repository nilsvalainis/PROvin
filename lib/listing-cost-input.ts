import { parseEurInput } from "@/lib/iriss-autoparks-v2-format";

/** Sludinājumu papildizmaksu lauks (atbalsta `12,5`, `12.5`, tukšs → 0). */
export function parseListingCostEuroInput(raw: string): number {
  return parseEurInput(raw) ?? 0;
}