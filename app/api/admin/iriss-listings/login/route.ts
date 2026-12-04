import { NextResponse } from "next/server";
import { requireIrissSectionApi } from "@/lib/staff-auth";
import { handleIrissListingsLogin, parseIrissLoginRequest } from "@/lib/iriss-listings-login";
import { recordIrissListingsStaffAudit } from "@/lib/admin-iriss-listings-staff-audit";

export const runtime = "nodejs";
/** close + sesijas pārbaude + 1 lapas testa nolasījums. */
export const maxDuration = 180;

export async function POST(req: Request) {
  const gate = await requireIrissSectionApi("sludinajumi");
  if (!gate.ok) return gate.response;
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: "Nederīgs JSON." }, { status: 400 });
  }
  const parsed = parseIrissLoginRequest(raw);
  if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
  try {
    const out = await handleIrissListingsLogin(parsed);
    if (out.status >= 200 && out.status < 300) {
      await recordIrissListingsStaffAudit({
        req,
        logTag: "admin/iriss-listings/login",
        op: "auction_login",
        meta: { platform: parsed.platform, action: parsed.action },
      });
    }
    return NextResponse.json(out.body, { status: out.status });
  } catch (e) {
    return NextResponse.json(
      { error: "login_failed", detail: e instanceof Error ? e.message : String(e) },
      { status: 500 },
    );
  }
}
