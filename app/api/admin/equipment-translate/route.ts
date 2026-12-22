/**
 * Dīlera aprīkojuma nosaukumu tulkojums klienta PDF (22.12.2026). Kešs pēc nosaukuma ir kopīgs visiem pasūtījumiem;
 * AI (~0,01 € par pasūtījumu) tikai nosaukumiem, kuru kešā nav. Bez atslēgas vai demo sesijā atdod tikai kešu.
 */
import { NextResponse } from "next/server";

import { assertAiAllowedForSession } from "@/lib/admin-ai-demo-guard";
import { hasAnyAdminAiProviderKey } from "@/lib/admin-ai-dispatch";
import { nextJsonBodyWithAiUsage } from "@/lib/admin-ai-route-response";
import { getAdminSession } from "@/lib/admin-auth";
import { isSafeOrderDraftSessionId } from "@/lib/admin-order-draft-store";
import { getOrCreateEquipmentTranslations } from "@/lib/equipment-translation-store";
import { EQUIPMENT_NAME_MAX_LEN, EQUIPMENT_TRANSLATE_MAX_NAMES } from "@/lib/equipment-translations";

export const maxDuration = 60;
export const runtime = "nodejs";

export async function POST(req: Request) {
  if (!(await getAdminSession())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = (await req.json().catch(() => null)) as { sessionId?: unknown; lang?: unknown; names?: unknown } | null;
  const sessionId = typeof body?.sessionId === "string" ? body.sessionId.trim() : "";
  if (!isSafeOrderDraftSessionId(sessionId)) return NextResponse.json({ error: "missing_session" }, { status: 400 });
  const lang = body?.lang;
  if (lang !== "lv" && lang !== "en" && lang !== "ru" && lang !== "de") return NextResponse.json({ error: "invalid_lang" }, { status: 400 });
  const names = (Array.isArray(body?.names) ? body.names : [])
    .filter((n): n is string => typeof n === "string" && n.trim().length > 0 && n.length <= EQUIPMENT_NAME_MAX_LEN)
    .slice(0, EQUIPMENT_TRANSLATE_MAX_NAMES);
  if (names.length === 0) return NextResponse.json({ ok: true, translations: {}, generated: 0 });

  return nextJsonBodyWithAiUsage(async () => ({
    ok: true,
    ...(await getOrCreateEquipmentTranslations(
      [...new Set(names)],
      lang,
      async () => hasAnyAdminAiProviderKey() && (await assertAiAllowedForSession(sessionId)).ok,
    )),
  }));
}
