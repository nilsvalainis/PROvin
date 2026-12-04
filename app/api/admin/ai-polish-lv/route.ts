/**
 * Admin: latviešu gramatikas labošana caur AI (flash). Atslēga: `process.env.ANTHROPIC_API_KEY` (tikai serverī).
 */
import { NextResponse } from "next/server";
import { nextJsonWithAiUsage } from "@/lib/admin-ai-route-response";
import { getAdminSession } from "@/lib/admin-auth";
import { polishLatvianTextWithAi } from "@/lib/admin-ai-polish";
import { getAnthropicApiKeyFromEnv } from "@/lib/admin-ai";
import { logSafeError } from "@/lib/log-redact";

export const maxDuration = 60;
export const runtime = "nodejs";
export const preferredRegion = "fra1";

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
    const text = typeof (body as { text?: unknown }).text === "string" ? (body as { text: string }).text : "";
    if (!text.trim()) {
      return NextResponse.json({ error: "empty_text" }, { status: 400 });
    }

    try {
      return await nextJsonWithAiUsage(() => polishLatvianTextWithAi(text));
    } catch (e) {
      const msg = e instanceof Error ? e.message : "unknown";
      console.error("[ai-polish-lv] AI:", msg);
      return NextResponse.json({ error: "polish_failed", detail: msg }, { status: 502 });
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : "unknown";
    console.error("[ai-polish-lv] route:", logSafeError(e));
    return NextResponse.json({ error: "polish_failed", detail: msg }, { status: 502 });
  }
}
