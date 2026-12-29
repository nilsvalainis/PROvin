import { NextResponse } from "next/server";
import { requireIrissSectionApi } from "@/lib/staff-auth";
import { loadIrissSludinajumiPageData, splitGoneListingVehicles, splitOutsideListingVehicles } from "@/lib/iriss-sludinajumi-page-data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** Auto, ko lapa nesūta, lai sākotnējā ielāde būtu maza: cilne „Pazuduši”, ar `?part=outside` - ārpus kritērijiem. */
export async function GET(req: Request) {
  const gate = await requireIrissSectionApi("sludinajumi");
  if (!gate.ok) return gate.response;
  const { view, initialOrderOv, matchOrderIds, orders, match, dismissed, markedIds } = await loadIrissSludinajumiPageData();
  const { active, gone } = splitGoneListingVehicles(view?.vehicles ?? [], { orderOv: initialOrderOv, matchOrderIds });
  const vehicles =
    new URL(req.url).searchParams.get("part") === "outside"
      ? splitOutsideListingVehicles(active, orders, { orderOv: initialOrderOv, matchOrderIds, matchEntries: match?.state.entries ?? [], dismissed, markedIds }).outside
      : gone;
  return NextResponse.json({ vehicles }, { headers: { "Cache-Control": "no-store" } });
}
