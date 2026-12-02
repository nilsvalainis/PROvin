/**
 * Izsoļu aprakstu (AUTO1 / Openlane / … pārdevēja teksti) tulkojums klienta atskaites valodā pirms PDF būves.
 *
 * 01.12 (Nils, WBAUY11090A908811): AUDITS PDF izsoļu kartītēs vācu apraksts «Wenn man um Kurven fährt…» palika
 * netulkots. 02.12 (Nils, A): tulkojums tiek SAGLABĀTS (`auction_text_translations/<sessionId>.json`) - AI tulko
 * tikai jaunos tekstus, nākamais PDF lieto saglabāto; adminā redzams oriģināls + tulkojums (GET), labojams (PATCH).
 */
import { NextResponse } from "next/server";

import { getAdminSession } from "@/lib/admin-auth";
import { hasAnyAdminAiProviderKey } from "@/lib/admin-ai-dispatch";
import { assertAiAllowedForSession } from "@/lib/admin-ai-demo-guard";
import { isSafeOrderDraftSessionId } from "@/lib/admin-order-draft-store";
import {
  getOrCreateAuctionTextTranslations,
  readAuctionTextTranslations,
  writeAuctionTextTranslations,
} from "@/lib/auction-text-translation-store";
import { AUCTION_TEXT_SOURCE_MAX_LEN, editAuctionTextTranslation, missingAuctionTextTranslations } from "@/lib/auction-text-translations";
import type { ClientReportLang } from "@/lib/client-report-i18n";

export const maxDuration = 60;
export const runtime = "nodejs";

const MAX_TEXTS = 40;

function parseLang(raw: unknown): ClientReportLang | null {
  const v = typeof raw === "string" ? raw.trim() : "lv";
  return v === "lv" || v === "en" || v === "ru" || v === "de" ? v : null;
}

export async function GET(req: Request) {
  if (!(await getAdminSession())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const sessionId = new URL(req.url).searchParams.get("sessionId")?.trim() ?? "";
  if (!isSafeOrderDraftSessionId(sessionId)) return NextResponse.json({ error: "missing_session" }, { status: 400 });
  const doc = await readAuctionTextTranslations(sessionId);
  return NextResponse.json({ ok: true, items: doc.items });
}

export async function POST(req: Request) {
  if (!(await getAdminSession())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const body = (await req.json().catch(() => null)) as { sessionId?: unknown; lang?: unknown; texts?: unknown } | null;
  const sessionId = typeof body?.sessionId === "string" ? body.sessionId.trim() : "";
  if (!isSafeOrderDraftSessionId(sessionId)) return NextResponse.json({ error: "missing_session" }, { status: 400 });
  const lang = parseLang(body?.lang);
  if (!lang) return NextResponse.json({ error: "invalid_lang" }, { status: 400 });
  const texts = Array.isArray(body?.texts)
    ? [
        ...new Set(
          body.texts
            .filter((t): t is string => typeof t === "string")
            .map((t) => t.trim())
            .filter((t) => t && t.length <= AUCTION_TEXT_SOURCE_MAX_LEN),
        ),
      ].slice(0, MAX_TEXTS)
    : [];
  if (texts.length === 0) return NextResponse.json({ ok: true, translations: {} });

  // Saglabātie tulkojumi derīgi bez AI; atslēgas / demo sargu prasa tikai, ja kaut kas jātulko no jauna.
  const needsAi = missingAuctionTextTranslations(await readAuctionTextTranslations(sessionId), lang, texts).length > 0;
  if (needsAi) {
    if (!hasAnyAdminAiProviderKey()) return NextResponse.json({ error: "missing_ai_key" }, { status: 503 });
    const guard = await assertAiAllowedForSession(sessionId);
    if (!guard.ok) {
      return NextResponse.json({ error: guard.error, ...(guard.detail ? { detail: guard.detail } : {}) }, { status: guard.status });
    }
  }

  try {
    const map = await getOrCreateAuctionTextTranslations(sessionId, texts, lang);
    return NextResponse.json({ ok: true, translations: Object.fromEntries(map) });
  } catch (e) {
    return NextResponse.json({ error: "translate_failed", detail: e instanceof Error ? e.message.slice(0, 200) : "" }, { status: 502 });
  }
}

/** Admin labojums: { sessionId, lang, source, text } - tukšs `text` dzēš ierakstu (nākamais PDF tulkos no jauna). */
export async function PATCH(req: Request) {
  if (!(await getAdminSession())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = (await req.json().catch(() => null)) as
    | { sessionId?: unknown; lang?: unknown; source?: unknown; text?: unknown }
    | null;
  const sessionId = typeof body?.sessionId === "string" ? body.sessionId.trim() : "";
  if (!isSafeOrderDraftSessionId(sessionId)) return NextResponse.json({ error: "missing_session" }, { status: 400 });
  const lang = parseLang(body?.lang);
  if (!lang) return NextResponse.json({ error: "invalid_lang" }, { status: 400 });
  const source = typeof body?.source === "string" ? body.source.trim() : "";
  if (!source || source.length > AUCTION_TEXT_SOURCE_MAX_LEN) return NextResponse.json({ error: "invalid_source" }, { status: 400 });
  const text = typeof body?.text === "string" ? body.text : "";
  const next = editAuctionTextTranslation(await readAuctionTextTranslations(sessionId), lang, source, text);
  if (!(await writeAuctionTextTranslations(sessionId, next))) return NextResponse.json({ error: "save_failed" }, { status: 503 });
  return NextResponse.json({ ok: true, items: next.items });
}
