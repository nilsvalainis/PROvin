import { adminErrorFromCode, ADMIN_RETRY_AGAIN } from "@/lib/api-client-response";

const LOGIN_MAP: Record<string, string> = {
  invalid_credentials: "Nepareizs lietotājvārds vai parole",
  locked: "Pārāk daudz mēģinājumu. Uzgaidi un mēģini vēlreiz.",
  totp_required: "Nepieciešams 2FA kods",
  invalid_totp: "Nepareizs 2FA kods",
  not_configured: "Administratora vide nav konfigurēta",
};

export function adminLoginErrorMessage(code: string | undefined): string {
  return adminErrorFromCode(code, LOGIN_MAP, "Neizdevās pieteikties");
}

export function b2bDemoAuthErrorMessage(code: string | undefined, fallback: string): string {
  return adminErrorFromCode(code, { ...LOGIN_MAP, weak_password: "Parole par vāju" }, fallback);
}

export function staffInviteErrorMessage(code: string | undefined): string {
  return adminErrorFromCode(
    code,
    { weak_password: "Parole par vāju", invalid_token: "Uzaicinājuma saite nav derīga" },
    "Neizdevās iestatīt paroli.",
  );
}

export { ADMIN_RETRY_AGAIN };