/**
 * OneAutoAPI avota ielāde (admin).
 * Servera env: `ONEAUTO_API_KEY` (obligāts), `ONEAUTO_API_BASE_URL`
 * (noklusējums `https://api.oneautoapi.com`). Atslēga paliek tikai serverī.
 */
import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { getOneautoApiConfig } from "@/lib/oneauto-api";
import { runOneautoManualIngest } from "@/lib/oneauto-manual-ingest";
import { parseOneautoProductIds } from "@/lib/oneauto-catalog";
import { isValidVin, normalizeVin } from "@/lib/order-field-validation";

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
  const products = parseOneautoProductIds(o.products);
  if (products.length === 0) {
    return NextResponse.json({ error: "no_products_selected" }, { status: 400 });
  }

  // Nila lēmums 20.11: manuālā poga vienmēr ielasa uzreiz no OneAuto (atkārtota tā paša VIN
  // OE vēsture netiek iekasēta). Pirkums tiek saglabāts serverī uzreiz un sapludināts ar
  // automātikas rezultātiem (ne pārrakstīts). Kodols kopīgs ar fona darbu `oneauto_ingest`.
  const sessionId = typeof o.sessionId === "string" ? o.sessionId.trim() : "";
  const out = await runOneautoManualIngest({ vin, products, sessionId });
  return NextResponse.json(out.body, { status: out.status });
}
