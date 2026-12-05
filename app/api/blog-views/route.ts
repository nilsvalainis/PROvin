import { NextResponse } from "next/server";
import { getBlogPost, normalizeBlogSlug } from "@/lib/blog/posts";
import { incrementBlogView } from "@/lib/blog/view-store";
import { getClientIpFromRequest } from "@/lib/client-ip";
import { checkRateLimit } from "@/lib/rate-limit-memory";
import { publicJsonObject, readPublicJsonBody } from "@/lib/public-api-input";

export const runtime = "nodejs";

const MAX_PER_WINDOW = 40;
const WINDOW_MS = 10 * 60 * 1000;

/** Publisks: +1 pie bloga ieraksta lasījuma (bez PII). */
export async function POST(req: Request) {
  const parsed = await readPublicJsonBody(req, 4 * 1024);
  if (!parsed.ok) {
    return NextResponse.json({ ok: false, error: "invalid_body" }, { status: 400 });
  }
  const body = publicJsonObject(parsed.value);
  const slug = typeof body?.slug === "string" ? normalizeBlogSlug(body.slug) : "";

  if (!slug) {
    return NextResponse.json({ ok: false, error: "missing_slug" }, { status: 400 });
  }

  const post = await getBlogPost(slug);
  if (!post) {
    return NextResponse.json({ ok: false, error: "not_found" }, { status: 404 });
  }

  const ip = getClientIpFromRequest(req);
  const rl = checkRateLimit(`blog-view:${ip}:${slug}`, MAX_PER_WINDOW, WINDOW_MS);
  if (!rl.ok) {
    return NextResponse.json(
      { ok: false, error: "rate_limited" },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } },
    );
  }

  try {
    const entry = await incrementBlogView(slug);
    return NextResponse.json({ ok: true, views: entry.views });
  } catch {
    return NextResponse.json({ ok: false, error: "persist_failed" }, { status: 500 });
  }
}

export async function GET() {
  return NextResponse.json(
    { error: "Izmanto POST, lai reģistrētu skatījumu." },
    { status: 405, headers: { Allow: "POST" } },
  );
}
