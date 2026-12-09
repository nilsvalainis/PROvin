import "server-only";

/** Noklusējums: izslēgts. Ieslēgt: `ORDER_VIN_INDEX_READ=1` (vai true/yes/on). */
export function isOrderVinIndexReadEnabled(): boolean {
  const v = (process.env.ORDER_VIN_INDEX_READ ?? "").trim().toLowerCase();
  return v === "1" || v === "true" || v === "yes" || v === "on";
}