import { NextResponse } from "next/server";
import { irissAivarsApiTokenConfigured, verifyIrissAivarsApiToken } from "@/lib/iriss-aivars-api-token";
import { dutyAct, dutyPdf, dutyRequestDetail, dutySearch, dutySnapshot, parseDutyReports, runDutyNotify, sendDutyDigest } from "@/lib/iriss-waybill-duty-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

function gate(req: Request): NextResponse | null {
  if (!irissAivarsApiTokenConfigured()) return json({ error: "not_configured" }, 503);
  return verifyIrissAivarsApiToken(req.headers.get("authorization")) ? null : json({ error: "unauthorized" }, 401);
}

/** Hetzner dežūra (scripts/iriss-ttr/dezura*.mjs): bez parametriem - pārskats; ?id= viens pieprasījums; ?model= / ?address= / ?office= katalogs. */
export async function GET(req: Request) {
  const denied = gate(req);
  if (denied) return denied;
  const q = new URL(req.url).searchParams;
  const get = (k: string) => q.get(k) ?? undefined;
  if (q.has("id")) {
    const detail = await dutyRequestDetail(q.get("id") ?? "");
    return detail ? json({ ok: true, request: detail }) : json({ error: "not_found" }, 404);
  }
  if (q.has("model") || q.has("address") || q.has("office")) return json(await dutySearch({ model: get("model"), address: get("address"), office: get("office") }));
  return json(await dutySnapshot());
}

/** { id, expected, act } - darbība ar pieprasījumu; { pdf } - PDF papildināšana; { problems } - viss problēmu saraksts; { digest } - rīta ziņa. */
export async function POST(req: Request) {
  const denied = gate(req);
  if (denied) return denied;
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== "object") return json({ error: "invalid_json" }, 400);
  if (body.problems !== undefined) {
    const reports = parseDutyReports(body.problems);
    return reports ? json({ ok: true, ...(await runDutyNotify(reports)) }) : json({ error: "invalid_problems" }, 400);
  }
  if (body.digest && typeof body.digest === "object") {
    const n = (k: string) => Math.max(0, Math.min(999, Math.trunc(Number((body.digest as Record<string, unknown>)[k]) || 0)));
    return json({ ok: true, ...(await sendDutyDigest({ fixed: { retried: n("retried"), chosen: n("chosen"), restarted: n("restarted"), verified: n("verified"), pdf: n("pdf") } })) });
  }
  const id = typeof body.id === "string" ? body.id : "";
  if (body.pdf && typeof body.pdf === "object") {
    const p = body.pdf as { waybillNo?: unknown; base64?: unknown };
    const res = await dutyPdf(id, typeof p.waybillNo === "string" ? p.waybillNo : "", typeof p.base64 === "string" ? p.base64 : "");
    return json(res, res.ok ? 200 : 409);
  }
  const res = await dutyAct(id, body.act, typeof body.expected === "string" ? body.expected : "");
  return json(res, res.ok ? 200 : 409);
}
