import { normalizeVin } from "@/lib/order-field-validation";

/** Indeksa rakstīšanai — vienots kanons. */
export function dealerCheckVinIndexKey(vin: string): string {
  return normalizeVin(vin);
}

/** Mantotie indeksi: tikai trim + uppercase, atstarpes var palikt. */
export function legacyDealerCheckVinKey(vin: string): string {
  return vin.trim().toUpperCase();
}

/** Lasīšanai: vispirms kanons, tad mantotā forma. */
export function dealerCheckVinLookupKeys(vin: string): string[] {
  const canon = dealerCheckVinIndexKey(vin);
  const legacy = legacyDealerCheckVinKey(vin);
  return legacy !== canon ? [canon, legacy] : [canon];
}

export function resolveDealerCheckIdFromIndex(
  byVin: Readonly<Record<string, string>>,
  vin: string,
): string | undefined {
  for (const key of dealerCheckVinLookupKeys(vin)) {
    const id = byVin[key];
    if (id) return id;
  }
  const canon = dealerCheckVinIndexKey(vin);
  for (const [key, id] of Object.entries(byVin)) {
    if (dealerCheckVinIndexKey(key) === canon) return id;
  }
  return undefined;
}

export function dropDealerCheckVinIndexKeys(
  byVin: Record<string, string>,
  vin: string,
): void {
  for (const key of dealerCheckVinLookupKeys(vin)) {
    if (byVin[key]) delete byVin[key];
  }
}