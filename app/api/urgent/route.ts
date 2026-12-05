import { NextResponse } from "next/server";
import { getUrgentAvailability } from "@/lib/urgent-availability";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Mājas lapas kartīte: vai «Steidzami» pieejams un kurā fāzē (pirms/pēc robežlaika).
 * null - opciju nerāda (izslēgts adminā vai dienas limits pilns). Limita skaitu nerāda.
 */
export async function GET() {
  try {
    const { quotes } = await getUrgentAvailability();
    const pick = (q: (typeof quotes)["audits"]) => (q ? { phase: q.phase, priceCents: q.priceCents } : null);
    return NextResponse.json(
      { audits: pick(quotes.audits), dealer: pick(quotes.dealer) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    console.warn("[api/urgent] failed", e instanceof Error ? e.message.slice(0, 200) : e);
    return NextResponse.json({ audits: null, dealer: null }, { headers: { "Cache-Control": "no-store" } });
  }
}
