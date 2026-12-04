import { NextResponse } from "next/server";
import { cronSecretGate } from "@/lib/cron-bearer";
import { purgeExpiredMarketplaceListings } from "@/lib/marketplace/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Tikai TTL tīrīšana. Jaunu maksas ielādi nekad nesāc. */
export async function GET(req: Request) {
  const gate = cronSecretGate(req.headers.get("authorization"), [
    process.env.ADMIN_IRISS_LISTINGS_CRON_SECRET,
    process.env.CRON_SECRET,
  ]);
  if (!gate.ok) return NextResponse.json({ error: gate.error }, { status: gate.status });
  try {
    const out = await purgeExpiredMarketplaceListings();
    return NextResponse.json({ ok: true, removed: out.removed });
  } catch (e) {
    console.error("[cron/iriss-marketplace-ttl] failed", e);
    return NextResponse.json({ error: "purge_failed" }, { status: 500 });
  }
}