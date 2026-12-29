/**
 * Admin (tikai lasīšana): AI ģenerētais teksts pret nosūtīto (Nils 29.12.2026, izmērāmība).
 *
 * GET ?sessionId=<sid>        -> { records, pairs } vienam pasūtījumam
 * GET [?since=YYYY-MM-DD]     -> { sessions: [{ sessionId, latestAt }] } (pēdējie 200, jaunākie pirmie)
 *
 * AI netiek saukts; dati - tikai lauku teksti, kas jau ir pasūtījumā.
 */
import { NextResponse } from "next/server";

import { getAdminSession } from "@/lib/admin-auth";
import { isSafeOrderDraftSessionId } from "@/lib/admin-order-draft-store";
import { AI_TEXT_PAIRS_MAX_SESSIONS, buildAiTextPairs } from "@/lib/ai-text-pairs";
import { listAiTextPairSessions, readAiTextPairRecords } from "@/lib/ai-text-pairs-store";

export const runtime = "nodejs";

const NO_STORE = { "Cache-Control": "no-store" };

export async function GET(req: Request) {
  if (!(await getAdminSession())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const params = new URL(req.url).searchParams;
  const sessionId = params.get("sessionId")?.trim() ?? "";
  if (sessionId) {
    if (!isSafeOrderDraftSessionId(sessionId)) return NextResponse.json({ error: "invalid_session" }, { status: 400 });
    const records = await readAiTextPairRecords(sessionId);
    return NextResponse.json({ sessionId, records, pairs: buildAiTextPairs(records) }, { headers: NO_STORE });
  }
  const since = params.get("since")?.trim() ?? "";
  if (since && !/^\d{4}-\d{2}-\d{2}$/.test(since)) return NextResponse.json({ error: "invalid_since" }, { status: 400 });
  const sinceKey = since.replace(/-/g, "");
  const sessions = [...(await listAiTextPairSessions()).entries()]
    .filter(([, ts]) => !sinceKey || ts.slice(0, 8) >= sinceKey)
    .sort((a, b) => b[1].localeCompare(a[1]))
    .slice(0, AI_TEXT_PAIRS_MAX_SESSIONS)
    .map(([id, latestAt]) => ({ sessionId: id, latestAt }));
  return NextResponse.json({ sessions }, { headers: NO_STORE });
}
