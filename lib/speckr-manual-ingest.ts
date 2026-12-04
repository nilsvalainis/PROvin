/** Speckr manuālā ielāde (kodols): admin maršruts un fona darbs `speckr_ingest`. */
import "server-only";

import { fetchSpeckrVehicleSpecs, speckrApiConfigured } from "@/lib/speckr-api";

export async function runSpeckrManualIngest(vin: string): Promise<{ status: number; body: Record<string, unknown> }> {
  if (!speckrApiConfigured()) return { status: 503, body: { error: "missing_speckr_credentials" } };
  const result = await fetchSpeckrVehicleSpecs(vin);
  if (result.outcome === "needs_payment") return { status: 402, body: { ok: false, error: "insufficient_credits", result } };
  if (result.outcome === "error" && result.errorCode === "unauthorized") {
    return { status: 502, body: { ok: false, error: "speckr_unauthorized", result } };
  }
  return { status: 200, body: { ok: result.outcome === "ok", vin, fetchedAt: new Date().toISOString(), result } };
}
