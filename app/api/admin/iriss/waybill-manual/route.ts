import { NextResponse } from "next/server";
import { addManualWaybill } from "@/lib/iriss-pavadzimes-store";
import { parseManualWaybill } from "@/lib/iriss-waybill-manual";
import { sameWaybill } from "@/lib/iriss-waybill-plates";
import { readWaybillRequestsDoc } from "@/lib/iriss-waybill-requests-store";
import { isWaybillOnlyActor, requireIrissSectionApi, waybillOnlyForbidden } from "@/lib/staff-auth";
import { appendStaffAudit } from "@/lib/staff-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { headers: { "Cache-Control": "private, no-store" } };

/** Ar roku CSDD izrakstīta pavadzīme bez PDF: { plate, number, brandModel, validUntil (ISO) }. Tiesības kā PDF augšupielādei. */
export async function POST(req: Request) {
  const gate = await requireIrissSectionApi("pavadzimes");
  if (!gate.ok) return gate.response;
  if (isWaybillOnlyActor(gate.actor)) return waybillOnlyForbidden();
  const parsed = parseManualWaybill(await req.json().catch(() => null), Date.now());
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400, ...NO_STORE });
  const v = parsed.value;
  const duplicate = () => NextResponse.json({ error: `Pavadzīme ${v.number} (${v.plate}) sistēmā jau ir.`, duplicate: true }, { status: 409, ...NO_STORE });
  try {
    // Portālā izdota, bet PDF vēl nav indeksā.
    const { requests } = await readWaybillRequestsDoc();
    if (requests.some((r) => r.status === "issued" && r.kind !== "stop" && sameWaybill({ plate: r.vehicle.plate, number: r.waybillNo }, v))) return duplicate();
    const rec = await addManualWaybill(v);
    if (!rec) return duplicate();
    const userId = gate.actor.kind === "admin" ? "env-admin" : gate.actor.user.id;
    await appendStaffAudit({ userId, action: "waybill_manual_added", target: rec.id, meta: { waybillNo: v.number, plate: v.plate, brandModel: v.brandModel, validUntil: v.validUntil } }).catch((err) =>
      console.error("[iriss-waybill] audit_failed", err instanceof Error ? err.message : err),
    );
    return NextResponse.json({ ok: true, waybill: { id: rec.id, ...v, manual: true } }, { status: 201, ...NO_STORE });
  } catch (err) {
    console.error("[iriss-waybill] manual_failed", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Neizdevās pievienot." }, { status: 500, ...NO_STORE });
  }
}
