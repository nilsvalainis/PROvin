import { adminErrorFromCode, ADMIN_LOAD_AGAIN } from "@/lib/api-client-response";

const MAP: Record<string, string> = {
  browser_required: "Nepieciešams atvērt avotu pārlūkā",
  not_found: "Avots neatrada datus",
  invalid_vin: "Nav derīgs VIN",
  forbidden: "Nav tiesību",
  rate_limited: "Pārāk daudz pieprasījumu. Uzgaidi un mēģini vēlreiz.",
};

export function vinRegistryErrorMessage(code: string | undefined, _httpStatus?: number): string {
  return adminErrorFromCode(code, MAP, ADMIN_LOAD_AGAIN);
}