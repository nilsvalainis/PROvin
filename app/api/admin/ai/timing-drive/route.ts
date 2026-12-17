/**
 * Admin: sadales piedziņas kešs (Nils 17.12, B). Kodi, kuru nav pārbaudītajā tabulā, tiek verificēti ar diviem
 * modeļiem un saglabāti kā «neapstiprināti». Šeit operators tos redz un apstiprina / noraida / dzēš.
 * GET  -> visi keša ieraksti + tabulas kodu skaits.
 * POST {code, action: "approve"|"reject"|"delete", drive?: "belt"|"chain"|"gears", count?: number}
 * Bez AI izsaukumiem, bez maksas.
 */
import { NextResponse } from "next/server";

import { getAdminSession } from "@/lib/admin-auth";
import { decideTimingDriveCacheEntry, readTimingDriveCache } from "@/lib/timing-drive-cache-store";
import { TIMING_DRIVE_TABLE } from "@/lib/unit-facts/timing-drive";

export const runtime = "nodejs";

export async function GET() {
  if (!(await getAdminSession())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const doc = await readTimingDriveCache();
  return NextResponse.json({
    tableCodes: TIMING_DRIVE_TABLE.reduce((n, e) => n + e.codes.length + (e.prefixes?.length ?? 0), 0),
    entries: Object.values(doc.entries),
  });
}

export async function POST(req: Request) {
  if (!(await getAdminSession())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  const code = typeof body.code === "string" ? body.code : "";
  const action = body.action;
  if (!code.trim() || (action !== "approve" && action !== "reject" && action !== "delete")) {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }
  const drive = body.drive === "belt" || body.drive === "chain" || body.drive === "gears" ? body.drive : undefined;
  const countRaw = Number(body.count);
  const count = Number.isInteger(countRaw) && countRaw > 0 && countRaw < 5 ? countRaw : undefined;
  const r = await decideTimingDriveCacheEntry({ code, action, drive, count, by: "admin" });
  if (!r.ok) return NextResponse.json({ error: "store_failed" }, { status: 500 });
  return NextResponse.json({ ok: true, entry: r.entry ?? null });
}
