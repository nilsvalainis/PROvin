/**
 * Sludinājuma ievades analīze → „Pārdošanas sludinājuma konteksts” (Groq Llama 3).
 * Atslēga tikai serverī: `process.env.GROQ_API_KEY`.
 */
import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { logAdminAiRouteError } from "@/lib/admin-ai-route-safe-error";
import {
  analyzeListingPasteForSalesContextWithGroq,
  getGroqApiKeyFromEnv,
} from "@/lib/admin-ai-polish-lv";

export const maxDuration = 60;
export const runtime = "nodejs";
export const preferredRegion = "fra1";

export async function POST(req: Request) {
  try {
    const ok = await getAdminSession();
    if (!ok) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }

    const apiKey = getGroqApiKeyFromEnv();
    if (!apiKey) {
      return NextResponse.json({ error: "missing_groq_key" }, { status: 503 });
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
      const analyzed = await analyzeListingPasteForSalesContextWithGroq(text);
      return NextResponse.json({ text: analyzed });
    } catch (e) {
      logAdminAiRouteError("[ai/analyze] Groq", e);
      return NextResponse.json({ error: "analysis_failed" }, { status: 502 });
    }
  } catch (e) {
    logAdminAiRouteError("[ai/analyze] route", e);
    return NextResponse.json({ error: "analysis_failed" }, { status: 502 });
  }
}