import { NextResponse } from "next/server";
import { getUrgentAvailability } from "@/lib/urgent-availability";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Mājas lapas kartīte: vai «Steidzami» šodien atvērts, servera laiks un robežlaiks. Termiņu kartīte rēķina ar to pašu
 * `urgentQuote`, tāpēc 18:00, 22:00 un pusnakts pāriet arī atvērtā lapā. Limita skaitu nerāda.
 */
export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  try {
    const nowMs = Date.now();
    const { settings, open } = await getUrgentAvailability({ nowMs });
    return NextResponse.json({ nowMs, cutoff: settings.cutoff, open }, { headers });
  } catch (e) {
    console.warn("[api/urgent] failed", e instanceof Error ? e.message.slice(0, 200) : e);
    return NextResponse.json({ error: "unavailable" }, { status: 503, headers });
  }
}
