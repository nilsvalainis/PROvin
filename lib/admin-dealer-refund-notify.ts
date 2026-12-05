import { adminWorkspaceOptionalMessage } from "@/lib/admin-workspace-fault";

export const DEALER_REFUND_EMAIL_AFTER_REFUND_FAIL = "E-pastu nosūtīt neizdevās. Nauda jau atgriezta.";

/** ERR-029: īss iemesls no body.message, bez body.error / HTTP. */
export function dealerRefundNotifyAfterRefundError(message: string | undefined): string {
  return adminWorkspaceOptionalMessage(message, DEALER_REFUND_EMAIL_AFTER_REFUND_FAIL);
}