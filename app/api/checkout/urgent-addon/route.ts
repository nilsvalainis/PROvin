import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { routing } from "@/i18n/routing";
import { getClientIpFromRequest } from "@/lib/client-ip";
import { checkRateLimit } from "@/lib/rate-limit";
import { readThanksSessionIdFromToken, THANKS_SESSION_COOKIE_NAME } from "@/lib/thanks-session";
import { createUrgentAddonCheckout } from "@/lib/urgent-addon-service";
import { getUrgentCopy, urgentWhen } from "@/lib/urgent-order-copy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * «Pasūtīt steidzami» pateicības lapā. Pasūtījumu nosaka tikai parakstītā pateicības lapas sīkdatne -
 * no pieprasījuma ņem vienīgi valodu un klientam rādīto termiņu.
 */
export async function POST(req: Request) {
  const rl = await checkRateLimit(`checkout-urgent-addon:${getClientIpFromRequest(req)}`, 15, 10 * 60 * 1000);
  const body = (await req.json().catch(() => null)) as { locale?: unknown; urgentDeadline?: unknown } | null;
  const locale = routing.locales.find((l) => l === body?.locale) ?? routing.defaultLocale;
  const copy = getUrgentCopy(locale);
  if (!rl.ok) {
    return NextResponse.json(
      { error: copy.addon.error, code: "rate_limited" },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } },
    );
  }
  const parentSessionId = await readThanksSessionIdFromToken((await cookies()).get(THANKS_SESSION_COOKIE_NAME)?.value);
  if (!parentSessionId) return NextResponse.json({ error: copy.addon.error, code: "no_order" }, { status: 401 });
  try {
    const nowMs = Date.now();
    const r = await createUrgentAddonCheckout({ parentSessionId, shownDeadlineIso: body?.urgentDeadline, locale, nowMs });
    if (r.ok) return NextResponse.json({ url: r.url });
    const error = r.reason === "changed" ? copy.changed(urgentWhen(r.quote.deadlineIso, nowMs, locale)) : copy.unavailable;
    return NextResponse.json({ error, code: r.reason }, { status: 409 });
  } catch (e) {
    console.error("[api/checkout/urgent-addon] failed", e instanceof Error ? e.message.slice(0, 200) : e);
    return NextResponse.json({ error: copy.addon.error, code: "failed" }, { status: 502 });
  }
}
