/**
 * IRISS admin sarakstu meklēšana (LIST, Radars) - tīra loģika ārpus JSX.
 */
import { adminListMatchesSearchQuery } from "@/lib/admin-list-search";

export function irissScanRecordMatchesQuery(rec: { brandModel?: string | null; vin?: string | null }, query: string): boolean {
  const hay = `${rec.brandModel ?? ""} ${rec.vin ?? ""}`;
  return adminListMatchesSearchQuery(hay, query, { vin: rec.vin });
}

export type IrissListingListSearchInput = {
  title: string;
  manufacturer?: string;
  year?: string;
  location?: string;
  vin?: string | null;
  stockNumber?: string | null;
  orderBrandModels: readonly string[];
  linkedOrderText: string;
  platformLabel: string;
};

export function irissListingListSearchHay(input: IrissListingListSearchInput): string {
  return [
    input.title,
    input.manufacturer ?? "",
    input.year ?? "",
    input.location ?? "",
    input.vin ?? "",
    input.stockNumber ?? "",
    input.orderBrandModels.join(" "),
    input.linkedOrderText,
    input.platformLabel,
  ]
    .join(" ")
    .trim();
}

export function irissListingVehicleMatchesQuery(input: IrissListingListSearchInput, query: string): boolean {
  return adminListMatchesSearchQuery(irissListingListSearchHay(input), query, { vin: input.vin });
}