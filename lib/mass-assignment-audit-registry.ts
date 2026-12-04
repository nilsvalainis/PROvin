/**
 * Zināmo mass assignment / prototype pollution parādu reģistrs (API audits, 2026-12).
 * Ja pievieno vai noņem ierakstu, atjaunini arī MASS_ASSIGNMENT_KNOWN_DEBT_COUNT.
 */

export type MassAssignmentDebtPriority = "P1" | "P2";

export type MassAssignmentDebt = {
  id: string;
  method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  route: string;
  priority: MassAssignmentDebtPriority;
  risk: string;
};

export const MASS_ASSIGNMENT_KNOWN_DEBTS: MassAssignmentDebt[] = [
  {
    id: "logistics-order-patch-wide-body",
    method: "PATCH",
    route: "/api/admin/iriss-logistics/orders/[id]",
    priority: "P2",
    risk:
      "Viss JSON (admin skats) nonāk `upsertLogisticsOrder` patchā - iespējams mainīt piem. priceEur, transportCostEur, status bez atsevišķas whitelist.",
  },
  {
    id: "logistics-points-post-spread",
    method: "POST",
    route: "/api/admin/iriss-logistics/points",
    priority: "P2",
    risk:
      "Body tiek izkliedēts `upsertLogisticsPoint` ievadē - klients var uzstādīt updatedBy, active, id u.c. bez servera piesaistes.",
  },
  {
    id: "iriss-scan-patch-timestamps",
    method: "PATCH",
    route: "/api/admin/iriss-scan/[id]",
    priority: "P2",
    risk: "parseBodyRecord pieņem createdAt / updatedAt / pinnedAt no pieprasījuma bez servera laika piespiedu.",
  },
];

/** CI: jāsakrīt ar MASS_ASSIGNMENT_KNOWN_DEBTS garumu. Mainot parādu skaitu - atjaunini šo konstanti un reģistru. */
export const MASS_ASSIGNMENT_KNOWN_DEBT_COUNT = 3;