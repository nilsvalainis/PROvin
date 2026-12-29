import { NextResponse } from "next/server";

import { getAdminSession } from "@/lib/admin-auth";
import { isSafeOrderDraftSessionId } from "@/lib/admin-order-draft-store";
import type { LtabBlockState, WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";
import { resolveApplySourceBlocks } from "@/lib/apply-source-blocks-server";
import { markLtabAutoApplied } from "@/lib/ltab-auto";
import { applyLtabStatusToBlock } from "@/lib/ltab-apply";
import { readLtabAutoStatus } from "@/lib/ltab-auto-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * Admin: LTAB automātikas rezultāts -> LTAB bloks (tas pats `set_ltab_certificate` ceļš, ko manuālā PDF augšupielāde).
 * Atgriež tikai izmainīto bloku; saglabā klienta autosave (kā vendor-pdf).
 */
export async function POST(req: Request) {
  if (!(await getAdminSession())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  const sessionId = typeof body.sessionId === "string" ? body.sessionId.trim() : "";
  if (!isSafeOrderDraftSessionId(sessionId)) return NextResponse.json({ error: "invalid_session" }, { status: 400 });
  const status = await readLtabAutoStatus(sessionId);
  if (!status || (status.state !== "claims" && status.state !== "no_claims")) {
    return NextResponse.json({ error: "no_result" }, { status: 409 });
  }
  // Bez `ltab` pieprasījumā - saglabātais LTAB bloks (ar roku rakstītais komentārs u.c. nepazūd).
  let blocks: WorkspaceSourceBlocks;
  try {
    blocks = await resolveApplySourceBlocks(sessionId, { ltab: body.ltab as LtabBlockState | undefined }, ["ltab"]);
  } catch {
    return NextResponse.json({ error: "missing_source_blocks" }, { status: 503 });
  }
  if (status.state === "claims" && !status.certificate) return NextResponse.json({ error: "no_certificate" }, { status: 409 });
  const ltab = applyLtabStatusToBlock(blocks.ltab, status) ?? blocks.ltab;
  const next = await markLtabAutoApplied(sessionId);
  return NextResponse.json({ ok: true, ltab, status: next });
}
