/**
 * Admin: AI — ātrā sludinājuma komentārs (Gemini Flash / Gemini).
 */
import { NextResponse } from "next/server";
import { nextJsonBodyWithAiUsage } from "@/lib/admin-ai-route-response";

import { getAdminSession } from "@/lib/admin-auth";
import { assertAiAllowedForListingPeekAi } from "@/lib/admin-ai-demo-guard";
import { hasAnyAdminAiProviderKey } from "@/lib/admin-ai-dispatch";
import { logAdminAiRouteError } from "@/lib/admin-ai-route-safe-error";
import { generateListingPeekCommentWithAi } from "@/lib/admin-ai-listing-peek";
import { quickEvalAiContextForPeek } from "@/lib/quick-eval-service";
import { parseAiModelTier } from "@/lib/ai-admin-model-tier";

export const maxDuration = 300;
export const runtime = "nodejs";

function str(v: unknown): string {
  return typeof v === "string" ? v : "";
}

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
  const guard = await assertAiAllowedForListingPeekAi({
    sessionId: str(b.sessionId),
    peekId: str(b.peekId),
  });
  if (!guard.ok) {
    return NextResponse.json(
      { error: guard.error, ...(guard.detail ? { detail: guard.detail } : {}) },
      { status: guard.status },
    );
  }

  const listingUrl = str(b.listingUrl).trim();
  if (!listingUrl) {
    return NextResponse.json({ error: "empty_order_context" }, { status: 400 });
  }

  try {
    return await nextJsonBodyWithAiUsage(async () => {
      const registryContext = await quickEvalAiContextForPeek(str(b.peekId)).catch(() => "");
      const result = await generateListingPeekCommentWithAi({
        listingUrl,
        registryContext,
        operatorNotes: str(b.operatorNotes),
        existingDraftPlain: str(b.existingDraftPlain).trim() || undefined,
        modelTier:
          str(b.modelTier).trim() ? parseAiModelTier(b.modelTier) : "gemini-flash",
      });
      return {
        ...result.lines,
        closer: result.closer,
        text: result.text,
      };
    });
  } catch (e) {
    const msg = logAdminAiRouteError("[ai/listing-peek-comment]", e);
    if (msg === "empty_order_context") {
      return NextResponse.json({ error: "empty_order_context" }, { status: 400 });
    }
    return NextResponse.json({ error: "generation_failed" }, { status: 502 });
  }
}