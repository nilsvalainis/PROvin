import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { isCompanyVerifyDecision, type CompanyVerifySubjectKind } from "@/lib/b2b-company-verify";
import { applyCompanyVerifyDecision, runCompanyVerify } from "@/lib/b2b-company-verify-run";
import { logRouteError } from "@/lib/api-route-errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

function verifyFailed(err: unknown): NextResponse {
  logRouteError("admin/company-verify", err);
  const detail = err instanceof Error && err.message.trim() ? err.message.trim().slice(0, 180) : "verify_failed";
  return NextResponse.json({ error: "verify_failed", detail }, { status: 500 });
}

function readKind(raw: unknown): CompanyVerifySubjectKind | null {
  return raw === "lead" || raw === "partner" ? raw : null;
}

function readId(raw: unknown): string {
  return typeof raw === "string" ? raw.trim() : "";
}

export async function GET(req: Request) {
  try {
    if (!(await getAdminSession())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    const url = new URL(req.url);
    const kind = readKind(url.searchParams.get("kind"));
    const id = readId(url.searchParams.get("id"));
    if (!kind || !id) return NextResponse.json({ error: "invalid" }, { status: 400 });
    const view = await runCompanyVerify({ kind, id });
    if (!view) return NextResponse.json({ error: "not_found" }, { status: 404 });
    return NextResponse.json({ ok: true, ...view });
  } catch (err) {
    return verifyFailed(err);
  }
}

export async function POST(req: Request) {
  try {
    if (!(await getAdminSession())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    let raw: Record<string, unknown>;
    try {
      raw = (await req.json()) as Record<string, unknown>;
    } catch {
      // Nederīgs JSON - sagaidāma validācija, bez server log.
      return NextResponse.json({ error: "invalid_body" }, { status: 400 });
    }
    const kind = readKind(raw.kind);
    const id = readId(raw.id);
    if (!kind || !id) return NextResponse.json({ error: "invalid" }, { status: 400 });
    if (isCompanyVerifyDecision(raw.decision)) {
      const view = await applyCompanyVerifyDecision({ kind, id, decision: raw.decision });
      if (!view) return NextResponse.json({ error: "not_found" }, { status: 404 });
      return NextResponse.json({ ok: true, ...view });
    }
    const view = await runCompanyVerify({ kind, id, refresh: raw.refresh === true });
    if (!view) return NextResponse.json({ error: "not_found" }, { status: 404 });
    return NextResponse.json({ ok: true, ...view });
  } catch (err) {
    return verifyFailed(err);
  }
}
