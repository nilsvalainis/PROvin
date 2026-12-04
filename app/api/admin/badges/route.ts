/**
 * Sānjoslas žetoni vienā pieprasījumā (agrāk 3 atsevišķi pollingi + 3 maršruti).
 */
import { NextResponse } from "next/server";
import { cookies } from "next/headers";

import { decodeAdminToken, getAdminSession } from "@/lib/admin-auth";
import { loadAdminBadgeCountsCached } from "@/lib/admin-badge-counts-cache";
import { ADMIN_SESSION_COOKIE_NAME, isAdminGoogleSessionPayload } from "@/lib/admin-session-token";

function adminBadgeCacheKey(token: string | undefined): string {
  const payload = token ? decodeAdminToken(token) : null;
  if (!payload) return "unknown";
  if (isAdminGoogleSessionPayload(payload)) return `google:${payload.sid}`;
  return `admin:${payload.typ}`;
}

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await getAdminSession())) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  try {
    const adminToken = (await cookies()).get(ADMIN_SESSION_COOKIE_NAME)?.value;
    const counts = await loadAdminBadgeCountsCached(adminBadgeCacheKey(adminToken));
    return NextResponse.json(
      { ok: true, ...counts },
      { headers: { "Cache-Control": "private, max-age=30" } },
    );
  } catch (e) {
    console.error("[admin/badges]", e);
    return NextResponse.json({ error: "load_failed" }, { status: 500 });
  }
}
