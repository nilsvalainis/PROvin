import { NextResponse } from "next/server";
import { irissListingsCronGate } from "@/lib/iriss-listings-cron-gate";
import { purgeExpiredMarketplaceListings } from "@/lib/marketplace/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Tikai TTL tīrīšana. Jaunu maksas ielādi nekad nesāk. */
export async function GET(req: Request) {
  const gate = irissListingsCronGate(req.headers.get("authorization"));
  if (!gate.ok) return NextResponse.json({ error: gate.error }, { status: gate.status });
  const out = await purgeExpiredMarketplaceListings();
  return NextResponse.json({ ok: true, removed: out.removed });
}
