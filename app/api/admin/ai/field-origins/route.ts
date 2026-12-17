/**
 * Admin: FLASH MAX logam - kuri lauki labots ar roku (17.12 manuālo lauku aizsardzība). Tikai lasa melnrakstu un
 * AI nospiedumus; AI netiek saukts.
 */
import { NextResponse } from "next/server";

import { getAdminSession } from "@/lib/admin-auth";
import { flashMaxFieldOrigins } from "@/lib/admin-bg-jobs-flashmax-runner";
import { readFlashMaxDraftSnapshot } from "@/lib/admin-bg-jobs-flashmax-server";
import { FLASH_MAX_JOBS, expandFlashMaxMenuJobs } from "@/lib/admin-flash-max";
import { isSafeOrderDraftSessionId } from "@/lib/admin-order-draft-store";
import { readFieldOriginStamps } from "@/lib/ai-field-origin-store";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const session = await getAdminSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const sessionId = new URL(req.url).searchParams.get("sessionId")?.trim() ?? "";
  if (!isSafeOrderDraftSessionId(sessionId)) return NextResponse.json({ error: "invalid_session" }, { status: 400 });
  const [draft, stamps] = await Promise.all([readFlashMaxDraftSnapshot(sessionId), readFieldOriginStamps(sessionId)]);
  const menuIds = expandFlashMaxMenuJobs(FLASH_MAX_JOBS, draft.sourceBlocks).map((j) => j.id);
  return NextResponse.json({ origins: flashMaxFieldOrigins(menuIds, draft, stamps) }, { headers: { "Cache-Control": "no-store" } });
}
