/** «Steidzami» piemaksa pēc apmaksas (`lib/urgent-addon-core.ts`). Atsevišķi, lai rēķina kods nevelk līdzi pārējo. */
export const URGENT_ADDON_FULFILLMENT = "urgent_addon";

export function isUrgentAddonFulfillment(fulfillment: string | null | undefined): boolean {
  return (fulfillment ?? "").trim() === URGENT_ADDON_FULFILLMENT;
}
