import { NextResponse } from "next/server";
import { lastIrissCheckAt, publicCsddJob } from "@/lib/iriss-csdd-job";
import { readCsddJob, requestCsddJob } from "@/lib/iriss-csdd-job-store";
import { openCsddAccount } from "@/lib/iriss-ttr-control";
import { readTtrControlDoc } from "@/lib/iriss-ttr-control-store";
import { readCsddPlatesDocSafe } from "@/lib/iriss-waybill-csdd-plates-store";
import { isWaybillOnlyActor, requireIrissSectionApi, waybillOnlyForbidden } from "@/lib/staff-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { headers: { "Cache-Control": "private, no-store" } };

/** Pēdējais CSDD darbs un «Pēdējā CSDD pārbaude». UI pēc 202 to aptaujā, līdz status ir done vai failed. */
export async function GET() {
  const gate = await requireIrissSectionApi("pavadzimes");
  if (!gate.ok) return gate.response;
  if (isWaybillOnlyActor(gate.actor)) return waybillOnlyForbidden();
  try {
    const [job, control, plates] = await Promise.all([readCsddJob(), readTtrControlDoc(), readCsddPlatesDocSafe()]);
    const list = plates?.plates ?? [];
    const stopped = openCsddAccount(control.csddAlerts, list, "IRISS");
    return NextResponse.json(
      { ok: true, job: publicCsddJob(job), lastCheckedAt: lastIrissCheckAt(list), csddAccount: { stopped: Boolean(stopped), reason: stopped?.reason ?? "", at: stopped?.at ?? "" } },
      NO_STORE,
    );
  } catch (err) {
    console.error("[iriss-waybill] csdd_status_failed", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Neizdevās ielādēt CSDD stāvokli." }, { status: 500, ...NO_STORE });
  }
}

/** { action: "check" } vai { action: "try_login", account?: "IRISS" } -> 202 { job }. CSDD šeit netiek aiztikts, to dara worker. */
export async function POST(req: Request) {
  const gate = await requireIrissSectionApi("pavadzimes");
  if (!gate.ok) return gate.response;
  if (isWaybillOnlyActor(gate.actor)) return waybillOnlyForbidden();
  const body = (await req.json().catch(() => null)) as { action?: unknown; account?: unknown } | null;
  if (body?.action !== "check" && body?.action !== "try_login") return NextResponse.json({ error: "Nederīga darbība." }, { status: 400, ...NO_STORE });
  const account = body.account === undefined ? "IRISS" : body.account;
  if (account !== "IRISS" && !(account === "DZA" && body.action === "try_login")) return NextResponse.json({ error: "Nederīgs konts." }, { status: 400, ...NO_STORE });
  // Atļauja pieslēgties apturētam kontam: tikai administrators (Nils), darbinieks nekad.
  if (body.action === "try_login" && gate.actor.kind !== "admin") return NextResponse.json({ error: "Mēģināt vienu reizi drīkst tikai Nils." }, { status: 403, ...NO_STORE });
  try {
    const by = gate.actor.kind === "admin" ? "env-admin" : gate.actor.user.id;
    const d = await requestCsddJob({ kind: body.action === "check" ? "check" : "login", account, by });
    if (!d.ok) {
      const { status, error, retryAfterSec } = d;
      return NextResponse.json(
        { error, ...(retryAfterSec ? { retryAfterSec } : {}) },
        { status, headers: { ...NO_STORE.headers, ...(retryAfterSec ? { "Retry-After": String(retryAfterSec) } : {}) } },
      );
    }
    return NextResponse.json({ ok: true, job: publicCsddJob(d.job) }, { status: 202, ...NO_STORE });
  } catch (err) {
    console.error("[iriss-waybill] csdd_job_failed", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Neizdevās nosūtīt serverim." }, { status: 500, ...NO_STORE });
  }
}
