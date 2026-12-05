/**
 * Sludinājuma ievades analīze → „Pārdošanas sludinājuma konteksts” (Groq Llama 3).
 * Atslēga tikai serverī: `process.env.GROQ_API_KEY`.
 */
import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import {
  analyzeListingPasteForSalesContextWithGroq,
  getGroqApiKeyFromEnv,
} from "@/lib/admin-ai-polish-lv";
import {
  payloadTooLargeResponse,
  readJsonBodyLimited,
  REQUEST_BODY_LIMIT_AI_ANALYZE_JSON_BYTES,
} from "@/lib/read-request-body-limited";

export const maxDuration = 60;
export const runtime = "nodejs";
export const preferredRegion = "fra1";

export async function POST(req: Request) {
  try {
    console.log(
      "Serveris mēģina lietot atslēgu:",
      process.env.GROQ_API_KEY ? "Atrasta" : "Nav atrasta",
    );

    const ok = await getAdminSession();
    if (!ok) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }

    const apiKey = getGroqApiKeyFromEnv();
    if (!apiKey) {
      return NextResponse.json({ error: "missing_groq_key" }, { status: 503 });
    }

    const parsed = await readJsonBodyLimited(req, REQUEST_BODY_LIMIT_AI_ANALYZE_JSON_BYTES);
    if (!parsed.ok) {
      if (parsed.reason === "too_large") return payloadTooLargeResponse();
      return NextResponse.json({ error: "invalid_json" }, { status: 400 });
    }
    const body = parsed.value;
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
      const msg = e instanceof Error ? e.message : "unknown";
      console.error("[ai/analyze] Groq:", msg);
      return NextResponse.json({ error: "analysis_failed", detail: msg }, { status: 502 });
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : "unknown";
    console.error("[ai/analyze] route:", e);
    return NextResponse.json({ error: "analysis_failed", detail: msg }, { status: 502 });
  }
}
