/** Tikai testa projektā (TESTA_PROJEKTS=1): ieraksta izdomātus sludinājumus un PRO pasūtījumus. Zars tests/* - nekad main. */
import { NextResponse } from "next/server";
import { saveIrissListingsLatestView, type IrissListingsLatestView } from "@/lib/iriss-listings-aggregate-store";
import { createManualOrder } from "@/lib/admin-manual-orders";
import { patchOrderDraft } from "@/lib/admin-order-draft-store";
import { getAdminSession } from "@/lib/admin-auth";

export const runtime = "nodejs";
export async function POST(req: Request) {
  if (process.env.TESTA_PROJEKTS !== "1") return NextResponse.json({ error: "not_found" }, { status: 404 });
  if (!(await getAdminSession())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const b = (await req.json()) as { listings?: IrissListingsLatestView; order?: { amountTotal: number; patch: unknown } };
  if (b.listings) return NextResponse.json(await saveIrissListingsLatestView(b.listings));
  if (b.order) {
    const c = await createManualOrder({ amountTotal: b.order.amountTotal });
    if (!c.ok) return NextResponse.json(c, { status: 500 });
    const p = await patchOrderDraft(c.record.id, b.order.patch as Parameters<typeof patchOrderDraft>[1], { force: true });
    return NextResponse.json({ id: c.record.id, ok: p.ok, error: p.ok ? undefined : p.error });
  }
  return NextResponse.json({ error: "empty" }, { status: 400 });
}
