import { NextResponse } from "next/server";

import { getAdminSession } from "@/lib/admin-auth";
import { isSafeOrderDraftSessionId } from "@/lib/admin-order-draft-store";
import { listCtrOrderFiles, readCtrOrderFile } from "@/lib/ctr-order-files";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Dīlera izdrukas pasūtījumam: bez `file` - saraksts, ar `file` - pats PDF (pievienošanai klienta e-pastam). */
export async function GET(req: Request) {
  if (!(await getAdminSession())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const url = new URL(req.url);
  const sessionId = url.searchParams.get("sessionId")?.trim() ?? "";
  if (!isSafeOrderDraftSessionId(sessionId)) return NextResponse.json({ error: "invalid_session" }, { status: 400 });
  const file = url.searchParams.get("file");
  if (file === null) {
    const res = await listCtrOrderFiles(sessionId).catch(() => null);
    return res ? NextResponse.json({ ok: true, ...res }) : NextResponse.json({ error: "list_failed" }, { status: 502 });
  }
  const bytes = await readCtrOrderFile(sessionId, file);
  if (!bytes) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return new NextResponse(Buffer.from(bytes), {
    headers: { "Content-Type": "application/pdf", "Cache-Control": "private, no-store" },
  });
}
