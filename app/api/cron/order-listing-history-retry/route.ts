/**
 * Fona atkārtojums (03.12): pēc apmaksas sludinājuma vēsture nebija ielasāma (Adify bloķēja serveri) -
 * 2 mēģinājumi ar pauzi, tā pati ielase kā adminā pogai «Ielasīt vēsturi». Atbild uzreiz, darbs iet `after()`.
 * Vārti: `Authorization: Bearer CRON_SECRET`. Nekādu pirkumu.
 */
import { recordCronRouteFailure } from "@/lib/cron-route-failure";

import { NextResponse, after } from "next/server";

import { isSafeOrderDraftSessionId } from "@/lib/admin-order-draft-store";
import { listingHistoryRetryRouteGate, runListingHistoryRetries } from "@/lib/order-listing-history-retry";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(req: Request) {
  const gate = listingHistoryRetryRouteGate(req.headers.get("authorization"));
  if (!gate.ok) return NextResponse.json({ error: gate.error }, { status: gate.status });
  let body: Record<string, unknown> = {};
  try {
    const raw = (await req.json()) as unknown;
    if (raw && typeof raw === "object") body = raw as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  const sessionId = typeof body.sessionId === "string" ? body.sessionId.trim() : "";
  const listingUrl = typeof body.listingUrl === "string" ? body.listingUrl.trim() : "";
  if (!isSafeOrderDraftSessionId(sessionId) || !listingUrl) return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  after(async () => {
    try {
      const r = await runListingHistoryRetries(sessionId, listingUrl);
      console.info("[cron/order-listing-history-retry]", { sessionId: sessionId.slice(-8), outcome: r });
    } catch (err) {
      recordCronRouteFailure("cron/order-listing-history-retry", err instanceof Error ? err.message : "unknown");
    }
  });
  return NextResponse.json({ ok: true, queued: true }, { status: 202 });
}
