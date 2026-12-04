import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { isSafeOrderDraftSessionId } from "@/lib/admin-order-draft-store";
import { getCheckoutSessionDetail } from "@/lib/admin-orders";
import { recordOrderWorkspaceStaffAudit } from "@/lib/admin-order-workspace-staff-audit";
import { resolveOrderVinFromPlate } from "@/lib/order-plate-vin-resolve";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** CSDD atkārtojumi (VPN pārslēgšanās) + bezmaksas avoti pēc atrastā VIN. */
export const maxDuration = 300;

export async function POST(req: Request) {
  if (!(await getAdminSession())) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  const sessionId =
    typeof body === "object" &&
    body !== null &&
    "sessionId" in body &&
    typeof (body as { sessionId: unknown }).sessionId === "string"
      ? (body as { sessionId: string }).sessionId.trim()
      : "";
  if (!sessionId || !isSafeOrderDraftSessionId(sessionId)) {
    return NextResponse.json({ error: "invalid_session" }, { status: 400 });
  }

  const order = await getCheckoutSessionDetail(sessionId);
  if (!order) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const result = await resolveOrderVinFromPlate(sessionId, {
    stripeVin: order.vin,
    listingUrl: order.listingUrl,
    force: true,
    runDownstream: true,
  });

  await recordOrderWorkspaceStaffAudit({
    req,
    logTag: "admin/order-plate-vin-resolve",
    sessionId,
    op: "plate_vin_resolve",
    meta: {
      ok: Boolean(result.effectiveVin),
      reason: result.reason ?? "",
      inProgress: result.reason === "in_progress",
    },
  });

  return NextResponse.json(result);
}
