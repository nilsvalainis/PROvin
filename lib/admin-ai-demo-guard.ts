import "server-only";

import { aiAllowsOrder } from "@/lib/admin-ai-access";
import { getCheckoutSessionDetail } from "@/lib/admin-orders";
import { getStripeCheckoutSessionMeta } from "@/lib/admin-stripe-cache";
import { getListingPeekById } from "@/lib/listing-peek-store";

export type AiDemoGuardResult =
  | { ok: true }
  | { ok: false; error: string; status: number; detail?: string };

/** AI admin automatizācija — pēc noklusējuma visiem pasūtījumiem (skat. AI_DEMO_ONLY). */
export async function assertAiAllowedForSession(sessionId: string): Promise<AiDemoGuardResult> {
  const id = sessionId.trim();
  if (!id) {
    return { ok: false, error: "missing_session_id", status: 400, detail: "Trūkst sessionId pieprasījumā" };
  }

  const orderMeta = await getStripeCheckoutSessionMeta(id, () => getCheckoutSessionDetail(id));
  if (!orderMeta) {
    return {
      ok: false,
      error: "not_found",
      status: 404,
      detail:
        "Pasūtījums nav atrasts Stripe — pārbaudi sessionId, STRIPE_SECRET_KEY (Vercel) un vai maksājums ir apmaksāts",
    };
  }
  if (!aiAllowsOrder(Boolean(orderMeta.isDemo))) {
    return { ok: false, error: "ai_demo_only", status: 403 };
  }
  return { ok: true };
}

/** ✨ maršruti ar Stripe pasūtījumu vai ātro vērtēšanu (`peekId`). Izmanto `assertAiAllowedForSession`, kad ir `sessionId`. */
export async function assertAiAllowedForListingPeekAi(opts: {
  sessionId?: string;
  peekId?: string;
}): Promise<AiDemoGuardResult> {
  const sessionId = opts.sessionId?.trim() ?? "";
  if (sessionId) return assertAiAllowedForSession(sessionId);
  const peekId = opts.peekId?.trim() ?? "";
  if (!peekId) {
    return {
      ok: false,
      error: "missing_session_id",
      status: 400,
      detail: "Trūkst sessionId (pasūtījums) vai peekId (ātrā vērtēšana)",
    };
  }
  const peek = await getListingPeekById(peekId).catch(() => null);
  if (!peek) {
    return {
      ok: false,
      error: "not_found",
      status: 404,
      detail: "Ātrā vērtēšana nav atrasta",
    };
  }
  return { ok: true };
}
