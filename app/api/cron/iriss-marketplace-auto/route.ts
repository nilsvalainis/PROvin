import { NextResponse } from "next/server";
import { runMarketplaceAutoLoadNow } from "@/lib/marketplace/auto-load";
import { primeListingSearchCostsFromStore } from "@/lib/iriss-listings-search-costs-store";
import { irissListingsCronGate } from "@/lib/iriss-listings-cron-gate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Tirgus auto ielāde. Izsoļu sync nesauc. Bez APIFY_TOKEN / actor ID: skip, bez kļūdas. */
export async function GET(req: Request) {
  const gate = irissListingsCronGate(req.headers.get("authorization"));
  if (!gate.ok) return NextResponse.json({ error: gate.error }, { status: gate.status });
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
