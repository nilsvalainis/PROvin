/**
 * ASV vēsture — VIN Audit ielāde caur One Auto API (admin).
 * Servera env: `ONEAUTO_API_KEY`, opcionāli `ONEAUTO_ASV_VHR_PATH` / `ONEAUTO_ASV_VHR_LITE_PATH`.
 */
import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { parseAsvProductIds } from "@/lib/asv-catalog";
import { normalizeAsvBlock } from "@/lib/asv-report";
import { getOneautoApiConfig } from "@/lib/oneauto-api";
import { runAsvManualIngest } from "@/lib/asv-manual-ingest";
import { isValidVin, normalizeVin } from "@/lib/order-field-validation";
import { isSafeOrderDraftSessionId } from "@/lib/admin-order-draft-store";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 120;

export async function POST(req: Request) {
  if (!(await getAdminSession())) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (!getOneautoApiConfig()) {
    return NextResponse.json({ error: "missing_oneauto_credentials" }, { status: 503 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  const o = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const vin = normalizeVin(String(o.vin ?? ""));
  if (!isValidVin(vin)) {
    return NextResponse.json({ error: "invalid_vin" }, { status: 400 });
  }
  const products = parseAsvProductIds(o.products);
  if (products.length === 0) {
    return NextResponse.json({ error: "no_products_selected" }, { status: 400 });
  }
  const sessionRaw = typeof o.sessionId === "string" ? o.sessionId.trim() : "";
  const sessionId = sessionRaw && isSafeOrderDraftSessionId(sessionRaw) ? sessionRaw : undefined;
  const reportId = typeof o.reportId === "string" ? o.reportId.trim().slice(0, 80) : "";
  const prev = normalizeAsvBlock(o.block);
  const out = await runAsvManualIngest({ vin, products, sessionId, reportId, prev });
  return NextResponse.json(out.body, { status: out.status });
}
