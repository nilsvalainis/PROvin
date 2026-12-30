import "server-only";

import { readAuditCompletedAtStrict } from "@/lib/admin-audit-complete-store";
import { readClientReportSends } from "@/lib/client-report-sends";
import { readDealerDataJob } from "@/lib/dealer-data-job-store";
import { readOrderClientMarksStrict } from "@/lib/order-client-marks-store";

/**
 * Visi pierādījumi, ka pasūtījums klientam nosūtīts (ISO laiki). Lasīšanas kļūda tiek mesta - tā nedrīkst izskatīties
 * pēc «nav nosūtīts».
 */
export async function readOrderDeliveredAts(sessionId: string): Promise<string[]> {
  const [completed, sends, marks] = await Promise.all([
    readAuditCompletedAtStrict(sessionId),
    readClientReportSends(sessionId),
    readOrderClientMarksStrict(sessionId),
  ]);
  return [
    ...(completed ? [completed] : []),
    ...sends.map((s) => s.sentAt),
    ...(marks.dealerSends ?? []).map((s) => s.at),
    ...(marks.auditSends ?? []).map((s) => s.at),
  ];
}

/** Dīlera ielase atbildēja «datu nav» / «nav VIN» vai atmaksa jau sākta. */
export async function isDealerOrderWithoutData(sessionId: string): Promise<boolean> {
  const job = await readDealerDataJob(sessionId);
  return Boolean(job?.refund || job?.refundPendingAt || job?.status === "no_data" || job?.status === "no_vin");
}
