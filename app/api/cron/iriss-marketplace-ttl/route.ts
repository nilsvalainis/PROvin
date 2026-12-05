import { NextResponse } from "next/server";
import { isIrissMarketplaceTtlCronAuthorized } from "@/lib/iriss-listings-cron-auth";
import { purgeExpiredMarketplaceListings } from "@/lib/marketplace/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Tikai TTL tīrīšana. Jaunu maksas ielādi nekad nesāk. */
export async function GET(req: Request) {
  if (!isIrissMarketplaceTtlCronAuthorized(req.headers.get("authorization"))) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const out = await purgeExpiredMarketplaceListings();
  return NextResponse.json({ ok: true, removed: out.removed });
}
