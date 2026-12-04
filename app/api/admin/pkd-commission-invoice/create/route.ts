import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { createNextPkdCommissionInvoiceDraft } from "@/lib/pkd-commission-invoice-store";
import { logSafeError } from "@/lib/log-redact";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST() {
  const ok = await getAdminSession();
  if (!ok) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  try {
    const created = await createNextPkdCommissionInvoiceDraft();
    return NextResponse.json({ id: created.id }, { status: 201 });
  } catch (e) {
    console.error("[api/admin/pkd-commission-invoice/create]", logSafeError(e));
    const detail = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ error: "create_failed", detail }, { status: 500 });
  }
}
