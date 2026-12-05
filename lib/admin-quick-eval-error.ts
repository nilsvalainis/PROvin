import { adminErrorFromCode, ADMIN_RETRY_AGAIN } from "@/lib/api-client-response";

const MAP: Record<string, string> = {
  session_expired: "Sesija beigusies. Pārlādē lapu.",
  not_found: "Sesija nav atrasta",
  forbidden: "Nav tiesību",
};

export function quickEvalActionErrorMessage(code: string | undefined): string {
  return adminErrorFromCode(code, MAP, ADMIN_RETRY_AGAIN);
}