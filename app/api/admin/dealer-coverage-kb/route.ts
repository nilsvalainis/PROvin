/**
 * Dīlera datu zināšanu bāze adminam (03.12.2026): jaunākā Blob versija (ikmēneša pārrēķins) vai repo fails.
 * Bez VIN un personas datiem - tikai agregāti pa markām.
 */
import { NextResponse } from "next/server";

import { getAdminSession } from "@/lib/admin-auth";
import { readDealerCoverageKb } from "@/lib/dealer-coverage-kb-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await getAdminSession())) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  return NextResponse.json(await readDealerCoverageKb());
}
