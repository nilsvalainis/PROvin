import { NextResponse } from "next/server";
import { summarizeCspReport } from "@/lib/csp";
import { recordCspReport } from "@/lib/csp-report-store";
import { getClientIpFromRequest } from "@/lib/client-ip";
import { checkRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BYTES = 16_384;
const MAX_PER_WINDOW = 60;
const WINDOW_MS = 10 * 60 * 1000;

export async function POST(req: Request) {
  const ip = getClientIpFromRequest(req);
  const rl = await checkRateLimit(`csp-report:${ip}`, MAX_PER_WINDOW, WINDOW_MS);
  if (!rl.ok) {
    return new NextResponse(null, { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } });
  }

  const len = Number(req.headers.get("content-length") || "0");
  if (Number.isFinite(len) && len > MAX_BYTES) {
    return new NextResponse(null, { status: 204 });
  }
  let body: unknown = null;
  try {
    const buf = await req.arrayBuffer();
    if (buf.byteLength > MAX_BYTES) {
      return new NextResponse(null, { status: 204 });
    }
    const text = new TextDecoder("utf-8", { fatal: false }).decode(buf);
    if (text.trim()) body = JSON.parse(text) as unknown;
  } catch {
    return new NextResponse(null, { status: 204 });
  }
  const summary = summarizeCspReport(body);
  if (summary) {
    console.info("[csp-report]", summary.violatedDirective, summary.blockedUri, summary.documentHost);
    await recordCspReport(summary);
  }
  return new NextResponse(null, { status: 204 });
}
