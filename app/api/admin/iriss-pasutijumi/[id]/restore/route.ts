import { NextResponse } from "next/server";
import { recordAdminRouteStaffAudit } from "@/lib/admin-staff-audit-record";
import { requireIrissSectionApi } from "@/lib/staff-auth";
import { isSafeIrissPasutijumsId, restoreIrissPasutijums } from "@/lib/iriss-pasutijumi-store";

export const runtime = "nodejs";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const gate = await requireIrissSectionApi("pasutijumi");
  if (!gate.ok) return gate.response;
  const { id } = await ctx.params;
  if (!isSafeIrissPasutijumsId(id)) return NextResponse.json({ error: "invalid_id" }, { status: 400 });
  const r = await restoreIrissPasutijums(id);
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.error === "not_found" ? 404 : 500 });
  await recordAdminRouteStaffAudit({
    req,
    logTag: "admin/iriss-pasutijumi/restore",
    action: "iriss_order_restored",
    target: id,
    actor: gate.actor,
  });
  return NextResponse.json({ ok: true, record: r.record });
}
