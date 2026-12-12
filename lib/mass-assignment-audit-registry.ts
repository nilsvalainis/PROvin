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

export const MASS_ASSIGNMENT_KNOWN_DEBTS: MassAssignmentDebt[] = [];

/** CI: jāsakrīt ar MASS_ASSIGNMENT_KNOWN_DEBTS garumu. Mainot parādu skaitu - atjaunini šo konstanti un reģistru. */
export const MASS_ASSIGNMENT_KNOWN_DEBT_COUNT = 0;