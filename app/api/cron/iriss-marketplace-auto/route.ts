import { NextResponse } from "next/server";

import { cronScheduledGate } from "@/lib/cron-bearer";
import { respondCronScheduledGate } from "@/lib/cron-route-guard";
import { runMarketplaceAutoLoadNow } from "@/lib/marketplace/auto-load";
import { primeListingSearchCostsFromStore } from "@/lib/iriss-listings-search-costs-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Tirgus auto ielāde. Izsoļu sync nesauc. Bez APIFY_TOKEN / actor ID: skip, bez kļūdas. */
export async function GET(req: Request) {
  const gate = cronScheduledGate(req.headers.get("authorization"), [
    process.env.ADMIN_IRISS_LISTINGS_CRON_SECRET,
    process.env.CRON_SECRET,
  ]);
  const blocked = respondCronScheduledGate(gate);
  if (blocked) return blocked;
  try {
    await primeListingSearchCostsFromStore();
    const out = await runMarketplaceAutoLoadNow();
    return NextResponse.json(out);
  } catch (e) {
    console.error("[cron/iriss-marketplace-auto] failed", e);
    return NextResponse.json(
      { ok: false, error: "auto_load_failed", detail: e instanceof Error ? e.message : "error" },
      { status: 500 },
    );
  }
}