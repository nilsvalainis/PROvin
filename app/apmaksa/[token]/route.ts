import { NextResponse } from "next/server";
import { unpaidMatchesPaidIdentity } from "@/lib/admin-unpaid-orders-core";
import { paidIdentitiesForUnpaidFilter } from "@/lib/admin-unpaid-orders";
import { findUnpaidReminderRecord, listUnpaidReminderRecords } from "@/lib/admin-unpaid-reminder-store";
import { isSafeUnpaidPaymentToken, unpaidPaymentLinkMessages, unpaidReminderOrderUrl } from "@/lib/admin-unpaid-payment-link";
import { hashClientLinkToken } from "@/lib/client-link-crypto";
import { clientLinkCopy } from "@/lib/client-link-i18n";
import { clientStaticPageResponse } from "@/lib/client-static-page";
import { checkRateLimit } from "@/lib/rate-limit";
import { getClientIpFromRequest } from "@/lib/client-ip";
import { getPublicSiteOrigin } from "@/lib/site-url";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ token: string }> };

/** Kļūdas lapa klienta valodā provin.lv dizainā. */
function page(status: number, title: string, lang?: string | null, withHelp = true): NextResponse {
  return clientStaticPageResponse(status, { lang, title, body: withHelp ? clientLinkCopy(lang).invalidBody : undefined });
}

export async function GET(req: Request, ctx: Ctx) {
  const ip = getClientIpFromRequest(req);
  const rl = await checkRateLimit(`apmaksa:${ip}`, 40, 10 * 60 * 1000);
  if (!rl.ok) {
    return page(429, unpaidPaymentLinkMessages("lv").rateLimited, "lv", false);
  }
  const { token: raw } = await ctx.params;
  const token = (raw ?? "").trim();
  if (!isSafeUnpaidPaymentToken(token)) {
    return page(404, clientLinkCopy("lv").invalidTitle, "lv");
  }
  const hash = hashClientLinkToken(token);
  const records = await listUnpaidReminderRecords();
  const rec = findUnpaidReminderRecord(records, { tokenHash: hash });
  if (!rec || rec.hidden) {
    return page(404, clientLinkCopy("lv").invalidTitle, "lv");
  }
  const msg = unpaidPaymentLinkMessages(rec.lang);
  if (rec.expiresAt && Date.parse(rec.expiresAt) < Date.now()) {
    return page(410, msg.expired, rec.lang);
  }

  const paid = await paidIdentitiesForUnpaidFilter().catch(() => []);
  if (
    unpaidMatchesPaidIdentity(
      {
        id: rec.sessionId,
        created: 0,
        status: "expired",
        paymentStatus: "unpaid",
        customerEmail: rec.email || null,
        vin: rec.vin || null,
        amountTotal: null,
        currency: null,
      },
      paid,
    )
  ) {
    return page(410, msg.paid, rec.lang, false);
  }

  const orderUrl = unpaidReminderOrderUrl(rec.vin, getPublicSiteOrigin(), rec.lang);
  return NextResponse.redirect(orderUrl, { status: 302 });
}
