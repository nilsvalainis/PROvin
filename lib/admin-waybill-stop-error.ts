import { adminErrorFromCode } from "@/lib/api-client-response";

const MAP: Record<string, string> = {
  not_found: "Pavadzīme nav atrasta",
  already_stopped: "Pavadzīme jau apturēta",
  forbidden: "Nav tiesību apturēt",
};

export function waybillStopErrorMessage(code: string | undefined): string {
  return adminErrorFromCode(code, MAP, "Neizdevās pārtraukt. Mēģini vēlreiz.");
}