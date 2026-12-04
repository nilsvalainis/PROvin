import { NextResponse } from "next/server";
import { runIrissPavadzimesDropboxSync } from "@/lib/iriss-pavadzimes-store";
import { IRISS_RELAY_STAFF_ACTOR, recordIrissRelayStaffAudit } from "@/lib/iriss-relay-staff-audit";
import { verifyPavadzimesSyncSecret } from "@/lib/pavadzimes-sync-secret";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function POST(req: Request) {
  const secret = req.headers.get("x-sync-secret");
  if (!verifyPavadzimesSyncSecret(secret)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  try {
    const out = await runIrissPavadzimesDropboxSync();
    await recordIrissRelayStaffAudit({
      req,
      logTag: "iriss/pavadzimes/sync",
      actorId: IRISS_RELAY_STAFF_ACTOR.pavadzimesSync,
      target: "iriss-pavadzimes",
      op: "dropbox_sync",
      meta: {
        ok: out.ok,
        itemCount: out.itemCount,
        indexChanged: out.indexChanged,
        pendingParse: out.pendingParse,
      },
    });
    return NextResponse.json({
      ok: out.ok,
      updatedAt: out.updatedAt,
      itemCount: out.itemCount,
      indexChanged: out.indexChanged,
      pendingParse: out.pendingParse,
      dropboxConfigured: out.dropboxConfigured,
      dropboxError: out.dropboxError,
    });
  } catch (e) {
    console.error("[iriss pavadzimes sync]", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "sync_failed" }, { status: 500 });
  }
}
