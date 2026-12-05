import { NextResponse } from "next/server";

import { cronScheduledGate } from "@/lib/cron-bearer";
import { respondCronScheduledGate } from "@/lib/cron-route-guard";
import { purgeExpiredMarketplaceListings } from "@/lib/marketplace/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Tikai TTL tīrīšana. Jaunu maksas ielādi nekad nesāk. */
export async function GET(req: Request) {
  const gate = cronScheduledGate(req.headers.get("authorization"), [
    process.env.ADMIN_IRISS_LISTINGS_CRON_SECRET,
    process.env.CRON_SECRET,
  ]);
  const blocked = respondCronScheduledGate(gate);
  if (blocked) return blocked;
  const out = await purgeExpiredMarketplaceListings();
  return NextResponse.json({ ok: true, removed: out.removed });
}