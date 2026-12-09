import { adminErrorFromCode, ADMIN_RETRY_AGAIN } from "@/lib/api-client-response";

const STAFF_ACTION_MAP: Record<string, string> = {
  invalid_email: "Nederīga e-pasta adrese",
  already_invited: "Uzaicinājums jau nosūtīts",
  not_found: "Lietotājs nav atrasts",
  forbidden: "Nav tiesību veikt šo darbību",
  locked: "Pārāk daudz mēģinājumu. Uzgaidi un mēģini vēlreiz.",
};

export function staffActionErrorMessage(code: string | undefined, fallback: string): string {
  return adminErrorFromCode(code, STAFF_ACTION_MAP, fallback);
}

export function staffInviteErrorMessage(code: string | undefined): string {
  return staffActionErrorMessage(code, "Neizdevās uzaicināt.");
}

export function staffBulkActionErrorMessage(code: string | undefined): string {
  return staffActionErrorMessage(code, "Neizdevās izpildīt darbību.");
}

export { ADMIN_RETRY_AGAIN };