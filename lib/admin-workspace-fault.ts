import { adminErrorFromCode, isUnsafeUserFacingErrorText, ADMIN_NETWORK_AGAIN } from "@/lib/api-client-response";

export const ADMIN_WORKSPACE_NOTIFY_FAIL = "Neizdevās nosūtīt.";
export const ADMIN_WORKSPACE_TRANSLATE_FAIL = "Tulkošana neizdevās. Atskaite tiks atvērta latviski.";
export const ADMIN_WORKSPACE_PARTIAL_TRANSLATE = "Daļa atskaites palika latviski.";
export const ADMIN_WORKSPACE_HTML_UPLOAD_FAIL = "Atskaites HTML neizdevās augšupielādēt.";
export const ADMIN_WORKSPACE_SERVER_PDF_FAIL = "Servera PDF neizdevās.";
export const ADMIN_WORKSPACE_PREVIEW_FAIL = "Priekšskats neizdevās. Mēģini vēlreiz.";
export const ADMIN_WORKSPACE_EXTRA_PDF_FAIL = "Neizdevās saglabāt PDF.";

const NOTIFY_MAP: Record<string, string> = {
  recipient_mismatch: "Saņēmējs neatbilst pasūtījumam",
  missing_email: "Nepieciešams derīgs klienta e-pasts",
  rate_limited: "Pārāk daudz mēģinājumu. Uzgaidi un mēģini vēlreiz.",
};

export function adminWorkspaceNotifyError(code: string | undefined, composed: string | null): string {
  if (composed && !isUnsafeUserFacingErrorText(composed)) return composed;
  return adminErrorFromCode(code, NOTIFY_MAP, ADMIN_WORKSPACE_NOTIFY_FAIL);
}

export function adminWorkspaceOptionalMessage(msg: string | undefined, fallback: string): string {
  const t = typeof msg === "string" ? msg.trim() : "";
  if (t && !isUnsafeUserFacingErrorText(t)) return t;
  return fallback;
}

export { ADMIN_NETWORK_AGAIN };