import { NextResponse } from "next/server";
import { ackDutyProblem, dutyPageItems } from "@/lib/iriss-waybill-duty-store";
import { requireIrissSectionApi } from "@/lib/staff-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

/** «Jārīkojas» no dežūras: { problems: [{ key, since, severe, text: { title, what, waybill, steps[], dont[] }, ackBy, ackAt, ... }] }. */
export async function GET() {
  const gate = await requireIrissSectionApi("pavadzimes");
  if (!gate.ok) return gate.response;
  const { actor } = gate;
  try {
    return json({ ok: true, problems: await dutyPageItems(actor.kind === "admin" ? { id: "env-admin", admin: true } : { id: actor.user.id, admin: false }) });
  } catch (err) {
    console.error("[iriss-dezura] page_failed", err instanceof Error ? err.message : "error");
    return json({ error: "Neizdevās ielādēt." }, 500);
  }
}

/** Poga «Es risinu»: { action: "ack", key }. */
export async function POST(req: Request) {
  const gate = await requireIrissSectionApi("pavadzimes");
  if (!gate.ok) return gate.response;
  const { actor } = gate;
  const body = (await req.json().catch(() => null)) as { action?: unknown; key?: unknown } | null;
  if (body?.action !== "ack" || typeof body.key !== "string") return json({ error: "Nederīga darbība." }, 400);
  const who = actor.kind === "admin" ? { id: "env-admin", name: actor.name, admin: true } : { id: actor.user.id, name: actor.user.name, admin: false };
  try {
    if (!(await ackDutyProblem(body.key, who))) return json({ error: "Šī problēma jau ir atrisināta." }, 404);
    return json({ ok: true, problems: await dutyPageItems(who) });
  } catch (err) {
    console.error("[iriss-dezura] ack_failed", err instanceof Error ? err.message : "error");
    return json({ error: "Neizdevās saglabāt." }, 500);
  }
}
