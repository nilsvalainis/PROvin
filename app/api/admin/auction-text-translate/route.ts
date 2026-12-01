/**
 * Izsoļu aprakstu (AUTO1 / Openlane / … pārdevēja teksti) tulkojums klienta atskaites valodā pirms PDF būves.
 *
 * 01.12 (Nils, WBAUY11090A908811): AUDITS PDF izsoļu kartītēs vācu apraksts «Wenn man um Kurven fährt…» palika
 * netulkots. «Izsoļu arhīva» PDF to jau tulko (`translateAuctionArchiveTexts`, Gemini Flash) - šeit tā pati loģika
 * pārlūka PDF būvei. Rezultāts netiek saglabāts pasūtījumā (tikai PDF brīdī).
 */
import { NextResponse } from "next/server";

import { getAdminSession } from "@/lib/admin-auth";
import { hasAnyAdminAiProviderKey } from "@/lib/admin-ai-dispatch";
import { assertAiAllowedForSession } from "@/lib/admin-ai-demo-guard";
import { translateAuctionArchiveTexts } from "@/lib/auction-archive-pdf";
import type { ClientReportLang } from "@/lib/client-report-i18n";

export const maxDuration = 60;
export const runtime = "nodejs";

const MAX_TEXTS = 40;
const MAX_TEXT_LEN = 2000;

export async function POST(req: Request) {
  if (!(await getAdminSession())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!hasAnyAdminAiProviderKey()) return NextResponse.json({ error: "missing_ai_key" }, { status: 503 });

  const body = (await req.json().catch(() => null)) as { sessionId?: unknown; lang?: unknown; texts?: unknown } | null;
  const sessionId = typeof body?.sessionId === "string" ? body.sessionId.trim() : "";
  if (!sessionId) return NextResponse.json({ error: "missing_session" }, { status: 400 });
  const langRaw = typeof body?.lang === "string" ? body.lang.trim() : "lv";
  if (langRaw !== "lv" && langRaw !== "en" && langRaw !== "ru" && langRaw !== "de") {
    return NextResponse.json({ error: "invalid_lang" }, { status: 400 });
  }
  const lang = langRaw as ClientReportLang;
  const texts = Array.isArray(body?.texts)
    ? [...new Set(body.texts.filter((t): t is string => typeof t === "string").map((t) => t.trim()).filter((t) => t && t.length <= MAX_TEXT_LEN))].slice(0, MAX_TEXTS)
    : [];
  if (texts.length === 0) return NextResponse.json({ ok: true, translations: {} });

  const guard = await assertAiAllowedForSession(sessionId);
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error, ...(guard.detail ? { detail: guard.detail } : {}) }, { status: guard.status });
  }

  try {
    const map = await translateAuctionArchiveTexts(texts, undefined, lang);
    return NextResponse.json({ ok: true, translations: Object.fromEntries(map) });
  } catch (e) {
    return NextResponse.json({ error: "translate_failed", detail: e instanceof Error ? e.message.slice(0, 200) : "" }, { status: 502 });
  }
}
