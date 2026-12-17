import { NextResponse } from "next/server";

import { getAdminSession } from "@/lib/admin-auth";
import { ecsddAutoSmsMode, requestEcsddPaidSmsLinkCandidates } from "@/lib/ecsdd-paid";
import { buildSmsHref } from "@/lib/ecsdd-paid-logic";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Līdz diviem releja soļiem (numurs + tranzīta numurs, ja pirmajam nav izziņas pogas).
export const maxDuration = 120;

/**
 * Admin: CSDD maksas izziņas SMS (numurs + teksts) no e.csdd "Sagatavot īsziņu". SMS nesūta un nemaksā -
 * to dara Nils savā telefonā. `login: true` drīkst sākt Smart-ID (tikai pogas klikšķis).
 * Atbilde: { status: "ok", number, body, href, hrefOther, price, vehicle, plate } | needs_login | ...
 */
const QUERY_RE = /^[A-Za-z0-9 -]{2,20}$/;

async function handle(query: string, login: boolean, fallbacks: string[] = []) {
  if (!(await getAdminSession())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!QUERY_RE.test(query.trim())) return NextResponse.json({ status: "error", code: "invalid_query" }, { status: 400 });
  // 17.12: ja numuram e.csdd nerāda izziņas pogu, mēģina nākamo (tranzīta) numuru.
  const { result: out, query: usedQuery, fallbackFrom } = await requestEcsddPaidSmsLinkCandidates(
    [query, ...fallbacks.filter((f) => QUERY_RE.test(f.trim()))],
    { login },
  );
  const used = { usedQuery, ...(fallbackFrom ? { fallbackFrom } : {}) };
  if (out.status === "ok") {
    return NextResponse.json({
      ...out,
      ...used,
      href: buildSmsHref(out, "apple"),
      hrefOther: buildSmsHref(out, "other"),
      autoSend: ecsddAutoSmsMode() !== null,
    });
  }
  return NextResponse.json({ ...out, ...used }, { status: out.status === "error" || out.status === "unreachable" ? 502 : 200 });
}

export async function POST(req: Request) {
  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  const fallbacks = Array.isArray(body.fallbacks) ? body.fallbacks.filter((f): f is string => typeof f === "string").slice(0, 3) : [];
  return handle(typeof body.query === "string" ? body.query : "", body.login === true, fallbacks);
}

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  return handle(sp.get("query") ?? "", sp.get("login") === "1");
}
