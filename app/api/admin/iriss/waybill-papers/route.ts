import { NextResponse } from "next/server";
import { isCalendarDay, parseOctaPolicy } from "@/lib/iriss-waybill-alerts";
import { openCsddAccountAlerts } from "@/lib/iriss-ttr-control";
import { readTtrControlDoc } from "@/lib/iriss-ttr-control-store";
import { readCsddPlatesDocSafe } from "@/lib/iriss-waybill-csdd-plates-store";
import { readWaybillPapers, savePlatePapers } from "@/lib/iriss-waybill-alerts-store";
import { displayDealerPlate, type IrissDealerPlate } from "@/lib/iriss-waybill-plates";
import { isWaybillOnlyActor, requireIrissSectionApi, waybillOnlyForbidden } from "@/lib/staff-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { headers: { "Cache-Control": "private, no-store" } };

/** Apliecību skaits, numurzīmju derīgums un OCTA. Partnerim (tikai Pavadzīmes) - nē. */
export async function GET() {
  const gate = await requireIrissSectionApi("pavadzimes");
  if (!gate.ok) return gate.response;
  if (isWaybillOnlyActor(gate.actor)) return waybillOnlyForbidden();
  try {
    const [papers, control, plates] = await Promise.all([readWaybillPapers(), readTtrControlDoc().catch(() => null), readCsddPlatesDocSafe()]);
    return NextResponse.json({ ok: true, papers, accounts: openCsddAccountAlerts(control?.csddAlerts ?? [], plates?.plates ?? []) }, NO_STORE);
  } catch (err) {
    console.error("[iriss-waybill] papers_failed", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Neizdevās ielādēt." }, { status: 500, ...NO_STORE });
  }
}

/** OCTA ievade: { plate, octaUntil: "YYYY-MM-DD" | "", octaPolicy, csddUntil? } - tie paši datuma formāti. */
export async function POST(req: Request) {
  const gate = await requireIrissSectionApi("pavadzimes");
  if (!gate.ok) return gate.response;
  if (isWaybillOnlyActor(gate.actor)) return waybillOnlyForbidden();
  const body = (await req.json().catch(() => null)) as { plate?: unknown; octaUntil?: unknown; octaPolicy?: unknown; csddUntil?: unknown } | null;
  const plate = displayDealerPlate(typeof body?.plate === "string" ? body.plate : "");
  if (!plate) return NextResponse.json({ error: "Numurzīme nav sarakstā." }, { status: 400, ...NO_STORE });
  if (body?.octaUntil !== "" && !isCalendarDay(body?.octaUntil)) return NextResponse.json({ error: "OCTA datums nav derīgs." }, { status: 400, ...NO_STORE });
  const csddUntil = body.csddUntil;
  if (csddUntil !== undefined && csddUntil !== "" && !isCalendarDay(csddUntil)) return NextResponse.json({ error: "Derīguma datums nav derīgs." }, { status: 400, ...NO_STORE });
  try {
    const papers = await savePlatePapers(plate as IrissDealerPlate, body.octaUntil as string, parseOctaPolicy(body.octaPolicy), csddUntil);
    return NextResponse.json({ ok: true, papers }, NO_STORE);
  } catch (err) {
    console.error("[iriss-waybill] octa_save_failed", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Neizdevās saglabāt." }, { status: 500, ...NO_STORE });
  }
}
