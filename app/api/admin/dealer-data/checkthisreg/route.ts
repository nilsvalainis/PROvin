import { NextResponse } from "next/server";

import { adminApiOriginAllowed } from "@/lib/admin-api-gate";
import { getAdminSession } from "@/lib/admin-auth";
import { isSafeOrderDraftSessionId } from "@/lib/admin-order-draft-store";
import { ctrChipLabel } from "@/lib/checkthisreg-ingest-logic";
import { readCtrOrderRecord } from "@/lib/checkthisreg-ingest";
import { ctrTaskMarkFromAction } from "@/lib/checkthisreg-task";
import { loadCtrTaskView, readCtrTaskMark, writeCtrTaskMark } from "@/lib/checkthisreg-task-store";
import { recordDealerDataStaffAudit } from "@/lib/admin-dealer-data-staff-audit";
import { readDealerDataJob } from "@/lib/dealer-data-job-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function taskPayload(sessionId: string) {
  const job = await readDealerDataJob(sessionId).catch(() => null);
  return loadCtrTaskView(sessionId, job);
}

/**
 * Dīlera bloka čips: «CheckThisReg: dati ievadīti DD.MM» / «nav datu» / «jāapstrādā ar roku» + admina atzīme (`mark`).
 * `?task=1` - arī pasūtījuma lapas uzdevuma kartīte «Jāpasūta CheckThisReg» (28.11 makets C).
 */
export async function GET(req: Request) {
  if (!(await getAdminSession())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const url = new URL(req.url);
  const sessionId = url.searchParams.get("sessionId")?.trim() ?? "";
  if (!isSafeOrderDraftSessionId(sessionId)) return NextResponse.json({ error: "invalid_session" }, { status: 400 });
  const withTask = url.searchParams.get("task") === "1";
  const [record, task, mark] = await Promise.all([
    readCtrOrderRecord(sessionId).catch(() => null),
    withTask ? taskPayload(sessionId) : Promise.resolve(null),
    withTask ? Promise.resolve(null) : readCtrTaskMark(sessionId).catch(() => null),
  ]);
  return NextResponse.json({
    ok: true,
    record,
    chip: ctrChipLabel(record),
    mark: task ? task.mark : mark,
    ...(task ? { task: task.view } : {}),
  });
}

/** Admina atzīme: `{ sessionId, action: "ordered" | "dismissed" | "clear" }` («clear» atceļ abas - 26.10 LAW). */
export async function POST(req: Request) {
  if (!(await getAdminSession())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!adminApiOriginAllowed(req.headers)) return NextResponse.json({ error: "forbidden_origin" }, { status: 403 });
  const body = (await req.json().catch(() => null)) as { sessionId?: unknown; action?: unknown } | null;
  const sessionId = typeof body?.sessionId === "string" ? body.sessionId.trim() : "";
  if (!isSafeOrderDraftSessionId(sessionId)) return NextResponse.json({ error: "invalid_session" }, { status: 400 });
  const mark = ctrTaskMarkFromAction(body?.action);
  if (mark === "invalid") return NextResponse.json({ error: "invalid_action" }, { status: 400 });
  if (!(await writeCtrTaskMark(sessionId, mark))) return NextResponse.json({ error: "write_failed" }, { status: 500 });
  await recordDealerDataStaffAudit({
    req,
    logTag: "admin/dealer-data/checkthisreg",
    sessionId,
    op: "ctr_mark",
    meta: { mark },
  });
  const task = await taskPayload(sessionId);
  return NextResponse.json({ ok: true, task: task.view, mark: task.mark });
}
