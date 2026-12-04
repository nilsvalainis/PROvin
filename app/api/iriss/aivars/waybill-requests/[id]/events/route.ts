import { NextResponse, after } from "next/server";
import { irissAivarsApiTokenConfigured, verifyIrissAivarsApiToken } from "@/lib/iriss-aivars-api-token";
import { toAivarsCreateWaybillAction } from "@/lib/iriss-waybill-create";
import { isWaybillRequestEventKind, isWaybillWorkerStage } from "@/lib/iriss-waybill-requests";
import { appendWaybillRequestEvent } from "@/lib/iriss-waybill-requests-store";
import { recordActorStaffAudit } from "@/lib/admin-staff-audit-record";
import { IRISS_RELAY_STAFF_ACTOR } from "@/lib/iriss-relay-staff-audit";
import { ensureWaybillRequestInDropbox } from "@/lib/iriss-waybill-dropbox";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: Request, ctx: Ctx) {
  if (!irissAivarsApiTokenConfigured()) {
    return NextResponse.json({ error: "not_configured" }, { status: 503 });
  }
  if (!verifyIrissAivarsApiToken(req.headers.get("authorization"))) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const { id } = await ctx.params;
  let body: {
    kind?: unknown;
    text?: unknown;
    waybillNo?: unknown;
    pdfUrl?: unknown;
    errorReason?: unknown;
    by?: unknown;
    stage?: unknown;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "invalid_json", hint: "Body: JSON { kind, text? }" }, { status: 400 });
  }
  if (body.kind !== "in_progress" && body.kind !== "issued" && body.kind !== "error" && body.kind !== "message") {
    // 07.11 (B762): Aivars saņēma tukšu 400 un minēja tālāk. Tagad atbilde pasaka, kas der.
    return NextResponse.json(
      {
        error: "invalid_kind",
        allowed: ["in_progress", "issued", "error", "message"],
        hint: "Pabeigt darbu: POST /:id/result { ok, waybillNo }. Statuss: GET /:id.",
      },
      { status: 400 },
    );
  }
  if (!isWaybillRequestEventKind(body.kind)) {
    return NextResponse.json({ error: "invalid_kind" }, { status: 400 });
  }
  const request = await appendWaybillRequestEvent({
    id,
    kind: body.kind,
    text: typeof body.text === "string" ? body.text : "",
    waybillNo: typeof body.waybillNo === "string" ? body.waybillNo : "",
    pdfUrl: typeof body.pdfUrl === "string" ? body.pdfUrl : "",
    errorReason: typeof body.errorReason === "string" ? body.errorReason : "",
    by: body.by === "auto" ? "auto" : "aivars",
    // Automātikas solis (VPN, forma, Saglabāt, PDF): UI rāda tikai šos reālos soļus.
    stage: isWaybillWorkerStage(body.stage) ? body.stage : undefined,
  });
  if (!request) return NextResponse.json({ error: "not_found" }, { status: 404 });
  await recordActorStaffAudit({
    req,
    userId: IRISS_RELAY_STAFF_ACTOR.aivars,
    logTag: "iriss/aivars/waybill-requests/events",
    action: "waybill_event",
    target: id,
    meta: {
      kind: body.kind,
      status: request.status,
      by: body.by === "auto" ? "auto" : "aivars",
    },
  });
  // Izdota (arī Aivara ar roku): PDF -> Dropbox /Pavadzīmes_IRISS; kļūdu cron mēģina vēlreiz.
  if (request.status === "issued" && !request.dropboxPath) after(() => ensureWaybillRequestInDropbox(request.id));
  return NextResponse.json(
    { ok: true, request: toAivarsCreateWaybillAction(request), status: request.status },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
