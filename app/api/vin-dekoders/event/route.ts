import { NextResponse } from "next/server";
import { getClientIpFromRequest } from "@/lib/client-ip";
import { checkRateLimit } from "@/lib/rate-limit";
import { VIN_CHECK_CTAS, VIN_CHECK_SOURCES, VIN_PREVIEW_STEPS, type VinCheckCta, type VinCheckSource, type VinPreviewStep } from "@/lib/vin-check-stats";
import { recordVinCheckEvent } from "@/lib/vin-check-stats-store";

export const runtime = "nodejs";
export const maxDuration = 10;

/** VIN dekodera CTA klikšķi un priekšskata soļi (konversijai statistikā). Tikai skaitītājs, bez VIN. */
export async function POST(req: Request) {
  const ip = getClientIpFromRequest(req);
  const rl = await checkRateLimit(`vin-dekoders-event:${ip}`, 30, 10 * 60 * 1000);
  if (!rl.ok) return new NextResponse(null, { status: 204 });
  let body: { cta?: unknown; src?: unknown; preview?: unknown } = {};
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return new NextResponse(null, { status: 204 });
  }
  const cta = (VIN_CHECK_CTAS as readonly string[]).includes(String(body.cta)) ? (body.cta as VinCheckCta) : null;
  const source = (VIN_CHECK_SOURCES as readonly string[]).includes(String(body.src)) ? (body.src as VinCheckSource) : "direct";
  const step = (VIN_PREVIEW_STEPS as readonly string[]).includes(String(body.preview)) ? (body.preview as VinPreviewStep) : null;
  if (step) await recordVinCheckEvent({ type: "preview", step });
  if (cta) await recordVinCheckEvent({ type: "cta", cta, source });
  return new NextResponse(null, { status: 204 });
}
