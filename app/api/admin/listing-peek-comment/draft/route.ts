import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { parseListingPeekDraftInput } from "@/lib/listing-peek-draft";
import { getListingPeekById, setListingPeekCommentDraft } from "@/lib/listing-peek-store";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Klientam domātā komentāra melnraksts. NESŪTA e-pastu un nemaina statusu. Origin/CSRF pārbaudi veic middleware (`/api/admin/*`). */
export async function GET(req: Request) {
  if (!(await getAdminSession())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const id = new URL(req.url).searchParams.get("id")?.trim() ?? "";
  if (!id) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const entry = await getListingPeekById(id);
  if (!entry) return NextResponse.json({ error: "missing" }, { status: 404 });
  return NextResponse.json({
    ok: true,
    text: entry.commentDraft ?? "",
    at: entry.commentDraftAt ?? null,
    by: entry.commentDraftBy ?? null,
  });
}

export async function PUT(req: Request) {
  if (!(await getAdminSession())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }
  const parsed = parseListingPeekDraftInput(body);
  if (!parsed.ok) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const { id, text, by } = parsed.value;
  try {
    const saved = await setListingPeekCommentDraft(id, text, by);
    if (!saved) return NextResponse.json({ error: "missing" }, { status: 404 });
    return NextResponse.json({
      ok: true,
      cleared: !saved.commentDraft,
      at: saved.commentDraftAt ?? null,
    });
  } catch (e) {
    console.error("[listing-peek-draft]", e);
    return NextResponse.json({ error: "error" }, { status: 502 });
  }
}
