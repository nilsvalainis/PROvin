import { NextResponse } from "next/server";
import { claimCsddJobStored, finishCsddJobStored } from "@/lib/iriss-csdd-job-store";
import { irissAivarsApiTokenConfigured, verifyIrissAivarsApiToken } from "@/lib/iriss-aivars-api-token";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { headers: { "Cache-Control": "private, no-store" } };

/** Hetzner worker: { id, action: "claim" } (200 tikai vienreiz, citādi 409) un { id, action: "result", ok, error }. */
export async function POST(req: Request) {
  if (!irissAivarsApiTokenConfigured()) return NextResponse.json({ error: "not_configured" }, { status: 503, ...NO_STORE });
  if (!verifyIrissAivarsApiToken(req.headers.get("authorization"))) return NextResponse.json({ error: "unauthorized" }, { status: 401, ...NO_STORE });
  const b = (await req.json().catch(() => null)) as { id?: unknown; action?: unknown; ok?: unknown; error?: unknown } | null;
  const id = typeof b?.id === "string" ? b.id : "";
  if (id && b?.action === "claim") {
    const job = await claimCsddJobStored(id);
    return job
      ? NextResponse.json({ ok: true, job: { id: job.id, kind: job.kind, account: job.account, expiresAt: job.expiresAt } }, NO_STORE)
      : NextResponse.json({ error: "not_claimable" }, { status: 409, ...NO_STORE });
  }
  if (id && b?.action === "result") {
    const saved = await finishCsddJobStored(id, b.ok === true, typeof b.error === "string" ? b.error : "");
    return NextResponse.json({ ok: true, saved }, NO_STORE);
  }
  return NextResponse.json({ error: "invalid_request" }, { status: 400, ...NO_STORE });
}
