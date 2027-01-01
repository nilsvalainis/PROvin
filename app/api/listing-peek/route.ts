import { sendAdminPush } from "@/lib/admin-push";
import { adminPushQuickEvalMessage } from "@/lib/admin-push-shared";
import { NextResponse, after } from "next/server";
import { getClientIpFromRequest } from "@/lib/client-ip";
import { isSmtpConfigured, sendListingPeekLeadEmail } from "@/lib/email/send-transactional";
import { canonicalizeListingUrl, getVinOrPlateErrorKind, isPlausibleListingUrl, isValidOrderEmail, isValidOrderPhone, normalizeVin } from "@/lib/order-field-validation";
import { heardAboutDisplayLabel, isHeardAboutValue } from "@/lib/stripe-session";
import { getAdminOrderNotifyEmail } from "@/lib/notify";
import { checkRateLimit } from "@/lib/rate-limit";
import { createListingPeek, getListingPeekQueueSnapshot, isListingPeekRateLimitExempt } from "@/lib/listing-peek-store";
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

/** E-pasts Nilam. `id: null` = pieteikumu neizdevās saglabāt, e-pasts ir vienīgā kopija. */
async function notifyLead(lead: {
  id: string | null;
  email: string;
  phone: string;
  listingUrl: string;
  vin?: string;
  heardAbout?: string;
}): Promise<void> {
  const adminTo = getAdminOrderNotifyEmail();
  if (!adminTo || !isSmtpConfigured()) {
    console.warn(
      lead.id
        ? "[listing-peek] SMTP / admin e-pasts nav konfigurēts — pieprasījums saglabāts bez paziņojuma."
        : "[listing-peek] SMTP / admin e-pasts nav konfigurēts, un pieprasījums NAV saglabāts.",
    );
    return;
  }
  try {
    await sendListingPeekLeadEmail({
      adminTo,
      email: lead.email,
      phone: lead.phone,
      listingUrl: lead.listingUrl,
      vin: lead.vin,
      heardAbout: heardAboutDisplayLabel(lead.heardAbout, "lv"),
      id: lead.id,
    });
  } catch (e) {
    console.error("[listing-peek] notify email failed:", e);
  }
}

/**
 * Vai šobrīd ir rinda. Sākumlapa ir statiska, tāpēc forma to pajautā, kad klients to atver. Skaitļus neatklāj;
 * ja krātuve neatbild, forma strādā bez brīdinājuma.
 */
export async function GET() {
  try {
    const { busy } = await getListingPeekQueueSnapshot();
    return NextResponse.json({ queue: busy }, { headers: { "Cache-Control": "public, max-age=0, s-maxage=60" } });
  } catch (err) {
    console.error("[listing-peek] queue read failed:", err instanceof Error ? err.message : err);
    return NextResponse.json({ queue: false }, { headers: { "Cache-Control": "no-store" } });
  }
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
  }

  let created: Awaited<ReturnType<typeof createListingPeek>>;
  try {
    created = await createListingPeek({ email, phone, listingUrl, vin, heardAbout });
  } catch (err) {
    // Krātuve neatbild: klients redz kļūdu (ievadītais formā paliek), bet pieteikums aiziet Nilam e-pastā.
    console.error("[listing-peek] store failed:", err instanceof Error ? err.message : err);
    await notifyLead({ id: null, email, phone, listingUrl, vin, heardAbout });
    return NextResponse.json({ error: "store_failed" }, { status: 503 });
  }
  if (!created.ok) {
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

  await notifyLead(created.entry);
  await sendAdminPush(adminPushQuickEvalMessage({ id: created.entry.id, vin: created.entry.vin ?? null })).catch(
    (err) => console.error("[listing-peek] push failed:", err),
  );

  return NextResponse.json({ ok: true, id: created.entry.id, queue: created.queue });
}
