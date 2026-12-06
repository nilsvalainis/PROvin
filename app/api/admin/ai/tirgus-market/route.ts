/**
 * Admin: AI — tirgus dati (ss.lv + IRISS EU izsoles + Latvijas tirgus).
 */
import { NextResponse } from "next/server";
import { adminAiRouteCatchResult } from "@/lib/admin-ai-route-safe-error";
import { nextJsonBodyWithAiUsage } from "@/lib/admin-ai-route-response";

import { getAdminSession } from "@/lib/admin-auth";
import { assertAiAllowedForSession } from "@/lib/admin-ai-demo-guard";
import { hasAnyAdminAiProviderKey } from "@/lib/admin-ai-dispatch";
import { mergeSourceBlocksFromBody, parseAiOrderContextFromBody } from "@/lib/admin-ai-api-body";
import { generateTirgusMarketWithAi } from "@/lib/admin-ai-tirgus-market";

export const maxDuration = 300;
export const runtime = "nodejs";

export async function POST(req: Request) {
  const ok = await getAdminSession();
  if (!ok) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  if (!hasAnyAdminAiProviderKey()) {
    return NextResponse.json({ error: "missing_ai_key" }, { status: 503 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  const b = body as Record<string, unknown>;
  const sessionId = typeof b.sessionId === "string" ? b.sessionId.trim() : "";
  const guard = await assertAiAllowedForSession(sessionId);
  if (!guard.ok) {
    return NextResponse.json(
      { error: guard.error, ...(guard.detail ? { detail: guard.detail } : {}) },
      { status: guard.status },
    );
  }

  const sourceBlocks = mergeSourceBlocksFromBody(b);

  try {
    return await nextJsonBodyWithAiUsage(() =>
      generateTirgusMarketWithAi(parseAiOrderContextFromBody(b, sourceBlocks)),
    );
  } catch (e) {
    const { error, status } = adminAiRouteCatchResult("[ai/tirgus-market]", e, {
      empty_order_context: 400,
      empty_tirgus_comment: 502,
    });
    return NextResponse.json({ error }, { status });
  }
}
