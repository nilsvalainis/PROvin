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
export const CORS_KNOWN_DEBT_COUNT = 2;

/** CI: jāsakrīt ar EMAIL_HEADER_KNOWN_DEBTS.length */
export const EMAIL_HEADER_KNOWN_DEBT_COUNT = 2;

export const CORS_KNOWN_DEBTS: AuditDebt[] = [
  {
    id: "cors-admin-webhook-cron-origin-skip",
    priority: "P2",
    title:
      "Rezerves ceļi /api/admin/webhooks/* un /api/admin/cron/* apiet arī Origin CSRF (sesijas atbrīvošana pēc dizaina).",
  },
  {
    id: "cors-admin-options-no-origin-gate",
    priority: "P2",
    title:
      "OPTIONS uz /api/admin/* nav unsafe metode, tāpēc middleware neprasa Origin (nav Access-Control-* atbilžu; zems risks).",
  },
];

export const EMAIL_HEADER_KNOWN_DEBTS: AuditDebt[] = [
  {
    id: "email-smtp-subject-crlf",
    priority: "P1",
    title:
      "sendSmtpMail un operatora ceļi nodod subject ar trim(), bet bez \\r/\\n izmešanas; nodemailer saglabā papildu galviņu līnijas.",
  },
  {
    id: "email-smtp-to-replyto-crlf",
    priority: "P1",
    title:
      "to un replyTo tikai trim(); ja adrese kadreiz apiet isValidOrderEmail, nodemailer interpretē \\r\\nBcc: kā papildu adresātus.",
  },
];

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