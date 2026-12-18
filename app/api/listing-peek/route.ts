import { sendAdminPush } from "@/lib/admin-push";
import { adminPushQuickEvalMessage } from "@/lib/admin-push-shared";
import { NextResponse, after } from "next/server";
import { getClientIpFromRequest } from "@/lib/client-ip";
import { isSmtpConfigured, sendListingPeekLeadEmail } from "@/lib/email/send-transactional";
import { canonicalizeListingUrl, getVinOrPlateErrorKind, isPlausibleListingUrl, isValidOrderEmail, isValidOrderPhone, normalizeVin } from "@/lib/order-field-validation";
import { heardAboutDisplayLabel, isHeardAboutValue } from "@/lib/stripe-session";
import { getAdminOrderNotifyEmail } from "@/lib/notify";
import { checkRateLimit } from "@/lib/rate-limit";
import { createListingPeek, isListingPeekRateLimitExempt } from "@/lib/listing-peek-store";
import { getAdminSession } from "@/lib/admin-auth";
import { runQuickEvalAuto } from "@/lib/quick-eval-auto";

export const runtime = "nodejs";
/**
 * Automātika fonā pēc atbildes klientam: numurs -> VIN, bezmaksas avoti, VIN SCAN (kešs 24 h), izsoles,
 * priekšskatījumi, e.csdd / LTAB (tikai ar aktīvu Smart-ID), pretrunas un «Ieteicams piedāvāt». Nekādu pirkumu.
 */
export const maxDuration = 300;

const BURST_WINDOW_MS = 15 * 60 * 1000;
const BURST_MAX = 5;
const DAY_WINDOW_MS = 24 * 60 * 60 * 1000;
const DAY_MAX = 3;

function clip(s: string, max: number): string {
  return s.trim().slice(0, max);
}

function rateLimitedJson(retryAfterSec: number, error: string) {
  return NextResponse.json(
    { error, retryAfterSec },
    { status: 429, headers: { "Retry-After": String(retryAfterSec) } },
  );
}

export async function POST(req: Request) {
  const ip = getClientIpFromRequest(req);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  const o = body as Record<string, unknown>;
  const email = typeof o.email === "string" ? clip(o.email, 200) : "";
  const phone = typeof o.phone === "string" ? clip(o.phone, 40) : "";
  const listingUrl =
    typeof o.listingUrl === "string" ? canonicalizeListingUrl(clip(o.listingUrl, 2000)) : "";
  const vin = typeof o.vin === "string" ? normalizeVin(o.vin) : "";
  const heardAbout = typeof o.heardAbout === "string" ? clip(o.heardAbout, 40) : "";

  if (!email || !isValidOrderEmail(email)) {
    return NextResponse.json({ error: "invalid_email" }, { status: 400 });
  }
  if (!phone || !isValidOrderPhone(phone)) {
    return NextResponse.json({ error: "invalid_phone" }, { status: 400 });
  }
  if (!listingUrl || !isPlausibleListingUrl(listingUrl)) {
    return NextResponse.json({ error: "invalid_listing" }, { status: 400 });
  }
  const vinKind = getVinOrPlateErrorKind(vin);
  if (vinKind) {
    return NextResponse.json({ error: vinKind === "vinLength" ? "vin_length" : "invalid_vin" }, { status: 400 });
  }
  if (!isHeardAboutValue(heardAbout)) {
    return NextResponse.json({ error: "invalid_heard" }, { status: 400 });
  }

  // Izņēmuma kontakti ir publiskā repo: bez admin sesijas tie limitu neapiet.
  const exempt = isListingPeekRateLimitExempt(email, phone) && (await getAdminSession());
  if (!exempt) {
    const burst = await checkRateLimit(`listing-peek-burst:${ip}`, BURST_MAX, BURST_WINDOW_MS);
    if (!burst.ok) {
      return rateLimitedJson(burst.retryAfterSec, "rate_limited");
    }

    const day = await checkRateLimit(`listing-peek-day:${ip}`, DAY_MAX, DAY_WINDOW_MS);
    if (!day.ok) {
      return rateLimitedJson(day.retryAfterSec, "ip_rate_limited");
    }

    const emailKey = email.trim().toLowerCase().slice(0, 200);
    if (emailKey) {
      const emailDay = await checkRateLimit(`listing-peek-email-day:${emailKey}`, DAY_MAX, DAY_WINDOW_MS);
      if (!emailDay.ok) {
        return rateLimitedJson(emailDay.retryAfterSec, "contact_rate_limited");
      }
    }
  }

  const created = await createListingPeek({ email, phone, listingUrl, vin, heardAbout });
  if (!created.ok) {
    if (created.reason === "queue_paused") {
      return NextResponse.json(
        { error: "queue_paused", retryAfterSec: created.retryAfterSec },
        { status: 503, headers: { "Retry-After": String(created.retryAfterSec) } },
      );
    }
    return rateLimitedJson(created.retryAfterSec, "contact_rate_limited");
  }

  const peekId = created.entry.id;
  after(async () => {
    try {
      const r = await runQuickEvalAuto(peekId);
      console.info("[listing-peek] auto", { peekId, ...r });
    } catch (err) {
      console.error("[listing-peek] auto failed:", err);
    }
  });

  await sendAdminPush(adminPushQuickEvalMessage({ id: created.entry.id, vin: created.entry.vin ?? null }));

  const adminTo = getAdminOrderNotifyEmail();
  if (adminTo && isSmtpConfigured()) {
    try {
      await sendListingPeekLeadEmail({
        adminTo,
        email: created.entry.email,
        phone: created.entry.phone,
        listingUrl: created.entry.listingUrl,
        vin: created.entry.vin,
        heardAbout: heardAboutDisplayLabel(created.entry.heardAbout, "lv"),
        id: created.entry.id,
      });
    } catch (e) {
      console.error("[listing-peek] notify email failed:", e);
    }
  } else {
    console.warn(
      "[listing-peek] SMTP / admin e-pasts nav konfigurēts — pieprasījums saglabāts bez paziņojuma.",
    );
  }

  return NextResponse.json({ ok: true, id: created.entry.id });
}
