/**
 * Zināmais drošības parāds no CORS un e-pasta galviņu auditiem (tests-only reģistrs).
 * Ja mainās šeit esošo ierakstu skaits, jāatjauno atbilstošais *_KNOWN_DEBT_COUNT un docs/cors-epasts-audits.md.
 */

export type AuditDebtPriority = "P1" | "P2";

export type AuditDebt = {
  id: string;
  priority: AuditDebtPriority;
  /** Īss apraksts latviski dokumentācijai un it.todo virsrakstam. */
  title: string;
};

/** CI: jāsakrīt ar CORS_KNOWN_DEBTS.length */
export const CORS_KNOWN_DEBT_COUNT = 0;

/** CI: jāsakrīt ar EMAIL_HEADER_KNOWN_DEBTS.length */
export const EMAIL_HEADER_KNOWN_DEBT_COUNT = 0;

export const CORS_KNOWN_DEBTS: AuditDebt[] = [];

export const EMAIL_HEADER_KNOWN_DEBTS: AuditDebt[] = [];

export function assertKnownDebtCounts(): void {
  if (CORS_KNOWN_DEBTS.length !== CORS_KNOWN_DEBT_COUNT) {
    throw new Error(
      `CORS_KNOWN_DEBT_COUNT=${CORS_KNOWN_DEBT_COUNT} bet reģistrā ir ${CORS_KNOWN_DEBTS.length} ieraksti`,
    );
  }
  if (EMAIL_HEADER_KNOWN_DEBTS.length !== EMAIL_HEADER_KNOWN_DEBT_COUNT) {
    throw new Error(
      `EMAIL_HEADER_KNOWN_DEBT_COUNT=${EMAIL_HEADER_KNOWN_DEBT_COUNT} bet reģistrā ir ${EMAIL_HEADER_KNOWN_DEBTS.length} ieraksti`,
    );
  }
}