import { NextResponse } from "next/server";
import { isWaybillOnlyActor, requireIrissSectionApi, waybillOnlyForbidden } from "@/lib/staff-auth";
import { canSeeWaybillOrders, loadIrissPavadzimesActiveCardData, loadIrissPavadzimesPageData } from "@/lib/iriss-pavadzimes-list";
import { logRouteError } from "@/lib/api-route-errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function GET(req: Request) {
  const gate = await requireIrissSectionApi("pavadzimes");
  if (!gate.ok) return gate.response;
  try {
    const active = new URL(req.url).searchParams.get("active") === "1";
    // Partnerim tikai aktīvās pavadzīmes logrīkam - ne pilnais arhīvs, ne Dropbox sinhronizācija.
    if (!active && isWaybillOnlyActor(gate.actor)) return waybillOnlyForbidden();
    const opts = { withOrders: canSeeWaybillOrders(gate.actor) };
    const data = active ? await loadIrissPavadzimesActiveCardData(new Date(), opts) : await loadIrissPavadzimesPageData(new Date(), opts);
    return NextResponse.json(data);
  } catch (e) {
    logRouteError("admin/iriss-pavadzimes", e);

    return NextResponse.json(
      {
        error: "list_failed",
        rows: [],
        pendingParse: 0,
        dropboxConfigured: false,
        dropboxError: e instanceof Error ? e.message : "list_failed",
      },
      { status: 500 },
    );
  }
}
