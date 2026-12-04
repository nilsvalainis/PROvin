/**
 * Admin: latviešu gramatikas labošana caur AI (flash). Atslēga: `process.env.ANTHROPIC_API_KEY` (tikai serverī).
 */
import { NextResponse } from "next/server";
import { nextJsonWithAiUsage } from "@/lib/admin-ai-route-response";
import { getAdminSession } from "@/lib/admin-auth";
import { assertAiAllowedForSession } from "@/lib/admin-ai-demo-guard";
import { logAdminAiRouteError } from "@/lib/admin-ai-route-safe-error";
import { polishLatvianTextWithAi } from "@/lib/admin-ai-polish";
import { getAnthropicApiKeyFromEnv } from "@/lib/admin-ai";

export const maxDuration = 60;
export const runtime = "nodejs";
export const preferredRegion = "fra1";

function str(v: unknown): string {
  return typeof v === "string" ? v : "";
}

export async function POST(req: Request) {
  try {
    const ok = await getAdminSession();
    if (!ok) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }

    if (!getAnthropicApiKeyFromEnv()) {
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
    const sessionId = str(b.sessionId).trim();
    const guard = await assertAiAllowedForSession(sessionId);
    if (!guard.ok) {
      return NextResponse.json(
        { error: guard.error, ...(guard.detail ? { detail: guard.detail } : {}) },
        { status: guard.status },
      );
    }

    const text = typeof b.text === "string" ? b.text : "";
    if (!text.trim()) {
      return NextResponse.json({ error: "empty_text" }, { status: 400 });
    }

    try {
      return await nextJsonWithAiUsage(() => polishLatvianTextWithAi(text));
    } catch (e) {
      logAdminAiRouteError("[ai-polish-lv] AI", e);
      return NextResponse.json({ error: "polish_failed" }, { status: 502 });
    }
  } catch (e) {
    logAdminAiRouteError("[ai-polish-lv] route", e);
    return NextResponse.json({ error: "polish_failed" }, { status: 502 });
  }
}