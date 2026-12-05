import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { getUrgentAvailability } from "@/lib/urgent-availability";
import { isUrgentStoreDurable, readUrgentSettings, writeUrgentSettings } from "@/lib/urgent-order-store";
import { validateUrgentSettingsInput } from "@/lib/urgent-order";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** «Steidzami» iestatījumi (PRO admin, Pasūtījumi): slēdzis, robežlaiks, auditu dienas limits, automātiskā atmaksa. */
export async function GET() {
  if (!(await getAdminSession())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const settings = await readUrgentSettings({ fresh: true });
  let auditsToday: number | null = null;
  try {
    const a = await getUrgentAvailability({ fresh: true });
    auditsToday = Number.isFinite(a.auditsToday) ? a.auditsToday : null;
  } catch {
    auditsToday = null;
  }
  return NextResponse.json({ settings, auditsToday }, { headers: { "Cache-Control": "no-store" } });
}

export async function PUT(req: Request) {
  if (!(await getAdminSession())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Nederīgi dati." }, { status: 400 });
  }
  const v = validateUrgentSettingsInput(body);
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 });
  if (!isUrgentStoreDurable()) return NextResponse.json({ error: "Krātuve nav pieejama." }, { status: 503 });
  const ok = await writeUrgentSettings(v.settings);
  if (!ok) return NextResponse.json({ error: "Neizdevās saglabāt." }, { status: 500 });
  return NextResponse.json({ settings: v.settings }, { headers: { "Cache-Control": "no-store" } });
}
