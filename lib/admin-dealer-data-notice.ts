import { adminErrorFromCode, ADMIN_NETWORK_AGAIN } from "@/lib/api-client-response";

const MAP: Record<string, string> = {
  invalid_vin: "Nav derīga VIN vai LV numurzīmes.",
  not_found: "Darbs nav atrasts",
  busy: "Ielāde jau notiek",
  forbidden: "Nav tiesību",
};

export function dealerDataJobControlNotice(body: {
  message?: string;
  reason?: string;
  error?: string;
}): string | null {
  if (typeof body.message === "string" && body.message.trim()) return body.message.trim();
  if (typeof body.reason === "string" && body.reason.trim()) return body.reason.trim();
  return adminErrorFromCode(
    body.error,
    MAP,
    "Neizdevās. Mēģini vēlreiz vai pārbaudi VIN.",
  );
}

export { ADMIN_NETWORK_AGAIN };