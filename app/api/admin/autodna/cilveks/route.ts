import { NextResponse } from "next/server";

import { getAdminSession } from "@/lib/admin-auth";
import { isSafeOrderDraftSessionId } from "@/lib/admin-order-draft-store";
import { getAutodnaHumanInfo } from "@/lib/autodna-auto";
import { readAutodnaAutoStatus } from "@/lib/autodna-auto-store";
import { autodnaAwaitsHuman, autodnaAwaitsPhone } from "@/lib/autodna-auto-logic";
import { isAutodnaAutoActive } from "@/lib/autodna-auto-types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Admin: AutoDNA «nopērc atskaiti telefonā» (un, ja ieslēgts, «ieliec ķeksi») stāvoklis (lapa to aptauja ik ~5 s). Atbildē ir releja skata saite ar īslaicīgu tokenu -
 * tikai ielogotam adminam, `no-store`; tokenu nekur nelogojam.
 * `ref` (pasūtījuma sesija) - neobligāts; ja nav, ņem no releja aktīvā uzdevuma.
 */
export async function GET(req: Request) {
  if (!(await getAdminSession())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const url = new URL(req.url);
  const refParam = url.searchParams.get("ref")?.trim() ?? "";
  if (refParam && !isSafeOrderDraftSessionId(refParam)) return NextResponse.json({ error: "invalid_ref" }, { status: 400 });
  const info = await getAutodnaHumanInfo();
  const ref = info?.ref && isSafeOrderDraftSessionId(info.ref) ? info.ref : refParam;
  const status = ref ? await readAutodnaAutoStatus(ref) : null;
  const phase = info?.viewerUrl
    ? "view"
    : !status
      ? "idle"
      : status.state === "ready"
        ? "ready"
        : status.state === "not_bought"
          ? "not_bought"
          : status.state === "error"
            ? "error"
            : autodnaAwaitsPhone(status)
              ? "phone"
              : status.state === "waiting_report"
                ? "found"
                : status.state === "downloading"
                  ? "reading"
                  : autodnaAwaitsHuman(status)
                    ? "waiting"
                    : isAutodnaAutoActive(status)
                      ? "running"
                      : "idle";
  return NextResponse.json(
    {
      phase,
      configured: info !== null,
      ref: ref || null,
      info,
      status: status
        ? {
            state: status.state,
            code: status.code ?? null,
            message: status.message ?? null,
            vin: status.vin ?? null,
            precheck: status.precheck ? { photos: status.precheck.photos, history: status.precheck.history } : null,
          }
        : null,
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
